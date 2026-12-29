import * as THREE from 'three';
import { FACTIONS } from '../data/factions.js';
import { AGES, BUILDINGS, UNITS, TECHS, RESOURCES } from '../data/catalog.js';
import { RTSMap, GRID_N } from '../world/mapGenerator.js';
import { createBuildingMesh, createUnitMesh } from '../render/proceduralModels.js';
import { getRTSTextureSet } from '../engine/textures.js';
import { RTSAI } from '../ai/rtsAI.js';

export class RTSWorld {
  constructor(scene, audio, config = {}) {
    this.scene = scene;
    this.audio = audio;
    this.assets = config.assets || null;
    this.mode = config.mode || 'skirmish'; // skirmish | conquest | survival | sandbox | tutorial
    this.mapType = config.mapType || 'twin_rivers';
    this.seed = config.seed || Math.floor(Math.random() * 900000 + 10000);
    this.difficulty = config.difficulty || 'normal';
    this.playerFactionId = config.playerFaction || 'valoria';
    this.aiFactionId = config.aiFaction || (this.playerFactionId === 'nordheim' ? 'valoria' : 'nordheim');

    this.map = new RTSMap(scene, this.mapType, this.seed, this.assets);
    this.entityRoot = new THREE.Group();
    this.scene.add(this.entityRoot);

    this.nextId = 1;
    this.elapsed = 0;
    this.gameTime = 0;
    this.speed = 1.0;
    this.paused = false;
    this.gameOver = null; // null | { winner: 0|1, reason: string }
    this.battleTimer = 0;
    this.caravanAccum = 0;
    this.fogAccum = 0;

    // Conquest & Survival & Wonder trackers
    this.conquestScore = [0, 0]; // 0..100
    this.survivalWave = 0;
    this.survivalTimer = 28;
    this.wonderTimer = [0, 0];

    // Events for floating feedback & UI notifications
    this.alerts = [];
    this.floatingTexts = [];
    this.onEvent = null;

    // Players state (0 = Human, 1 = AI)
    this.players = [
      this._createPlayerState(0, this.playerFactionId),
      this._createPlayerState(1, this.aiFactionId)
    ];

    this.units = [];
    this.buildings = [];
    this.corpses = [];
    this.projectiles = [];
    this.particles = [];
    this.commandMarkers = [];

    // Selection & command state
    this.selection = []; // array of entities (units or single building)
    this.formation = 'line';
    this.stance = 'aggressive';

    // Tutorial progression
    this.tutorialStep = 0;
    this.tutorialFlags = {
      movedCam: false, gathered: false, builtHouse: false, builtBarracks: false,
      trainedSoldier: false, agedUp: false, attacked: false
    };

    // Pooled arrow/bolt/boulder geometries
    this._arrowGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.85, 5);
    this._arrowGeo.rotateX(Math.PI / 2);
    this._arrowMat = new THREE.MeshBasicMaterial({ color: 0x3b2a1a });
    this._fireArrowMat = new THREE.MeshBasicMaterial({ color: 0xff7b29 });
    this._boulderGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this._boulderMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.85 });
    this._fireBoulderMat = new THREE.MeshStandardMaterial({ color: 0xff6b2b, emissive: 0xff4500, emissiveIntensity: 2.2, toneMapped: false });

    this._partGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this._markerGeo = new THREE.RingGeometry(0.45, 0.72, 18);
    this._markerGeo.rotateX(-Math.PI / 2);

    this.ai = new RTSAI(this, 1, this.difficulty);

    if (config.snapshot) {
      this._restoreSnapshot(config.snapshot);
    } else {
      this._spawnInitialBases();
    }
    this._refreshFog(this.mode === 'sandbox');
  }

  _createPlayerState(team, factionId) {
    return {
      team,
      factionId,
      age: 0,
      agingTo: -1,
      agingProgress: 0,
      agingTotal: 0,
      resources: { wood: 260, food: 260, gold: 150, stone: 120 },
      techs: {},
      stats: { kills: 0, losses: 0, gathered: 0, buildingsBuilt: 0 }
    };
  }

  _spawnInitialBases() {
    const pStart = this.map.playerStart;
    this.spawnBuilding('town_center', 0, pStart.x, pStart.z, true);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 1.4 - 0.6;
      const u = this.spawnUnit('villager', 0, pStart.x + Math.cos(a) * 5.2, pStart.z + Math.sin(a) * 5.2);
      if (i < 2) {
        const w = this.map.findNearestResource('wood', u.x, u.z, 28);
        if (w) this.commandGather(u, w);
      } else if (i === 2) {
        const f = this.map.findNearestResource('food', u.x, u.z, 28);
        if (f) this.commandGather(u, f);
      }
    }
    // Initial scout militia + starting cavalry scout!
    this.spawnUnit('militia', 0, pStart.x + 5.8, pStart.z - 2.6);
    this.spawnUnit('light_cav', 0, pStart.x + 6.4, pStart.z + 2.4);

    if (this.mode === 'sandbox' || this.mode === 'tutorial') {
      if (this.mode === 'sandbox') {
        this.map.revealAll();
        this.players[0].resources = { wood: 900, food: 900, gold: 600, stone: 500 };
      }
      return;
    }

    if (this.mode === 'survival') {
      // Give player a fortified starting post
      this.spawnBuilding('house', 0, pStart.x - 6, pStart.z + 5, true);
      this.spawnUnit('archer', 0, pStart.x + 7.5, pStart.z - 4.0);
      this.spawnUnit('spearman', 0, pStart.x + 6.5, pStart.z - 5.5);
      return;
    }

    // Skirmish & Conquest: Spawn honest AI base with identical starting resources & units!
    const aStart = this.map.aiStart;
    this.spawnBuilding('town_center', 1, aStart.x, aStart.z, true);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 1.4 + 2.4;
      const u = this.spawnUnit('villager', 1, aStart.x + Math.cos(a) * 5.2, aStart.z + Math.sin(a) * 5.2);
      if (i < 2) {
        const w = this.map.findNearestResource('wood', u.x, u.z, 28);
        if (w) this.commandGather(u, w);
      } else {
        const f = this.map.findNearestResource('food', u.x, u.z, 28);
        if (f) this.commandGather(u, f);
      }
    }
    this.spawnUnit('militia', 1, aStart.x - 5.8, aStart.z + 2.6);
    this.spawnUnit('light_cav', 1, aStart.x - 6.4, aStart.z - 2.4);
  }

  // ---- Economy Helpers ----
  canAfford(team, cost) {
    const res = this.players[team].resources;
    for (const k of RESOURCES) {
      if ((cost[k] || 0) > res[k] + 0.001) return false;
    }
    return true;
  }

  spendCost(team, cost) {
    if (!this.canAfford(team, cost)) return false;
    const res = this.players[team].resources;
    for (const k of RESOURCES) res[k] -= (cost[k] || 0);
    return true;
  }

  refundCost(team, cost) {
    const res = this.players[team].resources;
    for (const k of RESOURCES) res[k] += (cost[k] || 0);
  }

  getModifiedCost(team, baseCost, kind = 'building', id = '') {
    const fac = FACTIONS[this.players[team].factionId];
    const out = { ...baseCost };
    if (kind === 'building' && id === 'farm' && fac.mods.farmWoodMult) {
      out.wood = Math.round((out.wood || 0) * fac.mods.farmWoodMult);
    }
    if ((kind === 'tech' || kind === 'age') && fac.mods.techCostMult) {
      for (const k of Object.keys(out)) out[k] = Math.round(out[k] * fac.mods.techCostMult);
    }
    return out;
  }

  getPopulation(team) {
    let used = 0;
    for (const u of this.units) if (u.team === team && u.alive) used++;
    let cap = 4;
    for (const b of this.buildings) {
      if (b.team === team && b.alive && b.complete) {
        const cfg = BUILDINGS[b.type];
        used += 0;
        cap += (cfg.popBonus || 0);
      }
      if (b.team === team && b.alive && b.queue.length > 0) {
        for (const q of b.queue) if (q.kind === 'unit') used++;
      }
    }
    const maxCap = this.players[team].techs.imperial_levy ? 120 : 100;
    return { used, cap: Math.min(maxCap, cap), maxCap };
  }

  getUnitStats(team, unitId) {
    const base = UNITS[unitId];
    const p = this.players[team];
    const fac = FACTIONS[p.factionId];
    const isInf = base.tags.includes('infantry');
    const isCav = base.tags.includes('cavalry');
    const isHeavy = base.tags.includes('heavy');
    const isRanged = base.tags.includes('ranged') && !base.tags.includes('siege');
    const isSiege = base.tags.includes('siege');

    let hp = base.hp;
    let attack = base.attack;
    let armor = base.armor;
    let pierceArmor = base.pierceArmor;
    let speed = base.speed;
    let range = base.range;
    let trainTime = base.time;

    if ((isInf || isCav) && isHeavy && fac.mods.heavyHpMult) hp *= fac.mods.heavyHpMult;
    if (isInf && fac.mods.infantrySpeedMult) speed *= fac.mods.infantrySpeedMult;
    if ((isSiege || unitId === 'crossbowman' || unitId === 'ferroforte_arbalester') && fac.mods.siegeDamageMult) attack *= fac.mods.siegeDamageMult;
    if ((isSiege || unitId === 'crossbowman' || unitId === 'ferroforte_arbalester') && fac.mods.siegeTrainMult) trainTime *= fac.mods.siegeTrainMult;

    if (p.techs.iron_forging && (isInf || isCav)) attack += 2;
    if (p.techs.damascus_steel && (isInf || isCav)) attack += 3;
    if (p.techs.chain_mail && (isInf || isCav)) { armor += 2; pierceArmor += 2; }
    if (p.techs.plate_armor && (isInf || isCav)) { armor += 3; pierceArmor += 3; hp *= 1.15; }
    if (p.techs.fletching && isRanged) { attack += 2; range += 2; }
    if (p.techs.fire_arrows && isRanged) { attack += 3; }
    if (p.techs.siege_engineering && isSiege) { attack *= 1.3; speed *= 1.15; range += 3; }
    if (p.techs.wheelbarrow && unitId === 'villager') speed *= 1.12;
    if (p.techs.imperial_levy && unitId !== 'villager') trainTime *= 0.75;

    return {
      hp: Math.round(hp), attack: Math.round(attack), armor, pierceArmor,
      speed, range, trainTime
    };
  }

  getBuildingMaxHp(team, typeId) {
    const cfg = BUILDINGS[typeId];
    const p = this.players[team];
    const fac = FACTIONS[p.factionId];
    let hp = cfg.hp;
    if ((typeId === 'wall' || typeId === 'gate' || typeId === 'tower') && fac.mods.fortHpMult) hp *= fac.mods.fortHpMult;
    if ((typeId === 'tower' || typeId === 'castle') && p.techs.oak_beams) hp *= 1.35;
    if (p.techs.royal_masonry) hp *= 1.3;
    return Math.round(hp);
  }

  // ---- Spawning ----
  canPlaceBuilding(typeId, team, x, z) {
    const cfg = BUILDINGS[typeId];
    if (!cfg) return false;
    const half = (cfg.size || 1);
    if (Math.abs(x) > 84 - half || Math.abs(z) > 84 - half) return false;
    const h = this.map.getHeight(x, z);
    if (h < -0.2 || h > 3.8) return false;

    const { cx, cz } = this.map.worldToCell(x, z);
    const span = Math.max(0, Math.floor(cfg.size * 0.5));
    for (let dz = -span; dz <= span; dz++) {
      for (let dx = -span; dx <= span; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) return false;
        const code = this.map.blocked[nz * GRID_N + nx];
        if (code !== 0) return false;
      }
    }
    // Check overlap with existing buildings
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (Math.hypot(b.x - x, b.z - z) < b.radius + cfg.radius - 0.35) return false;
    }
    return true;
  }

  spawnBuilding(typeId, team, x, z, instant = false, rotY = 0) {
    const cfg = BUILDINGS[typeId];
    const factionId = this.players[team].factionId;
    const meshObj = createBuildingMesh(typeId, factionId);
    const y = this.map.getHeight(x, z);
    meshObj.root.position.set(x, y, z);
    meshObj.root.rotation.y = rotY;
    this.entityRoot.add(meshObj.root);

    const maxHp = this.getBuildingMaxHp(team, typeId);
    const b = {
      kind: 'building',
      id: this.nextId++,
      type: typeId,
      team,
      x, z, y,
      rotY,
      radius: cfg.radius,
      size: cfg.size || 1,
      hp: instant ? maxHp : Math.max(20, Math.round(maxHp * 0.15)),
      maxHp,
      armor: cfg.armor + (this.players[team].techs.royal_masonry ? 3 : 0),
      complete: instant,
      progress: instant ? 1 : 0,
      buildTime: cfg.time,
      foodLeft: cfg.isFarm ? (cfg.foodYield + (this.players[team].techs.heavy_plow ? 120 : 0)) : 0,
      queue: [],
      attackCd: 0,
      rallyX: x + (team === 0 ? 5.2 : -5.2),
      rallyZ: z + (team === 0 ? -2.8 : 2.8),
      alive: true,
      mesh: meshObj,
      cells: []
    };

    if (!cfg.walkable) {
      const { cx, cz } = this.map.worldToCell(x, z);
      const span = Math.max(0, Math.floor(cfg.size * 0.5));
      for (let dz = -span; dz <= span; dz++) {
        for (let dx = -span; dx <= span; dx++) {
          this.map.setCellBlock(cx + dx, cz + dz, 3, cfg.isGate ? team : -1);
          b.cells.push([cx + dx, cz + dz]);
        }
      }
    }

    if (!instant) {
      meshObj.scaffold.visible = true;
      meshObj.body.scale.y = 0.25;
      this.map.paintGroundSplat(x, z, cfg.radius + 2.4, 0, 0.72, 0);
    } else {
      this.players[team].stats.buildingsBuilt++;
      this.map.paintGroundSplat(x, z, cfg.radius + 3.2, cfg.isFarm ? 0 : 0.76, cfg.isFarm ? 0.8 : 0.45, 0);
    }

    this.buildings.push(b);
    return b;
  }

  spawnUnit(unitId, team, x, z) {
    const cfg = UNITS[unitId];
    const stats = this.getUnitStats(team, unitId);
    const factionId = this.players[team].factionId;
    // Guarantee dry walkable spawn cell (never inside deep water or rocks)
    let sx = x; let sz = z;
    let cell = this.map.worldToCell(sx, sz);
    if (!this.map.isCellWalkable(cell.cx, cell.cz, team)) {
      for (let r = 1; r <= 6; r++) {
        let found = false;
        for (let dz = -r; dz <= r && !found; dz++) {
          for (let dx = -r; dx <= r && !found; dx++) {
            if (this.map.isCellWalkable(cell.cx + dx, cell.cz + dz, team)) {
              const w = this.map.cellToWorld(cell.cx + dx, cell.cz + dz);
              sx = w.x; sz = w.z; found = true;
            }
          }
        }
        if (found) break;
      }
    }
    const meshObj = createUnitMesh(unitId, factionId);
    const y = this.map.getHeight(sx, sz);
    meshObj.root.position.set(sx, y, sz);
    this.entityRoot.add(meshObj.root);

    const u = {
      kind: 'unit',
      id: this.nextId++,
      type: unitId,
      gender: meshObj.isFemale ? 'female' : 'male',
      team,
      x: sx, z: sz, y,
      vx: 0, vz: 0,
      yaw: team === 0 ? Math.PI * 0.75 : -Math.PI * 0.25,
      radius: cfg.radius,
      hp: stats.hp,
      maxHp: stats.hp,
      alive: true,
      mesh: meshObj,
      order: 'idle', // idle | move | attack_move | attack | gather | build | repair | patrol | return_res
      path: [],
      targetEntity: null,
      targetResource: null,
      targetDeer: null,
      targetPos: null,
      patrolA: null,
      patrolB: null,
      stance: 'aggressive',
      attackCd: 0,
      animTime: Math.random() * 6,
      attackAnim: 0,
      gatherAnim: 0,
      gatherCd: 0,
      knockX: 0,
      knockZ: 0,
      carryType: null,
      carryAmount: 0,
      repathCd: 0,
      lastDamageTime: -99,
      stuckTimer: 0
    };
    this.units.push(u);
    return u;
  }

  // ---- Player Commands ----
  issueMoveGroup(unitList, destX, destZ, isAttackMove = false, isPatrol = false) {
    if (!unitList.length) return;
    const count = unitList.length;
    const spacing = 1.65;
    const cols = this.formation === 'line' ? Math.min(count, Math.max(4, Math.ceil(count * 0.75)))
      : this.formation === 'box' ? Math.ceil(Math.sqrt(count))
      : Math.ceil(Math.sqrt(count));
    const effSpace = this.formation === 'spread' ? spacing * 1.65 : spacing;

    unitList.forEach((u, idx) => {
      if (!u.alive || u.kind !== 'unit') return;
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const ox = (c - (cols - 1) * 0.5) * effSpace;
      const oz = (r - Math.floor((count - 1) / cols) * 0.5) * effSpace;
      const gx = THREE.MathUtils.clamp(destX + ox, -84, 84);
      const gz = THREE.MathUtils.clamp(destZ + oz, -84, 84);

      if (isPatrol) {
        u.order = 'patrol';
        u.patrolA = { x: u.x, z: u.z };
        u.patrolB = { x: gx, z: gz };
      } else {
        u.order = isAttackMove ? 'attack_move' : 'move';
      }
      u.targetEntity = null;
      u.targetResource = null;
      u.targetDeer = null;
      u.targetPos = { x: gx, z: gz };
      u.path = this.map.findPath(u.x, u.z, gx, gz, u.team);
    });
    this._spawnCommandMarker(destX, destZ, isAttackMove ? 0xef4444 : isPatrol ? 0x38bdf8 : 0x4ade80);
    if (unitList[0]?.team === 0) this.audio?.playUI('command');
  }

  commandAttack(u, target) {
    u.order = 'attack';
    u.targetEntity = target;
    u.targetResource = null;
    u.targetDeer = null;
    u.path = this.map.findPath(u.x, u.z, target.x, target.z, u.team);
    if (u.team === 0 && this.tutorialStep === 6) this.tutorialFlags.attacked = true;
  }

  commandGather(u, resourceNode) {
    if (u.type !== 'villager') return;
    u.order = 'gather';
    u.targetResource = resourceNode;
    u.targetEntity = null;
    u.targetDeer = null;
    u.path = this.map.findPath(u.x, u.z, resourceNode.x, resourceNode.z, u.team);
    if (u.team === 0) this.tutorialFlags.gathered = true;
  }

  commandHunt(u, deer) {
    if (u.type !== 'villager') return;
    u.order = 'gather';
    u.targetDeer = deer;
    u.targetResource = null;
    u.targetEntity = null;
    u.path = this.map.findPath(u.x, u.z, deer.x, deer.z, u.team);
  }

  commandBuild(u, building) {
    if (u.type !== 'villager') return;
    u.order = 'build';
    u.targetEntity = building;
    u.targetResource = null;
    u.targetDeer = null;
    u.path = this.map.findPath(u.x, u.z, building.x, building.z, u.team);
  }

  commandRetreat(unitList) {
    const tc = this.buildings.find((b) => b.alive && b.team === unitList[0]?.team && b.type === 'town_center');
    const tx = tc ? tc.x : this.map.playerStart.x;
    const tz = tc ? tc.z : this.map.playerStart.z;
    this.issueMoveGroup(unitList, tx + 4, tz + 4, false, false);
  }

  placeBuildingCommand(typeId, team, x, z, builderUnits = [], rotY = 0) {
    const cfg = BUILDINGS[typeId];
    if (!cfg) return null;
    if (this.players[team].age < cfg.age) {
      if (team === 0) this._pushAlert(`Requer ${AGES[cfg.age].name}!`, 'warn');
      return null;
    }
    const cost = this.getModifiedCost(team, cfg.cost, 'building', typeId);
    if (!this.canAfford(team, cost)) {
      if (team === 0) this._pushAlert('Recursos insuficientes.', 'warn');
      return null;
    }

    // Allow placing a Gate directly onto an existing allied wall segment (AoE style!)
    if (typeId === 'gate') {
      const targetWall = this.buildings.find((w) => w.alive && w.team === team && w.type === 'wall' && Math.hypot(w.x - x, w.z - z) < 1.85);
      if (targetWall) {
        x = targetWall.x;
        z = targetWall.z;
        rotY = targetWall.rotY || 0;
        targetWall.alive = false;
        targetWall.hp = 0;
        this.entityRoot.remove(targetWall.mesh.root);
        for (const [cx, cz] of targetWall.cells) this.map.setCellBlock(cx, cz, 0);
      } else {
        const nearWall = this.buildings.find((w) => w.alive && w.team === team && w.type === 'wall' && Math.hypot(w.x - x, w.z - z) < 3.8);
        if (nearWall) rotY = nearWall.rotY || 0;
      }
    }

    if (!this.canPlaceBuilding(typeId, team, x, z)) {
      if (team === 0) this._pushAlert('Local bloqueado para construção.', 'warn');
      return null;
    }
    this.spendCost(team, cost);
    const b = this.spawnBuilding(typeId, team, x, z, false, rotY);
    if (builderUnits.length > 0) {
      for (const u of builderUnits) if (u.type === 'villager') this.commandBuild(u, b);
    } else {
      const idle = this.units.find((u) => u.alive && u.team === team && u.type === 'villager' && u.order === 'idle')
        || this.units.find((u) => u.alive && u.team === team && u.type === 'villager');
      if (idle) this.commandBuild(idle, b);
    }
    if (team === 0) {
      this.audio?.playBuildHammer();
      if (typeId === 'house') this.tutorialFlags.builtHouse = true;
      if (typeId === 'barracks') this.tutorialFlags.builtBarracks = true;
    }
    return b;
  }

  placeWallLineCommand(team, ax, az, bx, bz, builderUnits = []) {
    const dx = bx - ax;
    const dz = bz - az;
    const totalDist = Math.hypot(dx, dz);
    const step = 2.15;
    const count = totalDist < 1.2 ? 1 : Math.min(26, Math.floor(totalDist / step) + 1);
    const rotY = totalDist < 1.2 ? 0 : Math.atan2(dx, dz) + Math.PI * 0.5;
    const placed = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const px = ax + dx * t;
      const pz = az + dz * t;
      if (!this.canPlaceBuilding('wall', team, px, pz)) continue;
      const cost = this.getModifiedCost(team, BUILDINGS.wall.cost, 'building', 'wall');
      if (!this.canAfford(team, cost)) {
        if (team === 0 && placed.length === 0) this._pushAlert('Pedra insuficiente para muralha.', 'warn');
        break;
      }
      this.spendCost(team, cost);
      const b = this.spawnBuilding('wall', team, px, pz, false, rotY);
      placed.push(b);
    }
    if (placed.length > 0) {
      const builders = builderUnits.length > 0
        ? builderUnits.filter((u) => u.type === 'villager')
        : [this.units.find((u) => u.alive && u.team === team && u.type === 'villager' && u.order === 'idle')
          || this.units.find((u) => u.alive && u.team === team && u.type === 'villager')].filter(Boolean);
      builders.forEach((u, idx) => this.commandBuild(u, placed[idx % placed.length]));
      if (team === 0) this.audio?.playBuildHammer();
    } else if (team === 0) {
      this._pushAlert('Local bloqueado ou sem pedra.', 'warn');
    }
    return placed;
  }

  queueUnit(building, unitId) {
    if (!building || !building.alive || !building.complete) return false;
    const team = building.team;
    const cfg = UNITS[unitId];
    if (!cfg) return false;
    if (building.queue.length >= 6) return false;
    if (this.players[team].age < cfg.age) {
      if (team === 0) this._pushAlert(`Requer ${AGES[cfg.age].name}.`, 'warn');
      return false;
    }
    const pop = this.getPopulation(team);
    if (pop.used >= pop.cap) {
      if (team === 0) this._pushAlert('Limite populacional atingido! Construa Casas.', 'warn');
      return false;
    }
    if (!this.spendCost(team, cfg.cost)) {
      if (team === 0) this._pushAlert('Recursos insuficientes.', 'warn');
      return false;
    }
    const stats = this.getUnitStats(team, unitId);
    building.queue.push({ kind: 'unit', id: unitId, timeLeft: stats.trainTime, totalTime: stats.trainTime, cost: cfg.cost });
    if (team === 0) {
      this.audio?.playUI('click');
      if (unitId !== 'villager') this.tutorialFlags.trainedSoldier = true;
    }
    return true;
  }

  queueTech(building, techId) {
    if (!building || !building.alive || !building.complete) return false;
    const team = building.team;
    const p = this.players[team];
    const t = TECHS[techId];
    if (!t || p.techs[techId]) return false;
    if (building.queue.some((q) => q.kind === 'tech' && q.id === techId)) return false;
    if (p.age < t.age) {
      if (team === 0) this._pushAlert(`Requer ${AGES[t.age].name}.`, 'warn');
      return false;
    }
    if (t.req && !p.techs[t.req]) {
      if (team === 0) this._pushAlert(`Requer tecnologia: ${TECHS[t.req].name}.`, 'warn');
      return false;
    }
    const cost = this.getModifiedCost(team, t.cost, 'tech', techId);
    if (!this.spendCost(team, cost)) {
      if (team === 0) this._pushAlert('Recursos insuficientes.', 'warn');
      return false;
    }
    building.queue.push({ kind: 'tech', id: techId, timeLeft: t.time, totalTime: t.time, cost });
    if (team === 0) this.audio?.playUI('click');
    return true;
  }

  queueAgeUp(building) {
    if (!building || !building.alive || !building.complete || building.type !== 'town_center') return false;
    const team = building.team;
    const p = this.players[team];
    const nextAge = p.age + 1;
    if (nextAge >= AGES.length || p.agingTo >= 0) return false;
    const ageCfg = AGES[nextAge];
    const cost = this.getModifiedCost(team, ageCfg.cost, 'age', ageCfg.id);
    if (!this.spendCost(team, cost)) {
      if (team === 0) this._pushAlert('Recursos insuficientes para avançar de Era.', 'warn');
      return false;
    }
    p.agingTo = nextAge;
    p.agingProgress = 0;
    p.agingTotal = ageCfg.time;
    building.queue.push({ kind: 'age', id: ageCfg.id, ageIndex: nextAge, timeLeft: ageCfg.time, totalTime: ageCfg.time, cost });
    if (team === 0) {
      this._pushAlert(`Avançando para a ${ageCfg.name}...`, 'info');
      this.audio?.playUI('click');
    }
    return true;
  }

  cancelQueueItem(building, idx) {
    if (!building || idx < 0 || idx >= building.queue.length) return;
    const item = building.queue.splice(idx, 1)[0];
    this.refundCost(building.team, item.cost);
    if (item.kind === 'age') {
      this.players[building.team].agingTo = -1;
      this.players[building.team].agingProgress = 0;
    }
    if (building.team === 0) this.audio?.playUI('click');
  }

  marketTrade(team, resId, action /* 'buy' | 'sell' */) {
    const p = this.players[team];
    const hasMarket = this.buildings.some((b) => b.alive && b.complete && b.team === team && b.type === 'market');
    if (!hasMarket || resId === 'gold') return false;
    const fac = FACTIONS[p.factionId];
    const bonus = (fac.mods.marketBonus || 1) * (p.techs.caravans ? 1.25 : 1);
    if (action === 'sell') {
      if (p.resources[resId] < 100) return false;
      p.resources[resId] -= 100;
      p.resources.gold += Math.round(72 * bonus);
    } else {
      const price = Math.round(130 / bonus);
      if (p.resources.gold < price) return false;
      p.resources.gold -= price;
      p.resources[resId] += 100;
    }
    if (team === 0) this.audio?.playUI('click');
    return true;
  }

  _applyTechEffect(team, techId) {
    const p = this.players[team];
    p.techs[techId] = true;
    // Upgrade existing units & buildings immediately where applicable
    for (const u of this.units) {
      if (u.team !== team || !u.alive) continue;
      const st = this.getUnitStats(team, u.type);
      const gain = st.hp - u.maxHp;
      if (gain > 0) { u.maxHp = st.hp; u.hp += gain; }
    }
    for (const b of this.buildings) {
      if (b.team !== team || !b.alive) continue;
      const mhp = this.getBuildingMaxHp(team, b.type);
      const gain = mhp - b.maxHp;
      if (gain > 0) { b.maxHp = mhp; b.hp += gain; }
      if (techId === 'royal_masonry') b.armor += 3;
      if (techId === 'heavy_plow' && b.type === 'farm') b.foodLeft += 120;
    }
    if (team === 0) {
      this._pushAlert(`Tecnologia pesquisada: ${TECHS[techId].name}!`, 'good');
      this.audio?.playBuildComplete();
    }
  }

  _spawnCommandMarker(x, z, colorHex) {
    const m = new THREE.Mesh(
      this._markerGeo,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, depthWrite: false })
    );
    m.position.set(x, this.map.getHeight(x, z) + 0.14, z);
    this.entityRoot.add(m);
    this.commandMarkers.push({ mesh: m, life: 0.7 });
  }

  _spawnParticles(x, y, z, colorHex, count = 6) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this._partGeo, mat);
      m.position.set(x, y, z);
      this.entityRoot.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 5.2,
        vy: 2.0 + Math.random() * 4.0,
        vz: (Math.random() - 0.5) * 5.2,
        life: 0.45 + Math.random() * 0.25
      });
    }
  }

  _pushAlert(text, kind = 'info') {
    this.alerts.unshift({ text, kind, time: this.gameTime, life: 4.5 });
    if (this.alerts.length > 4) this.alerts.pop();
    if (this.onEvent) this.onEvent({ type: 'alert', text, kind });
  }

  _spawnFloating(x, y, z, text, color = '#fef08a', resType = null) {
    this.floatingTexts.push({ x, y, z, text, color, resType, life: 1.15, maxLife: 1.15 });
    if (this.floatingTexts.length > 24) this.floatingTexts.shift();
  }

  // ---- Combat & Projectiles ----
  _fireProjectile(kind, team, x, y, z, target, damage, aoe = 0) {
    const isBoulder = kind === 'boulder' || kind === 'fire_boulder';
    const mesh = new THREE.Mesh(
      isBoulder ? this._boulderGeo : this._arrowGeo,
      kind === 'fire_boulder' ? this._fireBoulderMat : isBoulder ? this._boulderMat : (this.players[team].techs.fire_arrows ? this._fireArrowMat : this._arrowMat)
    );
    mesh.position.set(x, y, z);
    this.entityRoot.add(mesh);

    const dist = Math.hypot(target.x - x, target.z - z);
    const speed = isBoulder ? 16.5 : 32.0;
    const duration = Math.max(0.18, dist / speed);
    this.projectiles.push({
      mesh, kind, team, sx: x, sy: y, sz: z,
      tx: target.x, ty: (this.map.getHeight(target.x, target.z) + (target.kind === 'building' ? 1.5 : 1.0)), tz: target.z,
      target, damage, aoe, elapsed: 0, duration, arcHeight: isBoulder ? Math.min(11, dist * 0.36) : Math.min(3.5, dist * 0.14)
    });
    if (isBoulder) this.audio?.playSiegeBoom();
    else this.audio?.playArrow();
  }

  _applyDamage(attackerTeam, attackerId, target, baseDamage, isRanged = false, isBuildingAtk = false) {
    if (!target || !target.alive) return;
    let dmg = baseDamage;
    let armor = 0;

    if (target.kind === 'unit') {
      const tst = this.getUnitStats(target.team, target.type);
      armor = isRanged ? tst.pierceArmor : tst.armor;
      if (attackerId) {
        const acfg = UNITS[attackerId];
        if (acfg && acfg.bonusVs) {
          const tTags = UNITS[target.type].tags || [];
          for (const tag of tTags) {
            if (acfg.bonusVs[tag]) dmg += acfg.bonusVs[tag];
          }
        }
      }
      target.lastDamageTime = this.gameTime;
    } else if (target.kind === 'building') {
      armor = target.armor;
      if (attackerId) {
        const acfg = UNITS[attackerId];
        if (acfg?.bonusVs?.building) dmg += acfg.bonusVs.building;
        if (acfg?.tags?.includes('infantry') && FACTIONS[this.players[attackerTeam].factionId].mods.infantryBuildingMult) {
          dmg *= FACTIONS[this.players[attackerTeam].factionId].mods.infantryBuildingMult;
        }
        if (isRanged && this.players[attackerTeam].techs.fire_arrows) dmg += 8;
      }
    }
    if (isBuildingAtk) dmg += 0;

    const finalDmg = Math.max(1, Math.round(dmg - armor * 0.65));
    target.hp -= finalDmg;
    this.battleTimer = 5.5;

    if (target.team === 0) {
      if (this.onEvent && Math.random() < 0.15) this.onEvent({ type: 'under_attack', x: target.x, z: target.z });
    }

    // Auto-retaliate for idle/defensive units
    if (target.kind === 'unit' && target.order === 'idle' && target.type !== 'villager' && target.stance !== 'stand') {
      const nearEnemy = this._findNearestEnemy(target, 16);
      if (nearEnemy) this.commandAttack(target, nearEnemy);
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      this.players[target.team].stats.losses++;
      this.players[attackerTeam].stats.kills++;

      if (target.kind === 'unit') {
        this._spawnParticles(target.x, target.y + 0.9, target.z, FACTIONS[this.players[target.team].factionId].colorHex, 6);
        this.corpses.push({ mesh: target.mesh.root, life: 2.2, fall: 0 });
        target.mesh.selRing.visible = false;
      } else {
        this._spawnParticles(target.x, target.y + 1.8, target.z, 0xd97706, 14);
        this._spawnParticles(target.x, target.y + 1.2, target.z, 0x4b5563, 10);
        this.entityRoot.remove(target.mesh.root);
        for (const [cx, cz] of target.cells) this.map.setCellBlock(cx, cz, 0, -1);
        this.audio?.playSiegeBoom();
      }
      this.selection = this.selection.filter((s) => s.id !== target.id);
    }
  }

  _findNearestEnemy(u, maxRange) {
    let best = null;
    let bestSq = maxRange * maxRange;
    for (let i = 0; i < this.units.length; i++) {
      const e = this.units[i];
      if (!e.alive || e.team === u.team) continue;
      const dSq = (e.x - u.x) * (e.x - u.x) + (e.z - u.z) * (e.z - u.z);
      if (dSq < bestSq) { bestSq = dSq; best = e; }
    }
    if (!best) {
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (!b.alive || b.team === u.team) continue;
        const dSq = (b.x - u.x) * (b.x - u.x) + (b.z - u.z) * (b.z - u.z);
        if (dSq < bestSq) { bestSq = dSq; best = b; }
      }
    }
    return best;
  }

  _findNearestDropoff(team, resType, x, z) {
    let best = null;
    let bestSq = Infinity;
    for (const b of this.buildings) {
      if (!b.alive || !b.complete || b.team !== team) continue;
      const d = BUILDINGS[b.type].dropoff;
      if (!d || !d.includes(resType)) continue;
      const dSq = (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z);
      if (dSq < bestSq) { bestSq = dSq; best = b; }
    }
    return best;
  }

  // ---- Main Update Tick ----
  update(rawDt) {
    const clampedDt = Math.min(rawDt, 0.05);
    this.elapsed += clampedDt;
    this.map.update(this.elapsed, clampedDt);

    if (this.paused || this.gameOver) return;
    const dt = clampedDt * this.speed;
    this.gameTime += dt;

    if (this.battleTimer > 0) this.battleTimer = Math.max(0, this.battleTimer - clampedDt);
    if (this.audio) this.audio.inBattle = this.battleTimer > 0;

    // Passive caravan gold income
    this.caravanAccum += dt;
    if (this.caravanAccum >= 5.0) {
      this.caravanAccum -= 5.0;
      for (let t = 0; t < 2; t++) {
        if (this.players[t].techs.caravans) this.players[t].resources.gold += 3;
      }
    }

    // AI brain update
    if (this.mode === 'skirmish' || this.mode === 'conquest') {
      this.ai.update(dt);
    } else if (this.mode === 'survival') {
      this._updateSurvival(dt);
    }

    // Update Buildings (queues, turrets, windmills, gates, damage flames)
    this._updateBuildings(dt);

    // Update Units (movement, gathering, building, combat, animations, separation)
    this._updateUnits(dt);

    // Cleanup dead entities
    this.units = this.units.filter((u) => u.alive);
    this.buildings = this.buildings.filter((b) => b.alive);

    // Update Projectiles
    this._updateProjectiles(dt);

    // Update VFX (particles, markers, corpses, floating texts, alerts)
    this._updateVfx(clampedDt);

    // Update Fog of War periodically (10 Hz)
    this.fogAccum += clampedDt;
    if (this.fogAccum >= 0.1) {
      this.fogAccum = 0;
      this._refreshFog(this.mode === 'sandbox');
    }

    // Update Conquest landmarks, Wonder victory & Win/Loss conditions
    this._updateVictoryConditions(dt);
    this._updateTutorial();
  }

  _updateBuildings(dt) {
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (!b.alive) continue;
      const cfg = BUILDINGS[b.type];

      // Flag wave & windmill rotation
      for (const flag of b.mesh.flags) {
        flag.rotation.y = Math.sin(this.elapsed * 3.4 + b.id) * 0.24;
      }
      if (b.mesh.sails && b.complete) {
        b.mesh.sails.rotation.z -= dt * 0.95;
      }
      // Raising portcullis gate when allied units approach
      if (cfg.isGate && b.mesh.portcullis) {
        let allyNear = false;
        for (let uIdx = 0; uIdx < this.units.length; uIdx++) {
          const u = this.units[uIdx];
          if (u.alive && u.team === b.team && Math.hypot(u.x - b.x, u.z - b.z) < 4.5) {
            allyNear = true; break;
          }
        }
        const targetY = allyNear ? 3.2 : 1.35;
        b.mesh.portcullis.position.y = THREE.MathUtils.lerp(b.mesh.portcullis.position.y, targetY, dt * 5);
      }

      // Damage flames
      const low = b.complete && b.hp / b.maxHp < 0.48;
      for (const fn of b.mesh.flameNodes) {
        fn.visible = low;
        if (low) fn.scale.setScalar(1.4 + Math.sin(this.elapsed * 14 + b.id) * 0.25);
      }

      if (!b.complete) continue;

      // Production / Research Queue
      if (b.queue.length > 0) {
        const q = b.queue[0];
        q.timeLeft -= dt;
        if (q.kind === 'age') {
          this.players[b.team].agingProgress = 1 - Math.max(0, q.timeLeft / q.totalTime);
        }
        if (q.timeLeft <= 0) {
          b.queue.shift();
          if (q.kind === 'unit') {
            const ang = Math.atan2(b.rallyZ - b.z, b.rallyX - b.x);
            const sx = b.x + Math.cos(ang) * (b.radius + 1.0);
            const sz = b.z + Math.sin(ang) * (b.radius + 1.0);
            const spawned = this.spawnUnit(q.id, b.team, sx, sz);
            if (Math.hypot(b.rallyX - b.x, b.rallyZ - b.z) > b.radius + 1.5) {
              this.issueMoveGroup([spawned], b.rallyX, b.rallyZ, false, false);
            }
            if (b.team === 0) this.audio?.playUI('command');
          } else if (q.kind === 'tech') {
            this._applyTechEffect(b.team, q.id);
          } else if (q.kind === 'age') {
            const p = this.players[b.team];
            p.age = q.ageIndex;
            p.agingTo = -1;
            p.agingProgress = 0;
            if (b.team === 0) {
              this.tutorialFlags.agedUp = true;
              this._pushAlert(`★ Você alcançou a ${AGES[p.age].name}!`, 'good');
              this.audio?.playAgeUpFanfare();
            } else {
              this._pushAlert(`${FACTIONS[p.factionId].shortName} alcançou a ${AGES[p.age].name}.`, 'warn');
            }
          }
        }
      }

      // Defensive arrow/bolt turrets (Town Center, Tower, Castle)
      if (cfg.attack) {
        b.attackCd -= dt;
        if (b.attackCd <= 0) {
          let range = cfg.range;
          if (b.type === 'tower' && FACTIONS[this.players[b.team].factionId].mods.towerRangeBonus) {
            range += FACTIONS[this.players[b.team].factionId].mods.towerRangeBonus;
          }
          if (this.players[b.team].techs.fletching && (b.type === 'tower' || b.type === 'castle')) range += 2;
          const enemy = this._findNearestEnemy({ x: b.x, z: b.z, team: b.team }, range);
          if (enemy) {
            b.attackCd = cfg.attackCooldown;
            const dmg = cfg.attack + (this.players[b.team].techs.fletching ? 2 : 0);
            this._fireProjectile(cfg.projectile || 'arrow', b.team, b.x, b.y + (b.type === 'castle' ? 6.2 : 4.8), b.z, enemy, dmg, 0);
          }
        }
      }
    }
  }

  _updateUnits(dt) {
    // Spatial separation accumulation
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const u = this.units[i];
      if (!u.alive) continue;
      const cfg = UNITS[u.type];
      const stats = this.getUnitStats(u.team, u.type);

      if (u.attackCd > 0) u.attackCd -= dt;
      if (u.gatherCd > 0) u.gatherCd -= dt;
      if (u.repathCd > 0) u.repathCd -= dt;
      if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 1.45);
      if (u.gatherAnim > 0) u.gatherAnim = Math.max(0, u.gatherAnim - dt * 1.55);
      if (u.knockX || u.knockZ) {
        u.x = THREE.MathUtils.clamp(u.x + u.knockX * dt, -85, 85);
        u.z = THREE.MathUtils.clamp(u.z + u.knockZ * dt, -85, 85);
        const damp = Math.max(0, 1 - dt * 11);
        u.knockX *= damp;
        u.knockZ *= damp;
      }

      // Unique regeneration (e.g., Nordheim Berserker)
      if (cfg.regen && u.hp < u.maxHp && this.gameTime - u.lastDamageTime > 4.0) {
        u.hp = Math.min(u.maxHp, u.hp + cfg.regen * dt);
      }

      // Auto-acquire targets for idle/attack_move/patrol military units
      if (u.type !== 'villager') {
        if ((u.order === 'idle' || u.order === 'attack_move' || u.order === 'patrol') && u.stance !== 'stand') {
          const scanR = u.stance === 'defensive' ? Math.max(stats.range + 2, 7.5) : 13.5;
          const enemy = this._findNearestEnemy(u, scanR);
          if (enemy) {
            u.targetEntity = enemy;
          }
        } else if (u.stance === 'stand' && !u.targetEntity) {
          const enemy = this._findNearestEnemy(u, stats.range);
          if (enemy) u.targetEntity = enemy;
        }
      }

      let moveDirX = 0;
      let moveDirZ = 0;
      let moving = false;

      // Order state machine
      if (u.order === 'gather' && u.type === 'villager') {
        const resTarget = u.targetDeer?.alive ? u.targetDeer : u.targetResource;
        if (!resTarget || (u.targetResource && (!u.targetResource.active || u.targetResource.amount <= 0))) {
          // Auto-retarget nearest matching resource!
          const nextType = u.targetResource?.type || 'food';
          const nextNode = this.map.findNearestResource(nextType, u.x, u.z, 24);
          if (nextNode) {
            this.commandGather(u, nextNode);
          } else {
            // Check nearest completed farm
            const farm = this.buildings.find((b) => b.alive && b.complete && b.team === u.team && b.type === 'farm' && b.foodLeft > 0);
            if (farm && nextType === 'food') {
              u.targetResource = { isFarmBuilding: true, building: farm, type: 'food', x: farm.x, z: farm.z, radius: 1.5, amount: farm.foodLeft, active: true };
            } else {
              u.order = 'idle';
            }
          }
        } else {
          const dist = Math.hypot(resTarget.x - u.x, resTarget.z - u.z);
          if (dist > (resTarget.radius || 0.9) + 0.78) {
            const mv = this._followPath(u, dt, stats.speed);
            moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
          } else if (u.targetDeer?.alive && u.targetDeer.hp > 0) {
            // Hunt deer first
            u.yaw = Math.atan2(u.targetDeer.x - u.x, u.targetDeer.z - u.z);
            if (u.attackCd <= 0) {
              u.attackCd = 1.0; u.attackAnim = 0.75;
              u.targetDeer.hp -= 10;
              if (u.targetDeer.hp <= 0) {
                u.targetDeer.alive = false;
                u.targetDeer.mesh.root.visible = false;
                u.targetResource = { isCarcass: true, type: 'food', x: u.targetDeer.x, z: u.targetDeer.z, amount: u.targetDeer.food, active: true, radius: 0.9 };
                u.targetDeer = null;
              }
            }
          } else {
            // Gather resource with rhythmic tool strikes, woodchips/sparks, tree shake & SFX
            u.yaw = Math.atan2(resTarget.x - u.x, resTarget.z - u.z);
            const rType = resTarget.type;
            if (u.gatherCd <= 0) {
              u.gatherCd = 0.88;
              u.gatherAnim = 0.72;
              if (u.team === 0) this.audio?.playGather(rType);
              if (rType === 'wood') {
                this._spawnParticles(resTarget.x, resTarget.y + 1.35, resTarget.z, 0xc89b62, 4);
                resTarget.shake = 1.0;
              } else if (rType === 'gold') {
                this._spawnParticles(resTarget.x, resTarget.y + 0.65, resTarget.z, 0xfacc15, 4);
              } else if (rType === 'stone') {
                this._spawnParticles(resTarget.x, resTarget.y + 0.65, resTarget.z, 0xcbd5e1, 4);
              }
            }
            const p = this.players[u.team];
            const fac = FACTIONS[p.factionId];
            let rate = 3.2;
            if (rType === 'wood') rate *= (fac.mods.woodGatherMult || 1) * (p.techs.steel_axe ? 1.22 : 1);
            if (rType === 'food') rate *= (p.techs.heavy_plow ? 1.22 : 1);
            if (rType === 'gold') rate *= (fac.mods.goldGatherMult || 1) * (p.techs.deep_mining ? 1.25 : 1);
            if (rType === 'stone') rate *= (fac.mods.stoneGatherMult || 1) * (p.techs.deep_mining ? 1.25 : 1);

            const cap = p.techs.wheelbarrow ? 15 : 10;
            const gained = Math.min(rate * dt, cap - u.carryAmount);
            if (resTarget.isFarmBuilding) {
              const take = Math.min(gained, resTarget.building.foodLeft);
              resTarget.building.foodLeft -= take;
              u.carryAmount += take;
              u.carryType = 'food';
              if (resTarget.building.foodLeft <= 0) {
                resTarget.building.hp = 0;
                this._applyDamage(u.team, null, resTarget.building, 999);
                u.targetResource = null;
              }
            } else {
              const take = Math.min(gained, resTarget.amount);
              resTarget.amount -= take;
              u.carryAmount += take;
              u.carryType = rType;
              if (resTarget.amount <= 0 && !resTarget.isCarcass) {
                this.map.removeResourceNode(resTarget);
              }
            }
            if (u.team === 0) this.audio?.playGather(rType);
            if (u.carryAmount >= cap - 0.05 || resTarget.amount <= 0) {
              const drop = this._findNearestDropoff(u.team, u.carryType || rType, u.x, u.z);
              if (drop) {
                u.order = 'return_res';
                u.targetEntity = drop;
                u.path = this.map.findPath(u.x, u.z, drop.x, drop.z, u.team);
              } else {
                this.players[u.team].resources[u.carryType] += u.carryAmount;
                u.carryAmount = 0;
                u.carryType = null;
              }
            }
          }
        }
      } else if (u.order === 'return_res') {
        const drop = u.targetEntity;
        if (!drop || !drop.alive) {
          u.order = 'idle';
        } else {
          const dist = Math.hypot(drop.x - u.x, drop.z - u.z);
          if (dist > drop.radius + 1.35) {
            const mv = this._followPath(u, dt, stats.speed);
            moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
          } else {
            if (u.carryType && u.carryAmount > 0) {
              const amt = Math.round(u.carryAmount);
              this.players[u.team].resources[u.carryType] += amt;
              this.players[u.team].stats.gathered += amt;
              if (u.team === 0 && amt > 0) {
                this._spawnFloating(u.x, u.y + 2.15, u.z, `+${amt}`, '#fde047', u.carryType);
              }
            }
            u.carryAmount = 0;
            u.carryType = null;
            if (u.targetResource && u.targetResource.active) {
              u.order = 'gather';
              u.path = this.map.findPath(u.x, u.z, u.targetResource.x, u.targetResource.z, u.team);
            } else {
              u.order = 'idle';
            }
          }
        }
      } else if (u.order === 'build' && u.type === 'villager') {
        const b = u.targetEntity;
        if (!b || !b.alive || (b.complete && b.hp >= b.maxHp)) {
          // If finished a farm, start harvesting it immediately!
          if (b && b.alive && b.complete && b.type === 'farm') {
            u.order = 'gather';
            u.targetResource = { isFarmBuilding: true, building: b, type: 'food', x: b.x, z: b.z, radius: 1.5, amount: b.foodLeft, active: true };
          } else {
            // Auto-continue to next adjacent incomplete construction (great for wall lines!)
            let nextSite = null;
            let bestD = 14;
            for (const ob of this.buildings) {
              if (!ob.alive || ob.team !== u.team || ob.complete) continue;
              const d = Math.hypot(ob.x - u.x, ob.z - u.z);
              if (d < bestD) { bestD = d; nextSite = ob; }
            }
            if (nextSite) {
              this.commandBuild(u, nextSite);
            } else {
              u.order = 'idle';
            }
          }
        } else {
          const dist = Math.hypot(b.x - u.x, b.z - u.z);
          if (dist > b.radius + 1.4) {
            const mv = this._followPath(u, dt, stats.speed);
            moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
          } else {
            u.yaw = Math.atan2(b.x - u.x, b.z - u.z);
            u.gatherAnim = 0.25;
            if (!b.complete) {
              const inc = dt / b.buildTime;
              b.progress = Math.min(1, b.progress + inc);
              b.hp = Math.min(b.maxHp, b.hp + b.maxHp * inc * 0.85);
              b.mesh.body.scale.y = 0.15 + b.progress * 0.85;
              if (u.team === 0) this.audio?.playBuildHammer();
              if (b.progress >= 1) {
                b.complete = true;
                b.hp = b.maxHp;
                b.mesh.body.scale.y = 1;
                b.mesh.scaffold.visible = false;
                this.map.paintGroundSplat(b.x, b.z, b.radius + 3.2, BUILDINGS[b.type].isFarm ? 0 : 0.78, BUILDINGS[b.type].isFarm ? 0.85 : 0.4, 0);
                this.players[b.team].stats.buildingsBuilt++;
                if (b.team === 0) {
                  const fem = ['house', 'lumber_camp', 'farm', 'archery_range', 'siege_workshop', 'blacksmith', 'tower', 'wall', 'castle'].includes(b.type);
                  this._pushAlert(`${BUILDINGS[b.type].name} ${fem ? 'concluída' : 'concluído'}!`, 'good');
                  this.audio?.playBuildComplete();
                }
              }
            } else {
              // Repair building for small wood fraction
              b.hp = Math.min(b.maxHp, b.hp + 26 * dt);
            }
          }
        }
      } else if (u.targetEntity && u.targetEntity.alive && u.targetEntity.team !== u.team) {
        // Combat engagement
        const tgt = u.targetEntity;
        const dist = Math.hypot(tgt.x - u.x, tgt.z - u.z) - (tgt.radius || 0.45);
        if (dist <= stats.range) {
          u.yaw = Math.atan2(tgt.x - u.x, tgt.z - u.z);
          if (u.attackCd <= 0) {
            u.attackCd = cfg.cooldown;
            u.attackAnim = 1.0;
            // High-ground +15% advantage!
            let dmg = stats.attack;
            if (u.y > this.map.getHeight(tgt.x, tgt.z) + 0.65) dmg = Math.round(dmg * 1.15);

            if (cfg.projectile) {
              this._fireProjectile(cfg.projectile, u.team, u.x, u.y + (cfg.role === 'siege' ? 2.2 : 1.35), u.z, tgt, dmg, cfg.aoe || 0);
            } else {
              this._applyDamage(u.team, u.type, tgt, dmg, false, false);
              this._spawnParticles((u.x + tgt.x) * 0.5, u.y + 1.15, (u.z + tgt.z) * 0.5, 0xfef08a, 5);
              if (tgt.kind === 'unit') {
                const kd = Math.max(0.25, Math.hypot(tgt.x - u.x, tgt.z - u.z));
                tgt.knockX = ((tgt.x - u.x) / kd) * 3.8;
                tgt.knockZ = ((tgt.z - u.z) / kd) * 3.8;
              }
              if (u.team === 0 || tgt.team === 0) this.audio?.playSwordClash();
            }
          }
        } else if (u.stance !== 'stand') {
          if (u.repathCd <= 0 || u.path.length === 0) {
            u.repathCd = 0.75;
            u.path = this.map.findPath(u.x, u.z, tgt.x, tgt.z, u.team, 1400);
          }
          const mv = this._followPath(u, dt, stats.speed);
          moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
        } else {
          u.targetEntity = null;
        }
      } else if (u.order === 'move' || u.order === 'attack_move') {
        const mv = this._followPath(u, dt, stats.speed);
        moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
        if (!moving && u.path.length === 0) u.order = 'idle';
      } else if (u.order === 'patrol') {
        const mv = this._followPath(u, dt, stats.speed);
        moveDirX = mv.x; moveDirZ = mv.z; moving = mv.moving;
        if (!moving && u.patrolA && u.patrolB) {
          const curGoal = u.targetPos;
          const next = (Math.hypot(curGoal.x - u.patrolB.x, curGoal.z - u.patrolB.z) < 2) ? u.patrolA : u.patrolB;
          u.targetPos = { x: next.x, z: next.z };
          u.path = this.map.findPath(u.x, u.z, next.x, next.z, u.team);
        }
      } else if (u.order === 'attack') {
        u.order = 'idle';
        u.targetEntity = null;
      }

      // Soft separation force to prevent unit overlap
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = this.units[j];
        if (!o.alive) continue;
        const dx = u.x - o.x;
        const dz = u.z - o.z;
        const minD = u.radius + o.radius + 0.14;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) * 3.8;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }
      if (sepX !== 0 || sepZ !== 0) {
        const nx = THREE.MathUtils.clamp(u.x + sepX * dt, -85, 85);
        const nz = THREE.MathUtils.clamp(u.z + sepZ * dt, -85, 85);
        const { cx, cz } = this.map.worldToCell(nx, nz);
        if (this.map.isCellWalkable(cx, cz, u.team)) {
          u.x = nx; u.z = nz;
        }
      }

      u.y = this.map.getHeight(u.x, u.z);
      u.mesh.root.position.set(u.x, u.y, u.z);
      u.mesh.root.rotation.y = u.yaw;

      // Procedural articulation & animations
      this._animateUnit(u, dt, moving, Math.hypot(moveDirX, moveDirZ));

      // Visibility in Fog of War (hide enemy units outside player vision)
      if (u.team === 1) {
        u.mesh.root.visible = this.map.isVisible(u.x, u.z);
      }

      // Auto-convert nearby neutral sheep (classic AoE herding!)
      for (const s of this.map.sheep) {
        if (!s.alive || s.owner !== -1) continue;
        if (Math.hypot(s.x - u.x, s.z - u.z) < 6.5) {
          s.owner = u.team;
          const fac = FACTIONS[this.players[u.team].factionId];
          if (fac && s.mesh.collarMat) s.mesh.collarMat.color.setHex(fac.colorHex);
          if (u.team === 0) {
            this._spawnFloating(s.x, this.map.getHeight(s.x, s.z) + 1.4, s.z, '+1 Carneiro', '#fef08a');
            this.audio?.playUI('click');
          }
        }
      }
    }
    // Hide un-explored enemy buildings; keep explored ones visible in dimmed memory
    for (const b of this.buildings) {
      if (b.team === 1) b.mesh.root.visible = this.map.isExplored(b.x, b.z);
    }
    // Hide wild deer & unowned sheep outside player active vision & unexplored resource nodes
    for (const d of this.map.deer) {
      if (d.alive) d.mesh.root.visible = this.map.isVisible(d.x, d.z);
    }
    for (const s of this.map.sheep) {
      if (s.alive) s.mesh.root.visible = s.owner === 0 || this.map.isVisible(s.x, s.z);
    }
    for (let i = 0; i < this.map.resources.length; i++) {
      const r = this.map.resources[i];
      if (r.active) r.mesh.visible = this.map.isExplored(r.x, r.z);
    }
    for (const br of this.map.bridges) {
      if (br.mesh) {
        br.mesh.visible = this.map.isExplored(br.cx, br.cz)
          || this.map.isExplored(br.cx - br.dirX * br.halfLen * 0.7, br.cz - br.dirZ * br.halfLen * 0.7)
          || this.map.isExplored(br.cx + br.dirX * br.halfLen * 0.7, br.cz + br.dirZ * br.halfLen * 0.7);
      }
    }
    for (const lm of this.map.landmarks) {
      lm.mesh.root.visible = this.mode === 'conquest' || this.mode === 'sandbox' || this.map.isExplored(lm.x, lm.z);
    }
  }

  _followPath(u, dt, speed) {
    if (!u.path || u.path.length === 0) return { x: 0, z: 0, moving: false };
    const wp = u.path[0];
    const dx = wp.x - u.x;
    const dz = wp.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.55) {
      u.path.shift();
      return { x: dx, z: dz, moving: u.path.length > 0 };
    }
    const step = Math.min(dist, speed * dt);
    const nx = u.x + (dx / dist) * step;
    const nz = u.z + (dz / dist) * step;
    u.x = THREE.MathUtils.clamp(nx, -85, 85);
    u.z = THREE.MathUtils.clamp(nz, -85, 85);
    u.yaw = Math.atan2(dx, dz);
    if (u.mesh.isCavalry && u.team === 0 && Math.random() < 0.04) this.audio?.playHorseStep();
    return { x: (dx / dist) * speed, z: (dz / dist) * speed, moving: true };
  }

  _animateUnit(u, dt, moving, spd) {
    const m = u.mesh;
    if (m.carrySack) m.carrySack.visible = u.carryAmount > 0.5;
    if (u.type === 'villager' && (m.toolAxe || m.toolPickaxe)) {
      const resType = u.targetResource?.type || u.carryType;
      const workingWood = (u.order === 'gather' || u.order === 'return_res') && resType === 'wood';
      const workingMine = (u.order === 'gather' || u.order === 'return_res') && (resType === 'gold' || resType === 'stone');
      const showAxe = workingWood || u.order === 'build';
      const showPick = workingMine;
      if (m.toolAxe) m.toolAxe.visible = !!showAxe;
      if (m.toolPickaxe) m.toolPickaxe.visible = !!showPick;
    }

    if (m.mixer) {
      if (u.attackAnim > 0) m.setAnim('attack', 1.55);
      else if (u.gatherAnim > 0) m.setAnim('gather', 1.45);
      else if (moving) m.setAnim('walk', Math.max(0.85, spd * 0.28));
      else m.setAnim('idle', 1.0);
      // Physical lunge & body weight during melee strikes and axe swings
      const strike = Math.max(u.attackAnim, u.gatherAnim);
      if (strike > 0 && !m.isCavalry) {
        const pulse = Math.sin(Math.min(1, strike) * Math.PI);
        m.rig.position.z = pulse * 0.22;
        m.rig.rotation.x = pulse * 0.14;
      } else if (!m.isCavalry) {
        m.rig.position.z *= Math.max(0, 1 - dt * 12);
        m.rig.rotation.x *= Math.max(0, 1 - dt * 12);
      }
      if (m.horseRig) {
        const hr = m.horseRig;
        if (moving) {
          u.animTime += dt * Math.max(8.0, spd * 2.1);
          const p = u.animTime;
          const phaseOffsets = [0, 0.45, Math.PI, Math.PI + 0.45];
          hr.legs.forEach((leg, li) => {
            const ph = p + phaseOffsets[li];
            const swing = Math.sin(ph) * 0.56;
            leg.hip.rotation.x = swing;
            leg.knee.rotation.x = leg.isFront
              ? Math.max(0, -Math.cos(ph)) * 0.72
              : -Math.max(0, Math.cos(ph)) * 0.52;
          });
          hr.neckGroup.rotation.x = Math.sin(p) * 0.08;
          hr.tailGroup.rotation.x = 0.28 + Math.sin(p * 2) * 0.12;
          hr.group.position.y = Math.abs(Math.sin(p)) * 0.08;
        } else {
          const k = Math.min(1, dt * 10);
          hr.legs.forEach((leg) => {
            leg.hip.rotation.x *= (1 - k);
            leg.knee.rotation.x *= (1 - k);
          });
          hr.neckGroup.rotation.x *= (1 - k);
          hr.tailGroup.rotation.x *= (1 - k);
          hr.group.position.y *= (1 - k);
        }
      }
      m.mixer.update(dt);
    }

    if (m.isSiege && m.horseLegs?.length && moving) {
      m.horseLegs.forEach((w) => { w.rotation.x += dt * spd * 1.4; });
    }
    if (m.siegeArm) {
      if (u.type === 'ram') {
        m.siegeArm.position.z = 0.35 + (u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) * 0.55 : 0);
      } else {
        m.siegeArm.rotation.x = u.attackAnim > 0 ? Math.sin(u.attackAnim * Math.PI) * 1.15 : -0.35;
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);
      const x = THREE.MathUtils.lerp(p.sx, p.tx, t);
      const z = THREE.MathUtils.lerp(p.sz, p.tz, t);
      const y = THREE.MathUtils.lerp(p.sy, p.ty, t) + Math.sin(t * Math.PI) * p.arcHeight;
      const dx = x - p.mesh.position.x;
      const dy = y - p.mesh.position.y;
      const dz = z - p.mesh.position.z;
      p.mesh.position.set(x, y, z);
      if (dx * dx + dy * dy + dz * dz > 1e-6) {
        p.mesh.lookAt(x + dx, y + dy, z + dz);
      }

      if (t >= 1) {
        this.entityRoot.remove(p.mesh);
        this.projectiles.splice(i, 1);
        if (p.aoe > 0) {
          this._spawnParticles(p.tx, p.ty, p.tz, 0xf97316, 10);
          this.audio?.playSiegeBoom();
          for (const u of this.units) {
            if (u.alive && u.team !== p.team && Math.hypot(u.x - p.tx, u.z - p.tz) <= p.aoe) {
              this._applyDamage(p.team, null, u, p.damage, true);
            }
          }
          for (const b of this.buildings) {
            if (b.alive && b.team !== p.team && Math.hypot(b.x - p.tx, b.z - p.tz) <= p.aoe + b.radius) {
              this._applyDamage(p.team, null, b, p.damage * 1.4, true);
            }
          }
        } else if (p.target && p.target.alive) {
          this._applyDamage(p.team, null, p.target, p.damage, true);
          this._spawnParticles(p.tx, p.ty, p.tz, 0xfde047, 2);
        }
      }
    }
  }

  _updateVfx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 12 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      if (pt.life <= 0) {
        this.entityRoot.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.commandMarkers.length - 1; i >= 0; i--) {
      const cm = this.commandMarkers[i];
      cm.life -= dt;
      const s = 1 + (0.7 - cm.life) * 1.1;
      cm.mesh.scale.set(s, s, 1);
      cm.mesh.material.opacity = Math.max(0, cm.life / 0.7);
      if (cm.life <= 0) {
        this.entityRoot.remove(cm.mesh);
        this.commandMarkers.splice(i, 1);
      }
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.life -= dt;
      c.fall = Math.min(1, c.fall + dt * 3.5);
      c.mesh.rotation.x = c.fall * (Math.PI * 0.48);
      if (c.life <= 0) {
        this.entityRoot.remove(c.mesh);
        this.corpses.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += dt * 1.6;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      this.alerts[i].life -= dt;
      if (this.alerts[i].life <= 0) this.alerts.splice(i, 1);
    }
  }

  _updateSurvival(dt) {
    this.survivalTimer -= dt;
    if (this.survivalTimer <= 0) {
      this.survivalWave++;
      this.survivalTimer = Math.max(24, 42 - this.survivalWave * 2);
      const count = 4 + this.survivalWave * 2;
      const spawn = this.map.aiStart;
      const pool = this.survivalWave <= 1 ? ['militia', 'archer']
        : this.survivalWave <= 3 ? ['spearman', 'man_at_arms', 'archer', 'light_cav']
        : ['man_at_arms', 'crossbowman', 'heavy_cav', 'ram', 'catapult'];

      this._pushAlert(`⚠ Onda ${this.survivalWave} de invasores a caminho (${count} unidades)!`, 'warn');
      this.audio?.playAgeUpFanfare();

      const tc = this.buildings.find((b) => b.alive && b.team === 0 && b.type === 'town_center');
      for (let i = 0; i < count; i++) {
        const uid = pool[i % pool.length];
        const u = this.spawnUnit(uid, 1, spawn.x + (Math.random() - 0.5) * 14, spawn.z + (Math.random() - 0.5) * 14);
        if (tc) this.issueMoveGroup([u], tc.x, tc.z, true, false);
      }
      if (this.survivalWave >= 8) {
        this.gameOver = { winner: 0, reason: 'Você resistiu às 8 ondas de invasão!' };
        this.audio?.playVictory();
      }
    }
  }

  _updateVictoryConditions(dt) {
    if (this.mode === 'sandbox') return;

    // Monumental Wonder Victory (120s)
    for (let t = 0; t < 2; t++) {
      const hasWonder = this.buildings.some((b) => b.alive && b.complete && b.team === t && b.type === 'wonder');
      if (hasWonder) {
        this.wonderTimer[t] += dt;
        if (this.wonderTimer[t] >= 120) {
          this.gameOver = { winner: t, reason: 'Vitória Monumental pela construção do Monumento Imperial!' };
          t === 0 ? this.audio?.playVictory() : this.audio?.playDefeat();
          return;
        }
      } else {
        this.wonderTimer[t] = 0;
      }
    }

    // Conquest landmarks capture
    if (this.mode === 'conquest') {
      const held = [0, 0];
      for (const lm of this.map.landmarks) {
        let p0 = 0; let p1 = 0;
        for (const u of this.units) {
          if (!u.alive) continue;
          if (Math.hypot(u.x - lm.x, u.z - lm.z) <= lm.radius) {
            if (u.team === 0) p0++; else p1++;
          }
        }
        if (p0 > p1) { lm.owner = 0; lm.mesh.ringMat.color.setHex(FACTIONS[this.players[0].factionId].colorHex); }
        else if (p1 > p0) { lm.owner = 1; lm.mesh.ringMat.color.setHex(FACTIONS[this.players[1].factionId].colorHex); }
        if (lm.owner >= 0) held[lm.owner]++;
      }
      if (held[0] >= 2) this.conquestScore[0] = Math.min(100, this.conquestScore[0] + dt * (held[0] * 0.9));
      if (held[1] >= 2) this.conquestScore[1] = Math.min(100, this.conquestScore[1] + dt * (held[1] * 0.9));
      if (this.conquestScore[0] >= 100) {
        this.gameOver = { winner: 0, reason: 'Vitória Territorial! Você dominou os Marcos Imperiais.' };
        this.audio?.playVictory(); return;
      }
      if (this.conquestScore[1] >= 100) {
        this.gameOver = { winner: 1, reason: 'Derrota Territorial! O inimigo dominou os Marcos Imperiais.' };
        this.audio?.playDefeat(); return;
      }
    }

    // Annihilation check
    const p0Alive = this.buildings.some((b) => b.alive && b.team === 0 && (b.type === 'town_center' || b.type === 'castle'))
      || this.buildings.some((b) => b.alive && b.team === 0);
    if (!p0Alive) {
      this.gameOver = { winner: 1, reason: 'Todos os seus edifícios foram destruídos.' };
      this.audio?.playDefeat(); return;
    }

    if (this.mode === 'skirmish' || this.mode === 'conquest') {
      const p1Alive = this.buildings.some((b) => b.alive && b.team === 1 && (b.type === 'town_center' || b.type === 'castle'))
        || this.buildings.some((b) => b.alive && b.team === 1);
      if (!p1Alive) {
        this.gameOver = { winner: 0, reason: 'Você arrasou todas as bases inimigas!' };
        this.audio?.playVictory();
      }
    }
  }

  _updateTutorial() {
    if (this.mode !== 'tutorial') return;
    const f = this.tutorialFlags;
    if (this.tutorialStep === 0 && f.movedCam) this.tutorialStep = 1;
    else if (this.tutorialStep === 1 && f.gathered) this.tutorialStep = 2;
    else if (this.tutorialStep === 2 && f.builtHouse) this.tutorialStep = 3;
    else if (this.tutorialStep === 3 && f.builtBarracks) this.tutorialStep = 4;
    else if (this.tutorialStep === 4 && f.trainedSoldier) this.tutorialStep = 5;
    else if (this.tutorialStep === 5 && f.agedUp) this.tutorialStep = 6;
    else if (this.tutorialStep === 6 && f.attacked) {
      this.tutorialStep = 7;
      this.gameOver = { winner: 0, reason: 'Tutorial concluído! Você domina as bases de Crown of Ashes.' };
      this.audio?.playVictory();
    }
  }

  _refreshFog(revealAll) {
    if (revealAll) { this.map.revealAll(); return; }
    const sources = [];
    for (const u of this.units) {
      if (u.alive && u.team === 0) sources.push({ x: u.x, z: u.z, vision: UNITS[u.type].vision });
    }
    for (const b of this.buildings) {
      if (b.alive && b.team === 0) sources.push({ x: b.x, z: b.z, vision: BUILDINGS[b.type].vision });
    }
    for (const s of this.map.sheep) {
      if (s.alive && s.owner === 0) sources.push({ x: s.x, z: s.z, vision: 6.5 });
    }
    this.map.updateFog(sources, false);
  }

  // ---- Save / Load Serialization ----
  serialize() {
    return {
      version: 1,
      mode: this.mode,
      mapType: this.mapType,
      seed: this.seed,
      difficulty: this.difficulty,
      playerFaction: this.playerFactionId,
      aiFaction: this.aiFactionId,
      gameTime: this.gameTime,
      conquestScore: [...this.conquestScore],
      survivalWave: this.survivalWave,
      players: JSON.parse(JSON.stringify(this.players)),
      fogData: Array.from(this.map.fogData),
      buildings: this.buildings.map((b) => ({
        type: b.type, team: b.team, x: b.x, z: b.z, hp: b.hp, complete: b.complete, progress: b.progress, foodLeft: b.foodLeft, queue: b.queue
      })),
      units: this.units.map((u) => ({
        type: u.type, team: u.team, x: u.x, z: u.z, hp: u.hp, yaw: u.yaw
      }))
    };
  }

  _restoreSnapshot(snap) {
    this.gameTime = snap.gameTime || 0;
    this.conquestScore = snap.conquestScore || [0, 0];
    this.survivalWave = snap.survivalWave || 0;
    this.players = snap.players;
    for (const bd of snap.buildings) {
      const b = this.spawnBuilding(bd.type, bd.team, bd.x, bd.z, bd.complete);
      b.hp = bd.hp; b.progress = bd.progress; b.foodLeft = bd.foodLeft; b.queue = bd.queue || [];
      b.mesh.body.scale.y = bd.complete ? 1 : (0.15 + bd.progress * 0.85);
      b.mesh.scaffold.visible = !bd.complete;
    }
    for (const ud of snap.units) {
      const u = this.spawnUnit(ud.type, ud.team, ud.x, ud.z);
      u.hp = ud.hp; u.yaw = ud.yaw || 0;
    }
    if (snap.fogData && snap.fogData.length === this.map.fogData.length) {
      this.map.fogData.set(snap.fogData);
      this.map.fogTexture.needsUpdate = true;
    }
  }

  getTelemetry(fps = 60, drawCalls = 0) {
    const p = this.players[0];
    const ai = this.players[1];
    const pop = this.getPopulation(0);
    const idleV = this.units.filter((u) => u.team === 0 && u.alive && u.type === 'villager' && u.order === 'idle').length;
    const mil0 = this.units.filter((u) => u.team === 0 && u.alive && u.type !== 'villager').length;
    const mil1 = this.units.filter((u) => u.team === 1 && u.alive && u.type !== 'villager').length;
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      faction: p.factionId,
      age: p.age + 1,
      ageName: AGES[p.age].name,
      fps,
      drawCalls,
      resources: {
        wood: Math.floor(p.resources.wood),
        food: Math.floor(p.resources.food),
        gold: Math.floor(p.resources.gold),
        stone: Math.floor(p.resources.stone)
      },
      popUsed: pop.used,
      popCap: pop.cap,
      villagers: this.units.filter((u) => u.team === 0 && u.type === 'villager').length,
      idleVillagers: idleV,
      military: mil0,
      aiMilitary: mil1,
      aiAge: ai.age + 1,
      aiState: this.ai.state,
      selected: this.selection.length,
      gameOver: this.gameOver
    };
  }

  dispose() {
    this.scene.remove(this.entityRoot);
    this.map.dispose();
  }
}
