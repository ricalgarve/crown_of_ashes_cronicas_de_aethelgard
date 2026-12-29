import { DIFFICULTIES } from '../data/factions.js';
import { AGES, BUILDINGS, UNITS } from '../data/catalog.js';

/**
 * Honest Strategic RTS AI (Zero free-resource cheating!):
 * Collects every resource with real villagers, maintains economy ratios,
 * constructs bases & defenses, researches technologies, advances Ages,
 * analyzes player composition to produce counter-units, and executes coordinated raids/retreats.
 */
export class RTSAI {
  constructor(world, team = 1, difficultyId = 'normal') {
    this.world = world;
    this.team = team;
    this.cfg = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[1];
    this.timer = 0.8;
    this.waveTimer = 42;
    this.state = 'economy';
    this.scoutSent = false;
  }

  update(dt) {
    this.timer -= dt;
    this.waveTimer -= dt;
    if (this.timer > 0) return;
    this.timer = this.cfg.decisionInterval;

    const w = this.world;
    const p = w.players[this.team];
    const tc = w.buildings.find((b) => b.alive && b.team === this.team && b.type === 'town_center');
    if (!tc) return;

    const myUnits = w.units.filter((u) => u.alive && u.team === this.team);
    const villagers = myUnits.filter((u) => u.type === 'villager');
    const military = myUnits.filter((u) => u.type !== 'villager');
    const myBlds = w.buildings.filter((b) => b.alive && b.team === this.team);
    const pop = w.getPopulation(this.team);

    // 1. Keep idle villagers gathering according to balanced economy needs
    const idleV = villagers.filter((u) => u.order === 'idle');
    const desiredRes = p.age === 0 ? ['wood', 'food', 'food', 'wood']
      : p.resources.food < 200 ? ['food', 'wood', 'gold', 'food']
      : p.resources.wood < 180 ? ['wood', 'food', 'wood', 'gold']
      : p.resources.stone < 120 && p.age >= 2 ? ['stone', 'gold', 'wood', 'food']
      : ['gold', 'food', 'wood', 'stone'];
    idleV.forEach((v, idx) => {
      const rType = desiredRes[idx % desiredRes.length];
      const node = w.map.findNearestResource(rType, v.x, v.z, 36) || w.map.findNearestResource('wood', v.x, v.z, 40);
      if (node) w.commandGather(v, node);
    });

    // 2. Train Villagers up to target economy
    if (villagers.length < this.cfg.targetVillagers && tc.queue.length < 2 && pop.used < pop.cap) {
      w.queueUnit(tc, 'villager');
    }

    // 3. Build Houses proactively before pop-cap stall
    if (pop.cap - pop.used <= 3 && myBlds.filter((b) => !b.complete && b.type === 'house').length === 0) {
      this._tryBuildNear('house', tc.x, tc.z, 8, 16, villagers);
    }

    // 4. Advance Ages when affordable
    if (p.age + 1 < this.cfg.maxAge && p.agingTo < 0 && w.canAfford(this.team, w.getModifiedCost(this.team, AGES[p.age + 1].cost, 'age'))) {
      w.queueAgeUp(tc);
    }

    // 5. Key Economy & Military Buildings Progression
    const countType = (t) => myBlds.filter((b) => b.type === t).length;
    if (countType('lumber_camp') === 0) this._tryBuildNear('lumber_camp', tc.x, tc.z, 10, 20, villagers);
    if (p.age >= 1) {
      if (countType('barracks') === 0) this._tryBuildNear('barracks', tc.x, tc.z, 8, 18, villagers);
      if (countType('archery_range') === 0) this._tryBuildNear('archery_range', tc.x, tc.z, 9, 19, villagers);
      if (countType('farm') < 3) this._tryBuildNear('farm', tc.x, tc.z, 6, 14, villagers);
      if (countType('tower') === 0) this._tryBuildNear('tower', tc.x + (this.team === 1 ? -11 : 11), tc.z + (this.team === 1 ? 11 : -11), 3, 10, villagers);
    }
    if (p.age >= 2) {
      if (countType('stables') === 0) this._tryBuildNear('stables', tc.x, tc.z, 10, 21, villagers);
      if (countType('blacksmith') === 0) this._tryBuildNear('blacksmith', tc.x, tc.z, 7, 15, villagers);
      if (countType('mining_camp') === 0) this._tryBuildNear('mining_camp', tc.x, tc.z, 10, 22, villagers);
    }
    if (p.age >= 3) {
      if (countType('siege_workshop') === 0) this._tryBuildNear('siege_workshop', tc.x, tc.z, 10, 22, villagers);
      if (countType('castle') === 0) this._tryBuildNear('castle', tc.x + (this.team === 1 ? -9 : 9), tc.z + (this.team === 1 ? 9 : -9), 4, 12, villagers);
    }

    // 6. Research helpful technologies
    const smith = myBlds.find((b) => b.complete && b.type === 'blacksmith' && b.queue.length === 0);
    if (smith) {
      for (const tId of BUILDINGS.blacksmith.techs) {
        if (!p.techs[tId] && w.queueTech(smith, tId)) break;
      }
    }
    const lumber = myBlds.find((b) => b.complete && b.type === 'lumber_camp' && b.queue.length === 0);
    if (lumber && !p.techs.steel_axe) w.queueTech(lumber, 'steel_axe');

    // 7. Adaptive Counter-Unit Composition
    const playerUnits = w.units.filter((u) => u.alive && u.team === 0);
    const pCav = playerUnits.filter((u) => UNITS[u.type].tags.includes('cavalry')).length;
    const pArch = playerUnits.filter((u) => UNITS[u.type].tags.includes('ranged')).length;
    const pHeavy = playerUnits.filter((u) => UNITS[u.type].tags.includes('heavy')).length;

    const barracks = myBlds.find((b) => b.complete && b.type === 'barracks' && b.queue.length < 2);
    if (barracks && pop.used < pop.cap) {
      const choice = (pCav >= 2 && Math.random() < this.cfg.counterWeight && p.age >= 1) ? 'spearman'
        : p.age >= 2 ? 'man_at_arms' : 'militia';
      w.queueUnit(barracks, choice);
    }
    const range = myBlds.find((b) => b.complete && b.type === 'archery_range' && b.queue.length < 2);
    if (range && pop.used < pop.cap) {
      const choice = (pHeavy >= 2 && p.age >= 2) ? 'crossbowman' : 'archer';
      w.queueUnit(range, choice);
    }
    const stable = myBlds.find((b) => b.complete && b.type === 'stables' && b.queue.length < 2);
    if (stable && pop.used < pop.cap) {
      const choice = (pArch >= 3 || Math.random() < 0.5) ? 'light_cav' : (p.age >= 3 ? 'heavy_cav' : 'light_cav');
      w.queueUnit(stable, choice);
    }
    const siege = myBlds.find((b) => b.complete && b.type === 'siege_workshop' && b.queue.length < 1);
    if (siege && pop.used < pop.cap) {
      w.queueUnit(siege, p.age >= 4 ? 'trebuchet' : (Math.random() > 0.5 ? 'ram' : 'catapult'));
    }

    // 8. Defend base immediately if player attacks near Town Center
    const threat = playerUnits.find((u) => Math.hypot(u.x - tc.x, u.z - tc.z) < 26);
    if (threat) {
      this.state = 'defending';
      w.issueMoveGroup(military, threat.x, threat.z, true, false);
      return;
    }

    // 9. Early scouting
    if (!this.scoutSent && military.length >= 2 && Math.random() < this.cfg.scoutRate) {
      this.scoutSent = true;
      w.issueMoveGroup([military[0]], w.map.playerStart.x + 14, w.map.playerStart.z - 14, true, false);
    }

    // 10. Coordinated Attack Waves & Strategic Retreat
    const idleMil = military.filter((u) => u.order === 'idle' || u.order === 'attack_move');
    if (military.length >= this.cfg.attackWaveMin && this.waveTimer <= 0) {
      this.state = 'attacking';
      this.waveTimer = Math.max(26, 48 - this.cfg.maxAge * 3);
      const target = w.buildings.find((b) => b.alive && b.team === 0 && b.type === 'town_center')
        || w.buildings.find((b) => b.alive && b.team === 0);
      if (target) {
        w.issueMoveGroup(idleMil, target.x, target.z, true, false);
      }
    } else if (this.cfg.id === 'very_hard' && this.state === 'attacking' && military.length <= 2) {
      // Tactical retreat when severely outnumbered
      this.state = 'retreating';
      w.issueMoveGroup(military, tc.x - 4, tc.z + 4, false, false);
    } else {
      this.state = p.age >= 3 ? 'expanding' : 'economy';
    }
  }

  _tryBuildNear(typeId, cx, cz, minR, maxR, villagers) {
    const w = this.world;
    if (w.players[this.team].age < BUILDINGS[typeId].age) return false;
    const cost = w.getModifiedCost(this.team, BUILDINGS[typeId].cost, 'building', typeId);
    if (!w.canAfford(this.team, cost)) return false;

    for (let attempt = 0; attempt < 10; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = minR + Math.random() * (maxR - minR);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (w.canPlaceBuilding(typeId, this.team, x, z)) {
        const builder = villagers.find((v) => v.order === 'idle') || villagers[0];
        w.placeBuildingCommand(typeId, this.team, x, z, builder ? [builder] : []);
        return true;
      }
    }
    return false;
  }
}
