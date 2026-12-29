import * as THREE from 'three';
import { RTSRenderer } from './engine/renderer.js';
import { loadRTSAssets } from './engine/assetLoader.js';
import { RTSAudio } from './audio/rtsAudio.js';
import { RTSWorld } from './sim/rtsWorld.js';
import { RTSUI } from './ui/rtsUI.js';
import { createBuildingMesh, setModelAssets } from './render/proceduralModels.js';
import { BUILDINGS } from './data/catalog.js';

let loadedAssets = null;

const appEl = document.getElementById('app');
const canvas = document.getElementById('rts-canvas');
const selBoxEl = document.getElementById('selection-box');
const floatingLayerEl = document.getElementById('floating-layer');
const uiRoot = document.getElementById('ui-root');

const audio = new RTSAudio();
const rtsRenderer = new RTSRenderer(canvas);
const scene = rtsRenderer.scene;
const camera = rtsRenderer.camera;

const settings = { quality: 'balanced', dayNight: false, musicVol: 0.42, sfxVol: 0.78, showFps: false };
let world = null;
let appMode = 'menu'; // menu | playing | trailer
let buildGhost = null;
let buildPlacementType = null;
let commandMode = null; // null | 'attack_move' | 'patrol'
let controlGroups = { 1: [], 2: [], 3: [] };
let endModalShown = false;

// Input state
const keys = {};
let isDragging = false;
let isPanning = false;
let isRotating = false;
let lastRotX = 0;
let dragStart = { x: 0, y: 0 };
let lastPan = { x: 0, y: 0 };
let mobileBoxMode = false;
let lastTapTime = 0;
let lastTapUnitType = null;
let mousePos = { x: 0, y: 0 };
let mouseActive = false;
document.documentElement.addEventListener('mouseleave', () => { mouseActive = false; });
let lastClickTime = 0;
let lastClickUnitType = null;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

// FPS tracking
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;
let trailerTime = 0;

function clearWorld() {
  clearBuildGhost();
  if (world) {
    world.dispose();
    world = null;
  }
  floatingLayerEl.innerHTML = '';
  ui._hpPool = [];
  ui._floatPool = [];
}

function buildShowcaseScene() {
  if (!loadedAssets) return;
  clearWorld();
  world = new RTSWorld(scene, audio, {
    mode: 'sandbox',
    mapType: 'twin_rivers',
    seed: 202607,
    playerFaction: 'valoria',
    aiFaction: 'nordheim',
    assets: loadedAssets
  });
  world.map.revealAll();

  // Populate a vibrant live medieval settlement & skirmish near the river ford for the menu/trailer!
  world.spawnBuilding('barracks', 0, -34, 34, true);
  world.spawnBuilding('archery_range', 0, -54, 32, true);
  world.spawnBuilding('house', 0, -48, 56, true);
  world.spawnBuilding('house', 0, -40, 56, true);
  world.spawnBuilding('mill', 0, -32, 48, true);
  world.spawnBuilding('farm', 0, -28, 44, true);
  world.spawnBuilding('tower', 0, -24, 24, true);
  world.spawnBuilding('castle', 0, -18, 36, true);

  world.spawnBuilding('town_center', 1, 22, -22, true);
  world.spawnBuilding('castle', 1, 14, -14, true);
  world.spawnBuilding('tower', 1, 6, -24, true);
  world.spawnBuilding('barracks', 1, 30, -16, true);

  const pSquad = [];
  for (let i = 0; i < 6; i++) pSquad.push(world.spawnUnit('man_at_arms', 0, -14 + i * 1.4, 16));
  for (let i = 0; i < 4; i++) pSquad.push(world.spawnUnit('archer', 0, -13 + i * 1.6, 20));
  for (let i = 0; i < 3; i++) pSquad.push(world.spawnUnit('valoria_paladin', 0, -8 + i * 2.2, 12));
  pSquad.push(world.spawnUnit('catapult', 0, -11, 23));

  const aSquad = [];
  for (let i = 0; i < 6; i++) aSquad.push(world.spawnUnit('nordheim_berserker', 1, -2 + i * 1.4, -4));
  for (let i = 0; i < 4; i++) aSquad.push(world.spawnUnit('crossbowman', 1, 0 + i * 1.6, -8));
  for (let i = 0; i < 2; i++) aSquad.push(world.spawnUnit('heavy_cav', 1, 4 + i * 2.2, -2));
  aSquad.push(world.spawnUnit('ram', 1, 2, -10));

  world.issueMoveGroup(pSquad, -2, 2, true, false);
  world.issueMoveGroup(aSquad, -6, 6, true, false);
}

let wallStart = null;
let wallLineGhosts = [];

function clearWallLineGhosts() {
  for (const g of wallLineGhosts) scene.remove(g.root);
  wallLineGhosts = [];
}

function clearBuildGhost() {
  if (buildGhost) {
    scene.remove(buildGhost.root);
    buildGhost = null;
  }
  clearWallLineGhosts();
  wallStart = null;
  buildPlacementType = null;
}

function tintGhost(ghost, valid) {
  ghost.root.traverse((o) => {
    if (o.isMesh && o.material?.color && o !== ghost.selRing) {
      o.material.emissive?.setHex(valid ? 0x16a34a : 0xdc2626);
      if (o.material.emissiveIntensity !== undefined) o.material.emissiveIntensity = 0.45;
    }
  });
}

function updateWallLinePreview(endPt) {
  if (!wallStart || !endPt || !world) return;
  const dx = endPt.x - wallStart.x;
  const dz = endPt.z - wallStart.z;
  const totalDist = Math.hypot(dx, dz);
  const step = 2.15;
  const count = totalDist < 1.2 ? 1 : Math.min(26, Math.floor(totalDist / step) + 1);
  const rotY = totalDist < 1.2 ? 0 : Math.atan2(dx, dz) + Math.PI * 0.5;

  while (wallLineGhosts.length < count) {
    const g = createBuildingMesh('wall', world.playerFactionId);
    g.root.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.6;
      }
    });
    scene.add(g.root);
    wallLineGhosts.push(g);
  }
  for (let i = 0; i < wallLineGhosts.length; i++) {
    const g = wallLineGhosts[i];
    if (i >= count) { g.root.visible = false; continue; }
    const t = count === 1 ? 0 : i / (count - 1);
    const px = wallStart.x + dx * t;
    const pz = wallStart.z + dz * t;
    g.root.visible = true;
    g.root.position.set(px, world.map.getHeight(px, pz), pz);
    g.root.rotation.y = rotY;
    tintGhost(g, world.canPlaceBuilding('wall', 0, px, pz));
  }
  if (buildGhost) buildGhost.root.visible = false;
}

function setSelection(list) {
  if (!world) return;
  for (const e of world.selection) {
    if (e.mesh?.selRing) e.mesh.selRing.visible = false;
  }
  world.selection = list.filter((e) => e && e.alive);
  for (const e of world.selection) {
    if (e.mesh?.selRing) e.mesh.selRing.visible = true;
  }
}

function requestAnyFullscreen() {
  const el = document.documentElement;
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (fn) {
    try { return Promise.resolve(fn.call(el)).catch(() => false); } catch { return Promise.resolve(false); }
  }
  return Promise.resolve(false);
}

function startGame(cfg) {
  audio.init();
  audio.playUI('click');
  // Auto-enter fullscreen on supported mobile/touch browsers during Start Game user gesture
  if (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900) {
    requestAnyFullscreen();
  }
  clearWorld();
  commandMode = null;
  endModalShown = false;
  controlGroups = { 1: [], 2: [], 3: [] };
  world = new RTSWorld(scene, audio, { ...cfg, assets: loadedAssets });
  appMode = 'playing';
  rtsRenderer.target.set(world.map.playerStart.x, 0, world.map.playerStart.z);
  rtsRenderer.targetZoom = 44;
  rtsRenderer.targetYaw = Math.PI * 0.25;
  ui.closeModal();
  ui.renderHUD();
}

function saveGame() {
  if (!world || appMode !== 'playing') return;
  try {
    localStorage.setItem('crown_of_ashes_save_v1', JSON.stringify(world.serialize()));
    world._pushAlert('Partida salva com sucesso!', 'good');
    audio.playUI('command');
  } catch {
    world._pushAlert('Falha ao salvar partida.', 'warn');
  }
}

function loadGame() {
  try {
    const raw = localStorage.getItem('crown_of_ashes_save_v1');
    if (!raw) return;
    const snap = JSON.parse(raw);
    startGame({
      mode: snap.mode, mapType: snap.mapType, seed: snap.seed,
      difficulty: snap.difficulty, playerFaction: snap.playerFaction,
      aiFaction: snap.aiFaction, snapshot: snap
    });
    world._pushAlert('Partida carregada!', 'good');
  } catch (err) {
    console.error('Erro ao carregar save:', err);
  }
}

function returnToMenu() {
  appMode = 'menu';
  ui.closeModal();
  buildShowcaseScene();
  ui.renderMenu();
}

function startTrailer() {
  audio.init();
  buildShowcaseScene();
  appMode = 'trailer';
  trailerTime = 0;
  ui.renderTrailerOverlay('CROWN OF ASHES', 'Quatro civilizações. Cinco eras de conquista.');
}

const ui = new RTSUI(uiRoot, {
  startGame,
  loadGame,
  saveGame,
  startTrailer,
  exitTrailer: returnToMenu,
  getSettings: () => settings,
  updateSetting: (key, val) => {
    settings[key] = val;
    if (key === 'quality') rtsRenderer.applyQuality(val);
    if (key === 'dayNight') rtsRenderer.setDayNight(val);
    if (key === 'musicVol' || key === 'sfxVol') audio.setVolumes(settings.musicVol, settings.sfxVol);
  },
  onMinimapClick: (wx, wz, isRight) => {
    if (!world) return;
    if (isRight) {
      const units = world.selection.filter((e) => e.alive && e.kind === 'unit' && e.team === 0);
      if (units.length) world.issueMoveGroup(units, wx, wz, commandMode === 'attack_move', commandMode === 'patrol');
      commandMode = null;
    } else {
      rtsRenderer.target.set(wx, 0, wz);
      world.tutorialFlags.movedCam = true;
    }
  },
  findIdleVillager: () => {
    if (!world) return;
    const v = world.units.find((u) => u.alive && u.team === 0 && u.type === 'villager' && u.order === 'idle');
    if (v) {
      setSelection([v]);
      rtsRenderer.target.set(v.x, 0, v.z);
      audio.playUI('click');
    } else {
      world._pushAlert('Todos os aldeões estão trabalhando!', 'info');
    }
  },
  resetCamera: () => { rtsRenderer.targetYaw = Math.PI * 0.25; rtsRenderer.targetZoom = 46; },
  setSpeed: (s) => {
    if (!world) return;
    if (s === 0) { world.paused = true; } else { world.paused = false; world.speed = s; }
  },
  toggleMute: () => audio.toggleMute(),
  openPauseMenu: () => {
    if (!world) return;
    world.paused = true;
    ui.showModal(`
      <h2>JOGO PAUSADO</h2>
      <p>Modo: <strong>${world.mode.toUpperCase()}</strong> • Tempo: ${Math.floor(world.gameTime)}s</p>
      <div class="modal-btns">
        <button class="menu-btn primary" id="m-resume">▶ Continuar</button>
        <button class="menu-btn" id="m-save">💾 Salvar</button>
        <button class="menu-btn" id="m-menu">⌂ Menu Principal</button>
      </div>
    `, {
      '#m-resume': () => { world.paused = false; },
      '#m-save': () => { saveGame(); world.paused = false; },
      '#m-menu': () => returnToMenu()
    });
  },
  startBuildPlacement: (typeId) => {
    if (!world) return;
    const cfg = BUILDINGS[typeId];
    if (world.players[0].age < cfg.age) {
      world._pushAlert(`Requer ${cfg.age + 1}ª Era para construir ${cfg.name}.`, 'warn');
      audio.playUI('error');
      return;
    }
    clearBuildGhost();
    buildPlacementType = typeId;
    commandMode = null;
    const ghost = createBuildingMesh(typeId, world.playerFactionId);
    ghost.root.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.58;
      }
    });
    scene.add(ghost.root);
    buildGhost = ghost;
    audio.playUI('click');
  },
  queueUnit: (b, uid) => world?.queueUnit(b, uid),
  queueTech: (b, tid) => world?.queueTech(b, tid),
  queueAgeUp: (b) => world?.queueAgeUp(b),
  cancelQueue: (b, idx) => world?.cancelQueueItem(b, idx),
  trade: (res, action) => world?.marketTrade(0, res, action),
  filterSelection: (unitType) => setSelection(world.selection.filter((e) => e.type === unitType)),
  setCommandMode: (m) => { commandMode = m; clearBuildGhost(); audio.playUI('click'); },
  orderStop: () => {
    for (const u of world.selection) {
      if (u.kind === 'unit' && u.team === 0) {
        u.order = 'idle'; u.path = []; u.targetEntity = null;
      }
    }
  },
  orderRetreat: () => {
    const units = world.selection.filter((e) => e.alive && e.kind === 'unit' && e.team === 0);
    if (units.length) world.commandRetreat(units);
  },
  setFormation: (f) => { world.formation = f; audio.playUI('click'); },
  setStance: (s) => {
    world.stance = s;
    for (const u of world.selection) if (u.kind === 'unit' && u.team === 0) u.stance = s;
    audio.playUI('click');
  },
  toggleMobileBox: () => {
    mobileBoxMode = !mobileBoxMode;
    audio.playUI('click');
    return mobileBoxMode;
  },
  rotateCameraStep: () => {
    rtsRenderer.targetYaw += Math.PI * 0.25;
    audio.playUI('click');
  },
  clearSelection: () => {
    setSelection([]);
    clearBuildGhost();
    commandMode = null;
    audio.playUI('click');
  },
  toggleFullscreen: () => {
    const el = document.documentElement;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (el.requestFullscreen || el.webkitRequestFullscreen) {
      if (!fsEl) requestAnyFullscreen();
      else (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    } else if (world) {
      // iPhone Safari does not expose Fullscreen API: toggle Zen mode (hide top bar) & show PWA tip once
      const hud = document.querySelector('.hud-root');
      const zen = hud?.classList.toggle('ios-zen');
      if (zen && !window.navigator.standalone) {
        world._pushAlert('iPhone: toque em Compartilhar → Adicionar à Tela de Início para tela cheia total.', 'info');
      }
    }
    audio.playUI('click');
  }
});

// Raycast helper to ground plane / terrain
function raycastTerrain(clientX, clientY) {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  if (!world?.map?.terrainMesh) return null;
  const hits = raycaster.intersectObject(world.map.terrainMesh, false);
  return hits.length ? hits[0].point : null;
}

function projectToScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    z: v.z
  };
}

function pickEntityAt(clientX, clientY) {
  if (!world) return null;
  let best = null;
  let bestDist = 28;
  for (const u of world.units) {
    if (!u.alive || (u.team === 1 && !world.map.isVisible(u.x, u.z))) continue;
    const p = projectToScreen(u.x, u.y + 1.0, u.z);
    if (p.z > 1) continue;
    const d = Math.hypot(p.x - clientX, p.y - clientY);
    if (d < bestDist) { bestDist = d; best = u; }
  }
  if (best) return best;
  let bestB = null;
  let bestBD = 46;
  for (const b of world.buildings) {
    if (!b.alive || (b.team === 1 && !world.map.isExplored(b.x, b.z))) continue;
    const p = projectToScreen(b.x, b.y + 1.8, b.z);
    if (p.z > 1) continue;
    const d = Math.hypot(p.x - clientX, p.y - clientY);
    if (d < bestBD + b.radius * 5) { bestBD = d; bestB = b; }
  }
  return bestB;
}

function pickResourceAt(clientX, clientY) {
  if (!world) return null;
  let best = null;
  let bestD = 30;
  for (const r of world.map.resources) {
    if (!r.active || !world.map.isExplored(r.x, r.z)) continue;
    const p = projectToScreen(r.x, r.y + 1.2, r.z);
    if (p.z > 1) continue;
    const d = Math.hypot(p.x - clientX, p.y - clientY);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function pickDeerAt(clientX, clientY) {
  if (!world) return null;
  for (const deer of world.map.deer) {
    if (!deer.alive) continue;
    const p = projectToScreen(deer.x, world.map.getHeight(deer.x, deer.z) + 0.8, deer.z);
    if (p.z <= 1 && Math.hypot(p.x - clientX, p.y - clientY) < 28) return deer;
  }
  return null;
}

function pickSheepAt(clientX, clientY) {
  if (!world) return null;
  for (const s of world.map.sheep) {
    if (!s.alive) continue;
    const p = projectToScreen(s.x, world.map.getHeight(s.x, s.z) + 0.6, s.z);
    if (p.z <= 1 && Math.hypot(p.x - clientX, p.y - clientY) < 26) return s;
  }
  return null;
}

// Mouse Input on Canvas
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (appMode !== 'playing' || !world) return;
  audio.init();
  if (e.shiftKey && (e.button === 0 || e.button === 1) && !buildPlacementType && !commandMode) {
    isRotating = true;
    lastRotX = e.clientX;
    canvas.style.cursor = 'grabbing';
    return;
  }
  if (e.button === 1) {
    isPanning = true;
    lastPan = { x: e.clientX, y: e.clientY };
    return;
  }
  if (e.button === 0) {
    if (buildPlacementType) {
      const pt = raycastTerrain(e.clientX, e.clientY);
      if (pt) {
        if (buildPlacementType === 'wall') {
          if (!wallStart) {
            wallStart = { x: pt.x, z: pt.z };
            updateWallLinePreview(pt);
          } else {
            const builders = world.selection.filter((s) => s.alive && s.team === 0 && s.type === 'villager');
            world.placeWallLineCommand(0, wallStart.x, wallStart.z, pt.x, pt.z, builders);
            if (!e.shiftKey) clearBuildGhost();
            else { wallStart = null; clearWallLineGhosts(); if (buildGhost) buildGhost.root.visible = true; }
          }
          return;
        }
        const builders = world.selection.filter((s) => s.alive && s.team === 0 && s.type === 'villager');
        const placed = world.placeBuildingCommand(buildPlacementType, 0, pt.x, pt.z, builders);
        if (placed && !keys['ShiftLeft']) clearBuildGhost();
      }
      return;
    }
    if (commandMode) {
      const pt = raycastTerrain(e.clientX, e.clientY);
      const units = world.selection.filter((s) => s.alive && s.kind === 'unit' && s.team === 0);
      if (pt && units.length) {
        world.issueMoveGroup(units, pt.x, pt.z, commandMode === 'attack_move', commandMode === 'patrol');
        if (commandMode === 'attack_move') world.tutorialFlags.attacked = true;
      }
      commandMode = null;
      return;
    }
    isDragging = true;
    dragStart = { x: e.clientX, y: e.clientY };
    selBoxEl.style.left = `${e.clientX}px`;
    selBoxEl.style.top = `${e.clientY}px`;
    selBoxEl.style.width = '0px';
    selBoxEl.style.height = '0px';
    selBoxEl.classList.remove('hidden');
  } else if (e.button === 2) {
    if (buildPlacementType || commandMode) {
      clearBuildGhost();
      commandMode = null;
      return;
    }
    const selUnits = world.selection.filter((s) => s.alive && s.kind === 'unit' && s.team === 0);
    const selBld = world.selection.length === 1 && world.selection[0].kind === 'building' && world.selection[0].team === 0 ? world.selection[0] : null;
    if (selBld) {
      const pt = raycastTerrain(e.clientX, e.clientY);
      if (pt) { selBld.rallyX = pt.x; selBld.rallyZ = pt.z; world._spawnCommandMarker(pt.x, pt.z, 0xfacc15); audio.playUI('command'); }
      return;
    }
    const selSheep = world.selection.filter((s) => s.alive && s.kind === 'sheep' && s.owner === 0);
    if (selSheep.length && !selUnits.length) {
      const pt = raycastTerrain(e.clientX, e.clientY);
      if (pt) {
        selSheep.forEach((sh, idx) => {
          const ang = (idx / Math.max(1, selSheep.length)) * Math.PI * 2;
          const rad = selSheep.length > 1 ? 1.3 : 0;
          sh.targetX = pt.x + Math.cos(ang) * rad;
          sh.targetZ = pt.z + Math.sin(ang) * rad;
          sh.order = 'move';
        });
        world._spawnCommandMarker(pt.x, pt.z, 0x86efac);
        audio.playUI('command');
      }
      return;
    }
    if (!selUnits.length) return;

    const ent = pickEntityAt(e.clientX, e.clientY);
    if (ent && ent.team === 1) {
      for (const u of selUnits) world.commandAttack(u, ent);
      world._spawnCommandMarker(ent.x, ent.z, 0xef4444);
      audio.playUI('command');
      return;
    }
    if (ent && ent.team === 0 && ent.kind === 'building' && (!ent.complete || ent.hp < ent.maxHp)) {
      for (const u of selUnits) if (u.type === 'villager') world.commandBuild(u, ent);
      audio.playUI('command');
      return;
    }
    const deer = pickDeerAt(e.clientX, e.clientY);
    if (deer) {
      for (const u of selUnits) if (u.type === 'villager') world.commandHunt(u, deer);
      audio.playUI('command');
      return;
    }
    const sheep = pickSheepAt(e.clientX, e.clientY);
    if (sheep) {
      for (const u of selUnits) if (u.type === 'villager') world.commandHunt(u, sheep);
      audio.playUI('command');
      return;
    }
    const res = pickResourceAt(e.clientX, e.clientY);
    if (res) {
      for (const u of selUnits) if (u.type === 'villager') world.commandGather(u, res);
      world._spawnCommandMarker(res.x, res.z, 0xfacc15);
      audio.playUI('command');
      return;
    }
    const pt = raycastTerrain(e.clientX, e.clientY);
    if (pt) world.issueMoveGroup(selUnits, pt.x, pt.z, false, false);
  }
});

window.addEventListener('mousemove', (e) => {
  mousePos.x = e.clientX;
  mousePos.y = e.clientY;
  mouseActive = true;
  if (isRotating) {
    rtsRenderer.targetYaw -= (e.clientX - lastRotX) * 0.0065;
    lastRotX = e.clientX;
    return;
  }
  if (isPanning) {
    const dx = e.clientX - lastPan.x;
    const dy = e.clientY - lastPan.y;
    lastPan = { x: e.clientX, y: e.clientY };
    const spd = rtsRenderer.zoom * 0.0018;
    const sin = Math.sin(rtsRenderer.yaw);
    const cos = Math.cos(rtsRenderer.yaw);
    rtsRenderer.target.x -= (dx * cos + dy * sin) * spd;
    rtsRenderer.target.z -= (-dx * sin + dy * cos) * spd;
    world && (world.tutorialFlags.movedCam = true);
    return;
  }
  if (isDragging) {
    const x0 = Math.min(dragStart.x, e.clientX);
    const y0 = Math.min(dragStart.y, e.clientY);
    const w = Math.abs(e.clientX - dragStart.x);
    const h = Math.abs(e.clientY - dragStart.y);
    selBoxEl.style.left = `${x0}px`;
    selBoxEl.style.top = `${y0}px`;
    selBoxEl.style.width = `${w}px`;
    selBoxEl.style.height = `${h}px`;
  }
  if (buildGhost && world) {
    const pt = raycastTerrain(e.clientX, e.clientY);
    if (pt) {
      if (buildPlacementType === 'wall' && wallStart) {
        updateWallLinePreview(pt);
      } else {
        let gx = pt.x, gz = pt.z, gRot = 0, valid = world.canPlaceBuilding(buildPlacementType, 0, gx, gz);
        if (buildPlacementType === 'gate') {
          const onWall = world.buildings.find((w) => w.alive && w.team === 0 && w.type === 'wall' && Math.hypot(w.x - gx, w.z - gz) < 1.85);
          if (onWall) { gx = onWall.x; gz = onWall.z; gRot = onWall.rotY || 0; valid = true; }
          else {
            const nearWall = world.buildings.find((w) => w.alive && w.team === 0 && w.type === 'wall' && Math.hypot(w.x - gx, w.z - gz) < 3.8);
            if (nearWall) gRot = nearWall.rotY || 0;
          }
        }
        buildGhost.root.visible = true;
        buildGhost.root.position.set(gx, world.map.getHeight(gx, gz), gz);
        buildGhost.root.rotation.y = gRot;
        tintGhost(buildGhost, valid);
      }
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (isRotating) { isRotating = false; canvas.style.cursor = ''; return; }
  if (e.button === 1) { isPanning = false; return; }
  if (e.button === 0 && buildPlacementType === 'wall' && wallStart && world) {
    const pt = raycastTerrain(e.clientX, e.clientY);
    if (pt && Math.hypot(pt.x - wallStart.x, pt.z - wallStart.z) > 2.6) {
      const builders = world.selection.filter((s) => s.alive && s.team === 0 && s.type === 'villager');
      world.placeWallLineCommand(0, wallStart.x, wallStart.z, pt.x, pt.z, builders);
      if (!e.shiftKey) clearBuildGhost();
      else { wallStart = null; clearWallLineGhosts(); if (buildGhost) buildGhost.root.visible = true; }
      return;
    }
  }
  if (!isDragging || e.button !== 0 || !world) return;
  isDragging = false;
  selBoxEl.classList.add('hidden');

  const w = Math.abs(e.clientX - dragStart.x);
  const h = Math.abs(e.clientY - dragStart.y);
  if (w < 8 && h < 8) {
    const hit = pickEntityAt(e.clientX, e.clientY);
    const now = performance.now();
    if (hit && hit.kind === 'unit' && hit.team === 0 && now - lastClickTime < 340 && lastClickUnitType === hit.type) {
      // Double click selects all visible units of same type
      const same = world.units.filter((u) => u.alive && u.team === 0 && u.type === hit.type);
      setSelection(same);
    } else if (hit) {
      setSelection([hit]);
      lastClickUnitType = hit.type;
    } else {
      const sh = pickSheepAt(e.clientX, e.clientY);
      if (sh && sh.owner === 0) {
        setSelection([sh]);
        lastClickUnitType = 'sheep';
      } else {
        setSelection([]);
        lastClickUnitType = null;
      }
    }
    lastClickTime = now;
    audio.playUI('click');
  } else {
    const x0 = Math.min(dragStart.x, e.clientX);
    const y0 = Math.min(dragStart.y, e.clientY);
    const x1 = Math.max(dragStart.x, e.clientX);
    const y1 = Math.max(dragStart.y, e.clientY);
    const picked = [];
    for (const u of world.units) {
      if (!u.alive || u.team !== 0) continue;
      const p = projectToScreen(u.x, u.y + 1.0, u.z);
      if (p.z <= 1 && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) picked.push(u);
    }
    // Prefer military if mixed with villagers
    const mil = picked.filter((u) => u.type !== 'villager');
    if (mil.length > 0 || picked.length > 0) {
      setSelection(mil.length > 0 ? mil : picked);
    } else {
      const pickedSheep = [];
      for (const sh of world.map.sheep) {
        if (!sh.alive || sh.owner !== 0) continue;
        const p = projectToScreen(sh.x, world.map.getHeight(sh.x, sh.z) + 0.6, sh.z);
        if (p.z <= 1 && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) pickedSheep.push(sh);
      }
      setSelection(pickedSheep);
    }
    audio.playUI('click');
  }
});

canvas.addEventListener('wheel', (e) => {
  rtsRenderer.targetZoom = THREE.MathUtils.clamp(rtsRenderer.targetZoom + e.deltaY * 0.035, 18, 92);
}, { passive: true });

// ---- Mobile / Touch Controls (1-finger Pan/Tap/Long-press Box, 2-finger Pinch Zoom & Rotate) ----
function executeSmartTapOrder(clientX, clientY) {
  const selUnits = world.selection.filter((s) => s.alive && s.kind === 'unit' && s.team === 0);
  const selSheep = world.selection.filter((s) => s.alive && s.kind === 'sheep' && s.owner === 0);
  const selBld = world.selection.length === 1 && world.selection[0].kind === 'building' && world.selection[0].team === 0 ? world.selection[0] : null;

  const hit = pickEntityAt(clientX, clientY);
  if (hit && hit.team === 0) {
    if (hit.kind === 'building' && (!hit.complete || hit.hp < hit.maxHp) && selUnits.some((u) => u.type === 'villager')) {
      for (const u of selUnits) if (u.type === 'villager') world.commandBuild(u, hit);
      audio.playUI('command');
      return;
    }
    const now = performance.now();
    if (hit.kind === 'unit' && now - lastTapTime < 380 && lastTapUnitType === hit.type) {
      setSelection(world.units.filter((u) => u.alive && u.team === 0 && u.type === hit.type));
    } else {
      setSelection([hit]);
      lastTapUnitType = hit.type;
    }
    lastTapTime = now;
    audio.playUI('click');
    return;
  }

  if (selSheep.length && !selUnits.length) {
    const pt = raycastTerrain(clientX, clientY);
    if (pt) {
      selSheep.forEach((sh, idx) => {
        const ang = (idx / Math.max(1, selSheep.length)) * Math.PI * 2;
        const rad = selSheep.length > 1 ? 1.3 : 0;
        sh.targetX = pt.x + Math.cos(ang) * rad;
        sh.targetZ = pt.z + Math.sin(ang) * rad;
        sh.order = 'move';
      });
      world._spawnCommandMarker(pt.x, pt.z, 0x86efac);
      audio.playUI('command');
    }
    return;
  }

  if (selUnits.length) {
    if (hit && hit.team === 1) {
      for (const u of selUnits) world.commandAttack(u, hit);
      world._spawnCommandMarker(hit.x, hit.z, 0xef4444);
      audio.playUI('command');
      return;
    }
    const deer = pickDeerAt(clientX, clientY);
    if (deer && selUnits.some((u) => u.type === 'villager')) {
      for (const u of selUnits) if (u.type === 'villager') world.commandHunt(u, deer);
      audio.playUI('command');
      return;
    }
    const sheep = pickSheepAt(clientX, clientY);
    if (sheep) {
      if (sheep.owner === 0 && !selUnits.some((u) => u.type === 'villager')) {
        setSelection([sheep]);
        audio.playUI('click');
        return;
      }
      if (selUnits.some((u) => u.type === 'villager')) {
        for (const u of selUnits) if (u.type === 'villager') world.commandHunt(u, sheep);
        audio.playUI('command');
        return;
      }
    }
    const res = pickResourceAt(clientX, clientY);
    if (res && selUnits.some((u) => u.type === 'villager')) {
      for (const u of selUnits) if (u.type === 'villager') world.commandGather(u, res);
      world._spawnCommandMarker(res.x, res.z, 0xfacc15);
      audio.playUI('command');
      return;
    }
    const pt = raycastTerrain(clientX, clientY);
    if (pt) {
      world.issueMoveGroup(selUnits, pt.x, pt.z, false, false);
      return;
    }
  }

  const sh = pickSheepAt(clientX, clientY);
  if (sh && sh.owner === 0) {
    setSelection([sh]);
    audio.playUI('click');
    return;
  }

  if (selBld) {
    const pt = raycastTerrain(clientX, clientY);
    if (pt) { selBld.rallyX = pt.x; selBld.rallyZ = pt.z; world._spawnCommandMarker(pt.x, pt.z, 0xfacc15); audio.playUI('command'); }
    return;
  }
  setSelection([]);
}

let touchState = null;
let pinchState = null;
canvas.addEventListener('touchstart', (e) => {
  if (appMode !== 'playing' || !world) return;
  e.preventDefault();
  audio.init();
  if (e.touches.length === 2) {
    touchState = null;
    selBoxEl.classList.add('hidden');
    const a = e.touches[0], b = e.touches[1];
    pinchState = {
      dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
      ang: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX)
    };
    return;
  }
  if (e.touches.length === 1) {
    pinchState = null;
    const t = e.touches[0];
    touchState = {
      startX: t.clientX, startY: t.clientY,
      lastX: t.clientX, lastY: t.clientY,
      startTime: performance.now(),
      mode: mobileBoxMode ? 'box' : 'pending'
    };
    if (mobileBoxMode) {
      selBoxEl.style.left = `${t.clientX}px`;
      selBoxEl.style.top = `${t.clientY}px`;
      selBoxEl.style.width = '0px';
      selBoxEl.style.height = '0px';
      selBoxEl.classList.remove('hidden');
    }
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  if (appMode !== 'playing' || !world) return;
  e.preventDefault();
  if (e.touches.length === 2 && pinchState) {
    const a = e.touches[0], b = e.touches[1];
    const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
    rtsRenderer.targetZoom = THREE.MathUtils.clamp(rtsRenderer.targetZoom - (dist - pinchState.dist) * 0.14, 18, 92);
    let dAng = ang - pinchState.ang;
    if (dAng > Math.PI) dAng -= Math.PI * 2;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    rtsRenderer.targetYaw -= dAng * 1.15;
    pinchState.dist = dist;
    pinchState.ang = ang;
    return;
  }
  if (e.touches.length === 1 && touchState) {
    const t = e.touches[0];
    const totalMove = Math.hypot(t.clientX - touchState.startX, t.clientY - touchState.startY);
    if (touchState.mode === 'pending' && totalMove > 10) {
      if (performance.now() - touchState.startTime > 260) {
        touchState.mode = 'box';
        selBoxEl.classList.remove('hidden');
      } else {
        touchState.mode = 'pan';
      }
    }
    if (touchState.mode === 'pan') {
      const dx = t.clientX - touchState.lastX;
      const dy = t.clientY - touchState.lastY;
      const spd = rtsRenderer.zoom * 0.0022;
      const sin = Math.sin(rtsRenderer.yaw);
      const cos = Math.cos(rtsRenderer.yaw);
      rtsRenderer.target.x -= (dx * cos + dy * sin) * spd;
      rtsRenderer.target.z -= (-dx * sin + dy * cos) * spd;
      world.tutorialFlags.movedCam = true;
    } else if (touchState.mode === 'box') {
      const x0 = Math.min(touchState.startX, t.clientX);
      const y0 = Math.min(touchState.startY, t.clientY);
      const w = Math.abs(t.clientX - touchState.startX);
      const h = Math.abs(t.clientY - touchState.startY);
      selBoxEl.style.left = `${x0}px`;
      selBoxEl.style.top = `${y0}px`;
      selBoxEl.style.width = `${w}px`;
      selBoxEl.style.height = `${h}px`;
    }
    touchState.lastX = t.clientX;
    touchState.lastY = t.clientY;
  }
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  if (e.touches.length < 2) pinchState = null;
  if (!touchState || appMode !== 'playing' || !world) return;
  const st = touchState;
  touchState = null;
  selBoxEl.classList.add('hidden');
  const dist = Math.hypot(st.lastX - st.startX, st.lastY - st.startY);

  if (st.mode === 'box' && dist >= 12) {
    const x0 = Math.min(st.startX, st.lastX);
    const y0 = Math.min(st.startY, st.lastY);
    const x1 = Math.max(st.startX, st.lastX);
    const y1 = Math.max(st.startY, st.lastY);
    const picked = [];
    for (const u of world.units) {
      if (!u.alive || u.team !== 0) continue;
      const p = projectToScreen(u.x, u.y + 1.0, u.z);
      if (p.z <= 1 && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) picked.push(u);
    }
    const mil = picked.filter((u) => u.type !== 'villager');
    setSelection(mil.length > 0 ? mil : picked);
    audio.playUI('click');
    return;
  }

  if (dist < 12) {
    if (buildPlacementType) {
      const pt = raycastTerrain(st.lastX, st.lastY);
      if (pt) {
        if (buildPlacementType === 'wall') {
          if (!wallStart) {
            wallStart = { x: pt.x, z: pt.z };
            updateWallLinePreview(pt);
          } else {
            const builders = world.selection.filter((s) => s.alive && s.team === 0 && s.type === 'villager');
            world.placeWallLineCommand(0, wallStart.x, wallStart.z, pt.x, pt.z, builders);
            clearBuildGhost();
          }
          return;
        }
        const builders = world.selection.filter((s) => s.alive && s.team === 0 && s.type === 'villager');
        const placed = world.placeBuildingCommand(buildPlacementType, 0, pt.x, pt.z, builders);
        if (placed) clearBuildGhost();
      }
      return;
    }
    if (commandMode) {
      const pt = raycastTerrain(st.lastX, st.lastY);
      const units = world.selection.filter((s) => s.alive && s.kind === 'unit' && s.team === 0);
      if (pt && units.length) {
        world.issueMoveGroup(units, pt.x, pt.z, commandMode === 'attack_move', commandMode === 'patrol');
        if (commandMode === 'attack_move') world.tutorialFlags.attacked = true;
      }
      commandMode = null;
      return;
    }
    executeSmartTapOrder(st.lastX, st.lastY);
  }
});

canvas.addEventListener('touchcancel', () => {
  touchState = null;
  pinchState = null;
  selBoxEl.classList.add('hidden');
});

// Keyboard Hotkeys
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (appMode !== 'playing' || !world) return;
  if (e.code === 'Escape') { clearBuildGhost(); commandMode = null; }
  if (e.code === 'Space') { e.preventDefault(); world.paused = !world.paused; }
  if (e.code === 'Period') { ui.cb.findIdleVillager(); }
  if (e.code === 'KeyA' && !keys['ControlLeft']) {
    if (world.selection.some((s) => s.kind === 'unit' && s.team === 0)) commandMode = 'attack_move';
  }
  if (e.code === 'KeyP') {
    if (world.selection.some((s) => s.kind === 'unit' && s.team === 0)) commandMode = 'patrol';
  }
  if (e.code === 'KeyS') ui.cb.orderStop();
  if (e.code === 'KeyR') ui.cb.orderRetreat();
  if (e.code === 'KeyH') {
    const tc = world.buildings.find((b) => b.alive && b.team === 0 && b.type === 'town_center');
    if (tc) rtsRenderer.target.set(tc.x, 0, tc.z);
  }
  if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    const idx = parseInt(e.code.slice(5), 10);
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      controlGroups[idx] = [...world.selection];
      world._pushAlert(`Grupo [${idx}] salvo (${controlGroups[idx].length}).`, 'info');
    } else if (controlGroups[idx]?.length) {
      const alive = controlGroups[idx].filter((x) => x.alive);
      if (alive.length) {
        setSelection(alive);
        rtsRenderer.target.set(alive[0].x, 0, alive[0].z);
      }
    }
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('resize', () => rtsRenderer.resize());
window.visualViewport?.addEventListener('resize', () => rtsRenderer.resize());
// Prevent iOS Safari native pinch-zoom / page gesture interference
for (const evt of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(evt, (e) => { if (appMode === 'playing') e.preventDefault(); }, { passive: false });
}

// Expose rich automated test telemetry on window & DOM
window.__RTS_GAME__ = {
  getState: () => world ? world.getTelemetry(currentFps, rtsRenderer.renderer.info.render.calls) : null,
  startGame: (cfg = {}) => startGame({ ...ui.config, ...cfg }),
  setCamera: (x, z, zoom = 46, yaw = Math.PI * 0.25) => {
    rtsRenderer.target.set(x, 0, z);
    rtsRenderer.targetZoom = zoom;
    rtsRenderer.targetYaw = yaw;
  },
  giveTestResources: (w = 0, f = 0, g = 0, s = 0) => {
    if (!world) return;
    world.players[0].resources.wood += w;
    world.players[0].resources.food += f;
    world.players[0].resources.gold += g;
    world.players[0].resources.stone += s;
  }
};

// Async Boot: load all CC0 HDRI, 1K PBR textures, KayKit Medieval Buildings & Rigged Characters
const loadingScreenEl = document.getElementById('loading-screen');
const loadingFillEl = document.getElementById('loading-bar-fill');
const loadingLabelEl = document.getElementById('loading-label');

const clock = new THREE.Clock();
let hudAccum = 0;

async function boot() {
  loadedAssets = await loadRTSAssets((pct, label) => {
    if (loadingFillEl) loadingFillEl.style.width = `${pct}%`;
    if (loadingLabelEl) loadingLabelEl.textContent = `Carregando ${label}... ${pct}%`;
  });
  setModelAssets(loadedAssets);
  if (loadedAssets.hdr) rtsRenderer.setupEnvironment(loadedAssets.hdr);
  buildShowcaseScene();
  if (loadingScreenEl) {
    loadingScreenEl.classList.add('fade-out');
    setTimeout(() => loadingScreenEl.remove(), 480);
  }
  animate();
}

boot();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  fpsFrames++; fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0; fpsAccum = 0;
  }

  if (appMode === 'menu') {
    const a = clock.elapsedTime * 0.09;
    rtsRenderer.target.set(-8 + Math.cos(a) * 14, 0, 10 + Math.sin(a) * 10);
    rtsRenderer.targetZoom = 48;
    rtsRenderer.targetYaw = a * 0.5 + 0.5;
  } else if (appMode === 'trailer') {
    trailerTime += dt;
    const phase = (trailerTime % 24) / 24;
    if (phase < 0.33) {
      rtsRenderer.target.set(-34 + phase * 30, 0, 34 - phase * 30);
      rtsRenderer.targetZoom = 34;
      rtsRenderer.targetYaw = 0.6 + phase;
      ui.renderTrailerOverlay('ERGAM IMPÉRIOS', 'Economia viva, arquitetura medieval distinta e cinco Eras históricas.');
    } else if (phase < 0.66) {
      rtsRenderer.target.set(-4 + Math.sin(trailerTime * 0.4) * 8, 0, 4 + Math.cos(trailerTime * 0.4) * 6);
      rtsRenderer.targetZoom = 26;
      rtsRenderer.targetYaw = trailerTime * 0.25;
      ui.renderTrailerOverlay('GUERRA TÁTICA', 'Contra-unidades, formações, terreno elevado e máquinas de cerco.');
    } else {
      rtsRenderer.target.set(8, 0, -8);
      rtsRenderer.targetZoom = 56;
      rtsRenderer.targetYaw = 2.4 + phase * 0.8;
      ui.renderTrailerOverlay('CROWN OF ASHES', 'Reclame o trono de Aethelgard.');
    }
  } else if (appMode === 'playing' && world) {
    const panSpd = (rtsRenderer.zoom * 0.92 + 12) * dt;
    const sin = Math.sin(rtsRenderer.yaw);
    const cos = Math.cos(rtsRenderer.yaw);
    let moveZ = 0; let moveX = 0;
    if (keys['KeyW'] || keys['ArrowUp']) moveZ -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) moveZ += 1;
    if (keys['KeyA'] && !world.selection.some((s) => s.kind === 'unit')) moveX -= 1;
    if (keys['ArrowLeft']) moveX -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;
    // Edge-of-screen camera panning (classic RTS edge scroll)
    if (mouseActive && !isDragging && !isPanning && !isRotating && !window.matchMedia('(pointer: coarse)').matches) {
      const edge = 20;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (mousePos.x <= edge) moveX -= Math.max(0.35, 1 - mousePos.x / edge);
      else if (mousePos.x >= vw - edge) moveX += Math.max(0.35, 1 - (vw - mousePos.x) / edge);
      if (mousePos.y <= edge) moveZ -= Math.max(0.35, 1 - mousePos.y / edge);
      else if (mousePos.y >= vh - edge) moveZ += Math.max(0.35, 1 - (vh - mousePos.y) / edge);
    }
    if (keys['KeyQ']) rtsRenderer.targetYaw -= dt * 1.4;
    if (keys['KeyE']) rtsRenderer.targetYaw += dt * 1.4;
    if (moveX !== 0 || moveZ !== 0) {
      rtsRenderer.target.x += (moveX * cos + moveZ * sin) * panSpd;
      rtsRenderer.target.z += (-moveX * sin + moveZ * cos) * panSpd;
      world.tutorialFlags.movedCam = true;
    }
  }

  rtsRenderer.updateCamera(dt, appMode === 'playing');
  if (world) world.update(dt);

  if (appMode === 'playing' && world) {
    ui._updateWorldOverlays(world, floatingLayerEl, camera);
    hudAccum += dt;
    if (hudAccum >= 0.08) {
      hudAccum = 0;
      ui.updateHUD(world, currentFps, rtsRenderer.getCameraRectOnGround(), buildPlacementType, commandMode, floatingLayerEl, camera);
      const t = world.getTelemetry(currentFps, rtsRenderer.renderer.info.render.calls);
      appEl.dataset.telemetry = JSON.stringify(t);
    }
    if (world.gameOver && !endModalShown) {
      endModalShown = true;
      const isWin = world.gameOver.winner === 0;
      const st = world.players[0].stats;
      ui.showModal(`
        <h2>${isWin ? '👑 VITÓRIA!' : '⚔ DERROTA'}</h2>
        <p>${world.gameOver.reason}</p>
        <p style="font-size:12px;color:#c9bea9">Tempo: ${Math.floor(world.gameTime)}s • Abates: ${st.kills} • Baixas: ${st.losses} • Recursos Coletados: ${st.gathered} • Obras: ${st.buildingsBuilt}</p>
        <div class="modal-btns">
          <button class="menu-btn primary" id="end-replay">↻ Jogar Novamente</button>
          <button class="menu-btn" id="end-menu">⌂ Menu Principal</button>
        </div>
      `, {
        '#end-replay': () => startGame({ ...ui.config }),
        '#end-menu': () => returnToMenu()
      });
    }
  }

  rtsRenderer.render();
}

// animate() started inside boot() after assets load
