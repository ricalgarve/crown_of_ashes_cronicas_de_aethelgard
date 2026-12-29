import * as THREE from 'three';
import { getRTSTextureSet } from '../engine/textures.js';
import { FACTIONS } from '../data/factions.js';

let _assets = null;
export function setModelAssets(assets) {
  _assets = assets;
}

const _matCache = new Map();
function cachedMat(key, factory) {
  if (!_matCache.has(key)) _matCache.set(key, factory());
  return _matCache.get(key);
}

const FAC_TO_COL = {
  valoria: 'blue',
  nordheim: 'red',
  solaria: 'green',
  ferroforte: 'yellow'
};

function cloneKK(src, factionMat = null, scale = 1, x = 0, y = 0, z = 0, rotY = 0) {
  if (!src) return new THREE.Group();
  const obj = src.clone();
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (factionMat) o.material = factionMat;
    }
  });
  obj.scale.setScalar(scale);
  obj.position.set(x, y, z);
  obj.rotation.y = rotY;
  return obj;
}

function createArticulatedHorseMesh(tint = 0x8d5b34, factionId = 'valoria') {
  const g = new THREE.Group();
  const f = FACTIONS[factionId] || FACTIONS.valoria;
  const coatMat = cachedMat(`horse_coat_${tint}`, () => new THREE.MeshStandardMaterial({ color: tint, roughness: 0.68 }));
  const muzzleMat = cachedMat(`horse_muzzle_${tint}`, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(tint).lerp(new THREE.Color(0x1f1916), 0.35), roughness: 0.78 }));
  const maneMat = cachedMat('horse_mane', () => new THREE.MeshStandardMaterial({ color: 0x221914, roughness: 0.86 }));
  const hoofMat = cachedMat('horse_hoof', () => new THREE.MeshStandardMaterial({ color: 0x171311, roughness: 0.9 }));
  const saddleMat = cachedMat('horse_saddle', () => new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.8 }));
  const clothMat = cachedMat(`horse_cloth_${factionId}`, () => new THREE.MeshStandardMaterial({ color: f.colorHex, roughness: 0.6 }));

  // Sculpted torso (chest + barrel + hindquarters)
  const barrel = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.74, 8, 12), coatMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.95, 0.0);
  barrel.scale.set(0.92, 1.0, 1.05);
  barrel.castShadow = true;
  barrel.receiveShadow = true;
  g.add(barrel);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 8), coatMat);
  chest.position.set(0, 0.97, 0.34);
  chest.scale.set(0.88, 0.96, 1.04);
  chest.castShadow = true;
  g.add(chest);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.285, 10, 8), coatMat);
  rump.position.set(0, 0.96, -0.35);
  rump.scale.set(0.88, 0.95, 1.04);
  rump.castShadow = true;
  g.add(rump);

  // Heraldic saddle blanket & leather saddle
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.56), clothMat);
  blanket.position.set(0, 1.04, -0.02);
  blanket.castShadow = true;
  g.add(blanket);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.42), saddleMat);
  saddle.position.set(0, 1.16, -0.02);
  saddle.castShadow = true;
  g.add(saddle);

  // Articulated neck & head pivot
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 1.06, 0.44);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.20, 0.62, 8), coatMat);
  neck.position.set(0, 0.24, 0.14);
  neck.rotation.x = 0.46;
  neck.castShadow = true;
  neckGroup.add(neck);

  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.11), maneMat);
  mane.position.set(0, 0.28, 0.04);
  mane.rotation.x = 0.46;
  neckGroup.add(mane);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.18, 0.30), coatMat);
  head.position.set(0, 0.46, 0.34);
  head.rotation.x = 0.52;
  head.castShadow = true;
  neckGroup.add(head);

  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.20), muzzleMat);
  muzzle.position.set(0, 0.34, 0.48);
  muzzle.rotation.x = 0.52;
  neckGroup.add(muzzle);

  for (const sx of [-0.07, 0.07]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 5), coatMat);
    ear.position.set(sx, 0.60, 0.24);
    neckGroup.add(ear);
  }
  g.add(neckGroup);

  // Flowing articulated tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 1.00, -0.58);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 0.56, 6), maneMat);
  tail.position.set(0, -0.26, -0.08);
  tail.rotation.x = -0.22;
  tailGroup.add(tail);
  g.add(tailGroup);

  // 4 Two-segment articulated legs (shoulder/hip + knee/fetlock + hoof)
  const legs = [];
  for (const [lx, lz, isFront] of [[-0.15, 0.35, true], [0.15, 0.35, true], [-0.15, -0.37, false], [0.15, -0.37, false]]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.84, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.050, 0.42, 7), coatMat);
    upper.position.y = -0.21;
    upper.castShadow = true;
    hip.add(upper);

    const knee = new THREE.Group();
    knee.position.set(0, -0.40, 0);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.36, 7), coatMat);
    lower.position.y = -0.18;
    lower.castShadow = true;
    knee.add(lower);

    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.09, 7), hoofMat);
    hoof.position.y = -0.39;
    knee.add(hoof);

    hip.add(knee);
    g.add(hip);
    legs.push({ hip, knee, isFront });
  }

  return { group: g, legs, neckGroup, tailGroup };
}

function getSiegeMats(factionId) {
  return cachedMat(`siege_${factionId}`, () => {
    const f = FACTIONS[factionId] || FACTIONS.valoria;
    const barkDiff = _assets?.tex?.barkDiff || null;
    const barkNor = _assets?.tex?.barkNor || null;
    return {
      wood: new THREE.MeshStandardMaterial({ map: barkDiff, normalMap: barkNor, color: 0xa47d58, roughness: 0.86 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x3b424c, metalness: 0.82, roughness: 0.36 }),
      stone: new THREE.MeshStandardMaterial({ color: 0x8f949a, roughness: 0.88 }),
      banner: new THREE.MeshStandardMaterial({ color: f.colorHex, roughness: 0.55, side: THREE.DoubleSide }),
      trim: new THREE.MeshStandardMaterial({ color: f.secondaryHex, metalness: 0.65, roughness: 0.32 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.84 })
    };
  });
}

function addBox(parent, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function createBuildingMesh(typeId, factionId) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const flags = [];
  let sails = null;
  let portcullis = null;
  const flameNodes = [];

  const a = _assets;
  const col = FAC_TO_COL[factionId] || 'blue';
  const fMat = a?.factionBuildingMats?.[factionId] || null;
  const kkB = a?.kkBuildings || {};
  const kkN = a?.kkNeutral || {};
  const kkP = a?.kkProps || {};
  const flagSrc = kkP[`flag_${col}`] || kkP.flag_blue;

  const addProp = (src, s, x, y, z, ry = 0) => {
    if (!src) return null;
    const p = cloneKK(src, null, s, x, y, z, ry);
    body.add(p);
    return p;
  };
  const addFlag = (x, y, z, s = 2.1) => {
    if (!flagSrc) return;
    const fl = cloneKK(flagSrc, null, s, x, y, z, Math.random() * Math.PI);
    body.add(fl);
    flags.push(fl);
  };

  if (typeId === 'town_center') {
    body.add(cloneKK(kkB.building_castle, fMat, 2.35, -0.1, 0, -0.35));
    body.add(cloneKK(kkB.building_well, fMat, 2.0, -2.35, 0, 2.05));
    addProp(kkP.tent, 1.85, 2.45, 0, 1.85, -0.55);
    addProp(kkP.barrel, 2.1, 1.1, 0, 2.35);
    addProp(kkP.crate_A_big, 2.0, 1.8, 0, 2.6, 0.35);
    addProp(kkP.sack, 2.1, -0.85, 0, 2.45, 0.7);
    addProp(kkP.wheelbarrow, 2.0, -1.65, 0, 2.6, 1.1);
    addFlag(2.75, 0, -1.45, 2.4);
    addFlag(-2.85, 0, -1.35, 2.4);
  } else if (typeId === 'house') {
    const pick = Math.random() > 0.45 ? kkB.building_home_A : kkB.building_home_B;
    body.add(cloneKK(pick, fMat, 3.1, 0, 0, 0, Math.round(Math.random() * 3) * (Math.PI / 2)));
    addProp(kkP.barrel, 2.0, 1.25, 0, 0.85);
  } else if (typeId === 'lumber_camp') {
    body.add(cloneKK(kkB.building_lumbermill, fMat, 2.75, 0, 0, 0));
    addProp(kkP.resource_lumber, 2.3, 1.65, 0, 1.0, 0.35);
    addFlag(-1.4, 0, 1.2, 1.8);
  } else if (typeId === 'mill') {
    body.add(cloneKK(kkB.building_windmill, fMat, 2.8, 0, 0, 0));
    addProp(kkP.sack, 2.2, 1.2, 0, 1.15);
    addProp(kkP.wheelbarrow, 2.1, -1.35, 0, 0.9, 0.6);
  } else if (typeId === 'mining_camp') {
    body.add(cloneKK(kkB.building_mine, fMat, 2.7, 0, 0, 0));
    addProp(kkP.resource_stone, 2.2, 1.5, 0, 1.1);
    addProp(kkP.wheelbarrow, 2.1, -1.45, 0, 1.0, -0.5);
  } else if (typeId === 'farm') {
    body.add(cloneKK(kkN.building_grain, null, 2.05, 0, 0, 0));
    if (kkN.fence_wood_straight) {
      for (const [fx, fz, ry] of [[0, 1.8, 0], [0, -1.8, 0], [1.8, 0, Math.PI / 2], [-1.8, 0, Math.PI / 2]]) {
        body.add(cloneKK(kkN.fence_wood_straight, null, 1.6, fx, 0, fz, ry));
      }
    }
  } else if (typeId === 'barracks') {
    body.add(cloneKK(kkB.building_barracks, fMat, 2.85, 0, 0, 0));
    addProp(kkP.weaponrack, 2.2, 1.9, 0, 1.8, -0.3);
    addFlag(-2.0, 0, 1.8, 2.2);
    addFlag(2.0, 0, -1.8, 2.2);
  } else if (typeId === 'archery_range') {
    body.add(cloneKK(kkB.building_archeryrange, fMat, 2.85, 0, 0, 0));
    addProp(kkP.target, 2.2, -1.5, 0, 1.9, 0.2);
    addProp(kkP.target, 2.2, 0.0, 0, 2.05, 0.1);
    addProp(kkP.bucket_arrows, 2.2, 1.4, 0, 1.8);
    addFlag(1.9, 0, -1.6, 2.1);
  } else if (typeId === 'stables') {
    body.add(cloneKK(kkB.building_home_B, fMat, 2.55, -0.35, 0, -0.85, Math.PI * 0.5));
    if (kkN.fence_wood_straight) {
      for (const [fx, fz, ry] of [[0, 2.15, 0], [2.1, 0.75, Math.PI / 2], [-2.1, 0.75, Math.PI / 2]]) {
        body.add(cloneKK(kkN.fence_wood_straight, null, 1.7, fx, 0, fz, ry));
      }
    }
    const h1 = createArticulatedHorseMesh(0x8d5b34, factionId).group;
    h1.position.set(0.7, 0, 1.25);
    h1.rotation.y = 0.85;
    body.add(h1);
    const h2 = createArticulatedHorseMesh(0x6e4a32, factionId).group;
    h2.position.set(-0.95, 0, 1.05);
    h2.rotation.y = 2.1;
    body.add(h2);
    addProp(kkP.sack, 2.0, -1.6, 0, 1.75);
    addProp(kkP.barrel, 1.9, 1.6, 0, -1.35);
    addFlag(-2.1, 0, 1.85, 2.1);
  } else if (typeId === 'siege_workshop') {
    body.add(cloneKK(kkB.building_tower_catapult, fMat, 2.75, 0, 0, 0));
    addProp(kkN.projectile_catapult, 2.2, 1.8, 0, 1.6);
    addProp(kkP.crate_A_big, 2.2, -1.7, 0, 1.6, 0.3);
    addProp(kkP.resource_lumber, 2.2, 1.6, 0, -1.6, -0.4);
  } else if (typeId === 'market') {
    body.add(cloneKK(kkB.building_market, fMat, 2.85, 0, 0, 0));
    addProp(kkP.tent, 2.0, -2.0, 0, 1.6, 0.5);
    addProp(kkP.barrel, 2.1, 1.85, 0, 1.5);
    addProp(kkP.sack, 2.1, 1.35, 0, 1.9);
    addFlag(2.0, 0, 1.8, 2.1);
  } else if (typeId === 'blacksmith') {
    body.add(cloneKK(kkB.building_blacksmith, fMat, 2.9, 0, 0, 0));
    addProp(kkP.weaponrack, 2.1, 1.8, 0, 1.2);
    addProp(kkP.resource_stone, 1.8, -1.8, 0, 1.1);
  } else if (typeId === 'tower') {
    const tSrc = Math.random() > 0.5 ? kkB.building_tower_A : kkB.building_tower_B;
    body.add(cloneKK(tSrc, fMat, 2.5, 0, 0, 0));
    addFlag(1.2, 0, 1.2, 2.0);
  } else if (typeId === 'wall') {
    const w = cloneKK(kkN.wall_straight, null, 1, 0, 0, 0);
    w.scale.set(1.05, 2.45, 1.3);
    body.add(w);
  } else if (typeId === 'gate') {
    const gw = cloneKK(kkN.wall_straight_gate, null, 1, 0, 0, 0);
    gw.scale.set(1.1, 2.45, 1.35);
    body.add(gw);
    const gm = getSiegeMats(factionId);
    portcullis = addBox(body, 1.15, 1.95, 0.2, gm.iron, 0, 1.0, 0);
  } else if (typeId === 'castle') {
    body.add(cloneKK(kkB.building_castle, fMat, 3.05, 0, 0, 0));
    for (const [tx, tz] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) {
      body.add(cloneKK(kkB.building_tower_B, fMat, 1.85, tx, 0, tz));
    }
    addFlag(-2.9, 0, 2.9, 2.8);
    addFlag(2.9, 0, 2.9, 2.8);
    addFlag(-2.9, 0, -2.9, 2.8);
    addFlag(2.9, 0, -2.9, 2.8);
  } else if (typeId === 'wonder') {
    body.add(cloneKK(kkB.building_church, fMat, 3.45, 0, 0, 0));
    const goldPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.1, 0.45, 8),
      cachedMat('wonder_base', () => new THREE.MeshStandardMaterial({ color: 0xd9c79b, roughness: 0.55 }))
    );
    goldPlinth.position.y = 0.22;
    goldPlinth.receiveShadow = true;
    body.add(goldPlinth);
    addFlag(-3.1, 0, 2.8, 3.0);
    addFlag(3.1, 0, 2.8, 3.0);
  }

  root.add(body);

  // Soft radial AO contact shadow skirt under building
  const skirtR = typeId === 'castle' || typeId === 'wonder' ? 9.2 : (typeId === 'house' || typeId === 'wall' || typeId === 'gate' || typeId === 'tower' ? 4.4 : 7.0);
  const skirt = new THREE.Mesh(
    new THREE.PlaneGeometry(skirtR, skirtR),
    cachedMat('bld_ao_tex', () => new THREE.MeshBasicMaterial({ map: getRTSTextureSet().aoTex, transparent: true, depthWrite: false, opacity: 0.85 }))
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = 0.04;
  root.add(skirt);

  // Real KayKit scaffolding while building is under construction
  const scaffold = new THREE.Group();
  const scScale = typeId === 'castle' || typeId === 'wonder' ? 3.2 : (typeId === 'house' || typeId === 'wall' || typeId === 'gate' || typeId === 'tower' ? 1.55 : 2.3);
  if (kkN.building_scaffolding) {
    scaffold.add(cloneKK(kkN.building_scaffolding, null, scScale, 0, 0, 0));
  }
  scaffold.visible = false;
  root.add(scaffold);

  // Damage flame sprites (< 48% HP)
  const glowTex = getRTSTextureSet().glowTex;
  for (let i = 0; i < 2; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: i === 0 ? 0xff7a1a : 0xffdd55,
      transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    sp.position.set((i - 0.5) * 1.4, 2.8 + i * 0.6, 0.5);
    sp.scale.set(2.0, 2.3, 1);
    sp.visible = false;
    root.add(sp);
    flameNodes.push(sp);
  }

  const sRad = typeId === 'castle' || typeId === 'wonder' ? 3.6 : (typeId === 'house' || typeId === 'wall' || typeId === 'gate' || typeId === 'tower' ? 1.45 : 2.5);
  const selRing = new THREE.Mesh(
    new THREE.PlaneGeometry(sRad * 2.5, sRad * 2.5),
    new THREE.MeshBasicMaterial({ map: getRTSTextureSet().selectionTex, color: 0x86efac, transparent: true, depthWrite: false, opacity: 0.92 })
  );
  selRing.rotation.x = -Math.PI / 2;
  selRing.position.y = 0.09;
  selRing.visible = false;
  root.add(selRing);

  return { root, body, scaffold, flags, sails, portcullis, flameNodes, selRing };
}

function configureCharacterEquipment(model, unitId, factionId, charKey = null) {
  const f = FACTIONS[factionId] || FACTIONS.valoria;
  // Hide all optional weapon/shield props first, then toggle exact loadout per unit class!
  const weaponNames = [
    '1H_Sword', '1H_Sword_Offhand', '2H_Sword', '1H_Axe', '1H_Axe_Offhand', '2H_Axe',
    'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', 'Barbarian_Round_Shield',
    '1H_Crossbow', '2H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable', 'Mug'
  ];
  const capeNames = ['Knight_Cape', 'Barbarian_Cape', 'Rogue_Cape'];
  const rogueBodyMat = (charKey === 'Rogue' || charKey === 'Rogue_Hooded') && _assets?.factionRogueMats?.[factionId]
    ? _assets.factionRogueMats[factionId]
    : null;

  model.traverse((obj) => {
    if (!obj.name) return;
    if (weaponNames.includes(obj.name)) obj.visible = false;
    if (obj.isMesh) {
      // Swap Rogue/Rogue_Hooded green tunic & hood atlas to true faction color (keeps skin/hair/boots/metal!)
      if (rogueBodyMat && !capeNames.includes(obj.name) && !/Shield/i.test(obj.name)) {
        obj.material = rogueBodyMat;
      }
      // Tint capes & shields cleanly to faction heraldic color!
      if (capeNames.includes(obj.name) || /Shield/i.test(obj.name)) {
        obj.material = cachedMat(`cape_shield_${factionId}`, () => new THREE.MeshStandardMaterial({
          color: new THREE.Color(f.colorHex).lerp(new THREE.Color(0xffffff), 0.12),
          roughness: 0.56,
          metalness: 0.08
        }));
      }
    }
  });

  const show = (names) => {
    model.traverse((o) => { if (names.includes(o.name)) o.visible = true; });
  };

  if (unitId === 'villager') show(['1H_Axe']);
  else if (unitId === 'militia') show(['1H_Axe', 'Barbarian_Round_Shield']);
  else if (unitId === 'spearman') show(['1H_Sword', 'Round_Shield']);
  else if (unitId === 'man_at_arms') show(['1H_Sword', 'Rectangle_Shield']);
  else if (unitId === 'nordheim_berserker') show(['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield']);
  else if (unitId === 'archer' || unitId === 'solaria_guard') show(['2H_Crossbow']);
  else if (unitId === 'crossbowman' || unitId === 'ferroforte_arbalester') show(['2H_Crossbow']);
  else if (unitId === 'light_cav') show(['1H_Sword', 'Round_Shield']);
  else if (unitId === 'heavy_cav' || unitId === 'valoria_paladin') show(['2H_Sword', 'Badge_Shield']);
}

function attachTeamPlume(parent, factionId, yPos = 2.45) {
  const f = FACTIONS[factionId] || FACTIONS.valoria;
  const gem = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.28, 6),
    cachedMat(`plume_${factionId}`, () => new THREE.MeshStandardMaterial({ color: f.colorHex, emissive: f.colorHex, emissiveIntensity: 0.25, roughness: 0.4 }))
  );
  gem.position.set(0, yPos, 0);
  gem.rotation.x = Math.PI;
  parent.add(gem);
  return gem;
}

let _villagerSeq = 0;

export function createUnitMesh(unitId, factionId, variant = null) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const isFemale = unitId === 'villager' ? (variant ? variant === 'female' : (_villagerSeq++ % 2 === 1)) : false;

  const isCavalry = ['light_cav', 'heavy_cav', 'valoria_paladin'].includes(unitId);
  const isSiege = ['ram', 'catapult', 'trebuchet'].includes(unitId);
  const a = _assets;

  let mixer = null;
  let horseRig = null;
  let actions = {};
  let activeClip = '';
  let siegeArm = null;
  let wheelList = [];
  let carrySack = null;
  let toolAxe = null;
  let toolPickaxe = null;
  let ringSize = 1.45;

  if (isSiege) {
    const sm = getSiegeMats(factionId);
    if (unitId === 'ram') {
      ringSize = 3.0;
      addBox(rig, 1.55, 1.0, 2.75, sm.wood, 0, 0.96, 0);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.85, 4), sm.leather);
      roof.position.set(0, 1.85, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(0.85, 1, 1.45); roof.castShadow = true;
      rig.add(roof);
      siegeArm = addCyl(rig, 0.2, 0.22, 3.0, 8, sm.wood, 0, 0.88, 0.35);
      siegeArm.rotation.x = Math.PI / 2;
      addBox(rig, 0.48, 0.48, 0.52, sm.iron, 0, 0.88, 1.85);
      addBox(rig, 0.08, 0.55, 0.85, sm.banner, 0.82, 1.25, 0);
      for (const [sx, sz] of [[-0.86, 0.85], [0.86, 0.85], [-0.86, -0.85], [0.86, -0.85]]) {
        const w = addCyl(rig, 0.4, 0.4, 0.2, 12, sm.iron, sx, 0.4, sz);
        w.rotation.z = Math.PI / 2; wheelList.push(w);
      }
    } else if (unitId === 'catapult') {
      ringSize = 2.8;
      addBox(rig, 1.65, 0.34, 2.5, sm.wood, 0, 0.56, 0);
      addBox(rig, 0.26, 1.25, 0.26, sm.wood, -0.58, 1.18, 0.2);
      addBox(rig, 0.26, 1.25, 0.26, sm.wood, 0.58, 1.18, 0.2);
      addBox(rig, 1.42, 0.28, 0.28, sm.iron, 0, 1.72, 0.2);
      siegeArm = new THREE.Group();
      siegeArm.position.set(0, 0.92, 0.1);
      addBox(siegeArm, 0.2, 0.2, 2.4, sm.wood, 0, 0.25, -0.9);
      addBox(siegeArm, 0.62, 0.3, 0.62, sm.iron, 0, 0.38, -1.95);
      const bld = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), sm.stone);
      bld.position.set(0, 0.66, -1.95); bld.castShadow = true; siegeArm.add(bld);
      rig.add(siegeArm);
      for (const [sx, sz] of [[-0.92, 0.85], [0.92, 0.85], [-0.92, -0.85], [0.92, -0.85]]) {
        const w = addCyl(rig, 0.42, 0.42, 0.2, 12, sm.iron, sx, 0.42, sz);
        w.rotation.z = Math.PI / 2; wheelList.push(w);
      }
    } else {
      ringSize = 3.4;
      addBox(rig, 2.4, 0.34, 3.5, sm.wood, 0, 0.26, 0);
      const fL = addBox(rig, 0.26, 3.6, 0.26, sm.wood, -0.85, 1.95, 0); fL.rotation.x = 0.2;
      const fR = addBox(rig, 0.26, 3.6, 0.26, sm.wood, 0.85, 1.95, 0); fR.rotation.x = 0.2;
      addBox(rig, 1.95, 0.24, 0.24, sm.iron, 0, 3.5, 0.15);
      siegeArm = new THREE.Group();
      siegeArm.position.set(0, 3.5, 0.18);
      addBox(siegeArm, 0.24, 0.24, 4.7, sm.wood, 0, 0, -0.95);
      addBox(siegeArm, 0.92, 0.92, 0.92, sm.stone, 0, -0.95, 1.15);
      rig.add(siegeArm);
      addBox(rig, 0.08, 0.72, 0.62, sm.banner, 0.95, 2.25, 0);
    }
  } else if (isCavalry) {
    ringSize = 2.25;
    const tint = unitId === 'valoria_paladin' ? 0xeae6dc : unitId === 'light_cav' ? 0x8d5b34 : 0x453932;
    horseRig = createArticulatedHorseMesh(tint, factionId);
    rig.add(horseRig.group);
    // Mount real rigged KayKit Knight on saddle!
    const riderKey = unitId === 'light_cav' ? 'Rogue' : 'Knight';
    const riderGltf = a?.chars?.[riderKey];
    if (riderGltf) {
      const rider = a.cloneSkinned(riderGltf.scene);
      rider.scale.setScalar(0.82);
      rider.position.set(0, 1.05, -0.05);
      configureCharacterEquipment(rider, unitId, factionId, riderKey);
      rig.add(rider);
      mixer = new THREE.AnimationMixer(rider);
      const findC = (n) => riderGltf.animations.find((c) => c.name === n);
      actions.idle = findC('Sit_Chair_Idle') ? mixer.clipAction(findC('Sit_Chair_Idle')) : null;
      actions.walk = actions.idle;
      actions.attack = findC('1H_Melee_Attack_Slice_Diagonal') ? mixer.clipAction(findC('1H_Melee_Attack_Slice_Diagonal')) : actions.idle;
      if (actions.idle) { actions.idle.play(); activeClip = 'idle'; }
    }
    attachTeamPlume(rig, factionId, 2.95);
  } else {
    // Foot unit: Real Rigged KayKit Character with 76 Skeletal Animations!
    const charKey =
      unitId === 'villager' ? 'Rogue'
      : unitId === 'militia' || unitId === 'nordheim_berserker' ? 'Barbarian'
      : unitId === 'archer' || unitId === 'solaria_guard' ? 'Rogue_Hooded'
      : unitId === 'crossbowman' || unitId === 'ferroforte_arbalester' ? 'Rogue'
      : 'Knight';
    const gltf = a?.chars?.[charKey];
    if (gltf) {
      const model = a.cloneSkinned(gltf.scene);
      const sc = unitId === 'nordheim_berserker' ? 0.96 : unitId === 'villager' ? 0.84 : 0.88;
      model.scale.setScalar(sc);
      configureCharacterEquipment(model, unitId, factionId, charKey);
      rig.add(model);

      // Carrying resource sack on villager back + dynamic axe/pickaxe + male/female silhouette
      if (unitId === 'villager') {
        const headBone = model.getObjectByName('head');
        const hipsBone = model.getObjectByName('hips');
        const f = FACTIONS[factionId] || FACTIONS.valoria;

        if (isFemale) {
          // Female villager: braided bun + long hair on head bone + peasant skirt & apron on hips bone
          if (headBone) {
            const hairMat = cachedMat('vil_hair_f', () => new THREE.MeshStandardMaterial({ color: 0xb05832, roughness: 0.78 }));
            const bandMat = cachedMat(`vil_band_${factionId}`, () => new THREE.MeshStandardMaterial({ color: f.colorHex, roughness: 0.58 }));
            const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), hairMat);
            bun.position.set(0, 0.28, -0.26);
            bun.castShadow = true;
            headBone.add(bun);
            const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.04, 0.34, 6), hairMat);
            braid.position.set(0, 0.08, -0.28);
            braid.rotation.x = 0.22;
            headBone.add(braid);
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 12), bandMat);
            band.position.set(0, 0.28, -0.24);
            headBone.add(band);
          }
          if (hipsBone) {
            const skirtMat = cachedMat(`vil_skirt_${factionId}`, () => new THREE.MeshStandardMaterial({ color: f.colorHex, roughness: 0.68 }));
            const apronMat = cachedMat('vil_apron', () => new THREE.MeshStandardMaterial({ color: 0xeae2d0, roughness: 0.85 }));
            const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.46, 10), skirtMat);
            skirt.position.set(0, -0.06, 0);
            skirt.castShadow = true;
            hipsBone.add(skirt);
            const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.08), apronMat);
            apron.position.set(0, -0.08, 0.34);
            hipsBone.add(apron);
          }
        } else {
          // Male villager: rustic straw peasant hat & short beard on head bone
          if (headBone) {
            const hatMat = cachedMat('vil_straw_hat', () => new THREE.MeshStandardMaterial({ color: 0xc29b57, roughness: 0.88 }));
            const beardMat = cachedMat('vil_beard_m', () => new THREE.MeshStandardMaterial({ color: 0x8a4829, roughness: 0.82 }));
            const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.045, 12), hatMat);
            brim.position.set(0, 0.62, 0);
            brim.castShadow = true;
            headBone.add(brim);
            const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 10), hatMat);
            crown.position.set(0, 0.71, 0);
            crown.castShadow = true;
            headBone.add(crown);
            const beard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.12), beardMat);
            beard.position.set(0, 0.09, 0.23);
            headBone.add(beard);
          }
        }

        if (a?.kkProps?.sack) {
          carrySack = cloneKK(a.kkProps.sack, null, 1.5, 0, 0.85, -0.34);
          carrySack.visible = false;
          rig.add(carrySack);
        }
        let handSlot = null;
        model.traverse((o) => { if (!handSlot && /^handslot[_.]?r$/i.test(o.name)) handSlot = o; });
        if (handSlot) {
          const sm = getSiegeMats(factionId);
          const steelMat = cachedMat('villager_steel', () => new THREE.MeshStandardMaterial({ color: 0xd8e1ec, metalness: 0.75, roughness: 0.28 }));

          // Real KayKit 1H_Axe from Barbarian.glb (already perfectly oriented for handslot.r!)
          let barbAxe = null;
          a?.chars?.Barbarian?.scene?.traverse((o) => { if (!barbAxe && o.name === '1H_Axe') barbAxe = o; });
          if (barbAxe) {
            toolAxe = barbAxe.clone();
            toolAxe.scale.setScalar(1.15);
            toolAxe.rotation.set(0, Math.PI, 0);
          } else {
            toolAxe = new THREE.Group();
            toolAxe.rotation.y = Math.PI;
            addBox(toolAxe, 0.11, 1.05, 0.11, sm.wood, 0, 0.35, 0);
            addBox(toolAxe, 0.38, 0.30, 0.08, steelMat, -0.22, 0.72, 0);
          }
          toolAxe.visible = false;
          handSlot.add(toolAxe);

          // Matching mining pickaxe aligned to the same handslot.r axis (blade along X, shaft along Y)
          toolPickaxe = new THREE.Group();
          toolPickaxe.rotation.y = Math.PI;
          addBox(toolPickaxe, 0.11, 1.08, 0.11, sm.wood, 0, 0.36, 0);
          const pickL = addBox(toolPickaxe, 0.44, 0.11, 0.10, steelMat, -0.22, 0.76, 0);
          pickL.rotation.z = 0.22;
          const pickR = addBox(toolPickaxe, 0.38, 0.10, 0.10, steelMat, 0.20, 0.76, 0);
          pickR.rotation.z = -0.22;
          toolPickaxe.visible = false;
          handSlot.add(toolPickaxe);
        }
      }

      mixer = new THREE.AnimationMixer(model);
      const findC = (names) => {
        for (const n of names) {
          const hit = gltf.animations.find((c) => c.name === n);
          if (hit) return hit;
        }
        return gltf.animations[0] || null;
      };
      const cIdle = findC(['Idle', 'Unarmed_Idle']);
      const cWalk = findC(['Walking_A', 'Running_A', 'Walking_B']);
      const cAtk = unitId === 'archer' || unitId === 'solaria_guard' || unitId === 'crossbowman' || unitId === 'ferroforte_arbalester'
        ? findC(['2H_Ranged_Shoot', '1H_Ranged_Shoot'])
        : unitId === 'nordheim_berserker'
        ? findC(['Dualwield_Melee_Attack_Chop', '2H_Melee_Attack_Chop'])
        : unitId === 'spearman'
        ? findC(['1H_Melee_Attack_Stab', '1H_Melee_Attack_Slice_Horizontal'])
        : findC(['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop']);
      const cGather = findC(['1H_Melee_Attack_Chop', 'Interact', 'PickUp']);

      if (cIdle) actions.idle = mixer.clipAction(cIdle);
      if (cWalk) actions.walk = mixer.clipAction(cWalk);
      if (cAtk) actions.attack = mixer.clipAction(cAtk);
      if (cGather) actions.gather = mixer.clipAction(cGather);
      if (actions.idle) { actions.idle.play(); activeClip = 'idle'; }
    }
    attachTeamPlume(rig, factionId, 2.35);
  }

  // Soft radial contact shadow under unit
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(ringSize * 1.15, ringSize * 1.15),
    cachedMat('unit_ao_tex', () => new THREE.MeshBasicMaterial({ map: getRTSTextureSet().aoTex, transparent: true, depthWrite: false, opacity: 0.85 }))
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.04;
  root.add(shadowDisc);

  const selRing = new THREE.Mesh(
    new THREE.PlaneGeometry(ringSize, ringSize),
    new THREE.MeshBasicMaterial({ map: getRTSTextureSet().selectionTex, color: 0x86efac, transparent: true, depthWrite: false, opacity: 0.95 })
  );
  selRing.rotation.x = -Math.PI / 2;
  selRing.position.y = 0.08;
  selRing.visible = false;
  root.add(selRing);

  return {
    root, rig, mixer, horseRig, actions, activeClip,
    siegeArm, horseLegs: wheelList, carrySack, toolAxe, toolPickaxe, selRing, isCavalry, isSiege, isFemale,
    setAnim(name, speed = 1.0) {
      if (!mixer || !actions[name] || this.activeClip === name) return;
      const prev = actions[this.activeClip];
      const next = actions[name];
      this.activeClip = name;
      next.reset().setEffectiveTimeScale(speed).fadeIn(0.14).play();
      if (prev) prev.fadeOut(0.14);
    }
  };
}

export function createDeerMesh() {
  const g = new THREE.Group();
  const coatMat = cachedMat('deer_coat', () => new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.88 }));
  const bellyMat = cachedMat('deer_belly', () => new THREE.MeshStandardMaterial({ color: 0xe6d5be, roughness: 0.9 }));
  const antlerMat = cachedMat('deer_antler', () => new THREE.MeshStandardMaterial({ color: 0xc2ab8d, roughness: 0.78 }));
  const hoofMat = cachedMat('deer_hoof', () => new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9 }));

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.56, 6, 10), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.78, 0);
  body.castShadow = true;
  g.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), bellyMat);
  chest.position.set(0, 0.72, 0.24);
  chest.scale.set(0.95, 0.85, 1.0);
  g.add(chest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.145, 0.52, 8), coatMat);
  neck.position.set(0, 1.05, 0.36);
  neck.rotation.x = 0.38;
  neck.castShadow = true;
  g.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.32), coatMat);
  head.position.set(0, 1.28, 0.54);
  head.rotation.x = 0.18;
  head.castShadow = true;
  g.add(head);

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), bellyMat);
  tail.position.set(0, 0.84, -0.46);
  tail.scale.set(0.85, 1.3, 0.7);
  g.add(tail);

  for (const sx of [-0.09, 0.09]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 5), coatMat);
    ear.position.set(sx, 1.39, 0.44);
    ear.rotation.z = sx < 0 ? 0.55 : -0.55;
    ear.rotation.x = -0.25;
    g.add(ear);

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.34, 5), antlerMat);
    ant.position.set(sx * 1.15, 1.49, 0.48);
    ant.rotation.z = sx < 0 ? 0.38 : -0.38;
    ant.rotation.x = -0.18;
    g.add(ant);

    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.16, 4), antlerMat);
    tine.position.set(sx * 1.9, 1.54, 0.53);
    tine.rotation.z = sx < 0 ? 0.85 : -0.85;
    tine.rotation.x = 0.45;
    g.add(tine);
  }

  const legs = [];
  for (const [lx, lz] of [[-0.13, 0.28], [0.13, 0.28], [-0.13, -0.28], [0.13, -0.28]]) {
    const legG = new THREE.Group();
    legG.position.set(lx, 0.66, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.62, 6), coatMat);
    upper.position.y = -0.31;
    upper.castShadow = true;
    legG.add(upper);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.06, 6), hoofMat);
    hoof.position.y = -0.63;
    legG.add(hoof);
    g.add(legG);
    legs.push(legG);
  }

  return { root: g, legs };
}

export function createSheepMesh() {
  const g = new THREE.Group();
  const woolMat = cachedMat('sheep_wool', () => new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.94 }));
  const faceMat = cachedMat('sheep_face', () => new THREE.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.86 }));
  const hornMat = cachedMat('sheep_horn', () => new THREE.MeshStandardMaterial({ color: 0xc9b38f, roughness: 0.78 }));
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 });

  // Fluffy layered wool body
  for (const [wx, wy, wz, wr] of [
    [0, 0.50, 0, 0.28],
    [0.09, 0.52, 0.12, 0.22],
    [-0.09, 0.52, 0.10, 0.22],
    [0.08, 0.51, -0.14, 0.23],
    [-0.08, 0.51, -0.14, 0.23],
    [0, 0.60, 0.02, 0.23]
  ]) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(wr, 8, 6), woolMat);
    tuft.position.set(wx, wy, wz);
    tuft.castShadow = true;
    tuft.receiveShadow = true;
    g.add(tuft);
  }

  // Head & wool crown
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), faceMat);
  head.position.set(0, 0.58, 0.34);
  head.scale.set(0.9, 0.92, 1.18);
  head.castShadow = true;
  g.add(head);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), woolMat);
  crown.position.set(0, 0.67, 0.30);
  g.add(crown);

  // Ears & subtle curved ram horns
  for (const sx of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.06), faceMat);
    ear.position.set(sx * 1.1, 0.59, 0.31);
    ear.rotation.z = sx < 0 ? 0.35 : -0.35;
    g.add(ear);

    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 5, 8, Math.PI * 1.25), hornMat);
    horn.position.set(sx * 0.95, 0.64, 0.33);
    horn.rotation.y = sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    g.add(horn);
  }

  // Faction collar around neck
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 6, 12), collarMat);
  collar.position.set(0, 0.54, 0.22);
  collar.rotation.x = Math.PI * 0.38;
  g.add(collar);

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), woolMat);
  tail.position.set(0, 0.48, -0.34);
  g.add(tail);

  const legs = [];
  for (const [lx, lz] of [[-0.10, 0.16], [0.10, 0.16], [-0.10, -0.16], [0.10, -0.16]]) {
    const legG = new THREE.Group();
    legG.position.set(lx, 0.34, lz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.32, 6), faceMat);
    leg.position.y = -0.16;
    leg.castShadow = true;
    legG.add(leg);
    g.add(legG);
    legs.push(legG);
  }

  const selRing = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: getRTSTextureSet().selectionTex, color: 0x86efac, transparent: true, depthWrite: false, opacity: 0.9 })
  );
  selRing.rotation.x = -Math.PI / 2;
  selRing.position.y = 0.06;
  selRing.visible = false;
  g.add(selRing);

  return { root: g, legs, collarMat, selRing };
}

export function createLandmarkMesh() {
  const g = new THREE.Group();
  if (_assets?.kkBuildings?.building_church) {
    const shrine = cloneKK(_assets.kkBuildings.building_church, null, 2.1, 0, 0, 0);
    g.add(shrine);
  }
  const mGold = cachedMat('lm_gold', () => new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2, emissive: 0xd97706, emissiveIntensity: 0.45 }));
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), mGold);
  crown.position.y = 5.4;
  g.add(crown);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.2, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  g.add(ring);
  return { root: g, crown, ring, ringMat };
}

export function createRealisticBridgeMesh(length = 22.4, width = 5.4) {
  const g = new THREE.Group();
  const stoneTex = _assets?.tex?.rockDiff || null;
  const stoneNor = _assets?.tex?.rockNor || null;
  const cobbleTex = _assets?.tex?.cobbleDiff || null;
  const cobbleNor = _assets?.tex?.cobbleNor || null;
  const barkTex = _assets?.tex?.barkDiff || null;
  const barkNor = _assets?.tex?.barkNor || null;

  const stoneMat = cachedMat('bridge_stone', () => new THREE.MeshStandardMaterial({
    map: stoneTex, normalMap: stoneNor, color: 0xa7a59e, roughness: 0.88
  }));
  const deckMat = cachedMat('bridge_deck', () => new THREE.MeshStandardMaterial({
    map: cobbleTex, normalMap: cobbleNor, color: 0xbcb3a4, roughness: 0.82
  }));
  const timberMat = cachedMat('bridge_timber', () => new THREE.MeshStandardMaterial({
    map: barkTex, normalMap: barkNor, color: 0x7a593d, roughness: 0.86
  }));
  const ironMat = cachedMat('bridge_iron', () => new THREE.MeshStandardMaterial({
    color: 0x333840, metalness: 0.8, roughness: 0.35
  }));

  const deckY = (zNorm) => 0.14 + Math.cos(zNorm * Math.PI * 0.5) * 0.96;

  // Segmented arched roadway deck (12 segments along Z from -length/2 to +length/2)
  const segs = 12;
  const segLen = length / segs;
  for (let i = 0; i < segs; i++) {
    const z0 = -length * 0.5 + i * segLen;
    const z1 = z0 + segLen;
    const zm = (z0 + z1) * 0.5;
    const y0 = deckY(z0 / (length * 0.5));
    const y1 = deckY(z1 / (length * 0.5));
    const ym = (y0 + y1) * 0.5;
    const pitch = -Math.atan2(y1 - y0, segLen);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.38, segLen + 0.12), deckMat);
    slab.position.set(0, ym - 0.18, zm);
    slab.rotation.x = pitch;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Side stone parapets / curbs along both edges of the bridge
    for (const sx of [-width * 0.5 + 0.24, width * 0.5 - 0.24]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, segLen + 0.08), stoneMat);
      curb.position.set(sx, ym + 0.22, zm);
      curb.rotation.x = pitch;
      curb.castShadow = true;
      curb.receiveShadow = true;
      g.add(curb);
    }
  }

  // Heavy stone piers submerged deep into the riverbed + abutments on both banks
  for (const pz of [-length * 0.44, -length * 0.16, length * 0.16, length * 0.44]) {
    const yTop = deckY(pz / (length * 0.5));
    const hPier = yTop + 2.3;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, hPier, 1.55), stoneMat);
    pier.position.set(0, yTop - hPier * 0.5 - 0.05, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);

    // Cutwater nose on upstream/downstream sides
    for (const sx of [-width * 0.5 - 0.35, width * 0.5 + 0.35]) {
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, hPier, 5), stoneMat);
      nose.position.set(sx, yTop - hPier * 0.5 - 0.05, pz);
      nose.castShadow = true;
      g.add(nose);
    }
  }

  // Timber & stone entrance bollards with iron lanterns at all 4 bridge corners
  for (const bz of [-length * 0.46, length * 0.46]) {
    const yBase = deckY(bz / (length * 0.5));
    for (const sx of [-width * 0.5 + 0.25, width * 0.5 - 0.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.25, 0.52), stoneMat);
      post.position.set(sx, yBase + 0.58, bz);
      post.castShadow = true;
      g.add(post);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.38, 6), timberMat);
      cap.position.set(sx, yBase + 1.35, bz);
      g.add(cap);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), ironMat);
      lamp.position.set(sx, yBase + 1.62, bz);
      g.add(lamp);
    }
  }

  return g;
}
