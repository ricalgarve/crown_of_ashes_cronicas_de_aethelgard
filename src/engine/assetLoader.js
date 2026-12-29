import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FACTIONS } from '../data/factions.js';

function recolorTextureToFaction(baseTex, hexColor) {
  const img = baseTex?.image;
  if (!img || !img.width || !img.height) return baseTex;
  const w = img.width;
  const h = img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const target = new THREE.Color(hexColor);
  const tr = target.r;
  const tg = target.g;
  const tb = target.b;

  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    // Detect KayKit Rogue teal/emerald tunic & hood hues without touching skin, ginger hair, leather, or neutral metal
    if (sat > 0.22 && g > r + 14 && (g + b) * 0.5 > r + 16) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const boost = 1.25;
      px[i] = Math.min(255, Math.round(tr * lum * 255 * boost));
      px[i + 1] = Math.min(255, Math.round(tg * lum * 255 * boost));
      px[i + 2] = Math.min(255, Math.round(tb * lum * 255 * boost));
    }
  }
  ctx.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(canvas);
  out.colorSpace = THREE.SRGBColorSpace;
  out.flipY = baseTex.flipY;
  out.wrapS = baseTex.wrapS;
  out.wrapT = baseTex.wrapT;
  out.anisotropy = 4;
  out.needsUpdate = true;
  return out;
}

function stripHorizontalRootMotion(clips) {
  for (const clip of clips || []) {
    if (/death|lie|sit/i.test(clip.name)) continue;
    for (const tr of clip.tracks || []) {
      if ((/hips|root|pelvis/i.test(tr.name)) && tr.name.endsWith('.position')) {
        const v = tr.values;
        if (v.length >= 3) {
          const x0 = v[0];
          const z0 = v[2];
          for (let i = 0; i < v.length; i += 3) {
            v[i] = x0;
            v[i + 2] = z0;
          }
        }
      }
    }
  }
}

export async function loadRTSAssets(onProgress = () => {}) {
  const gltfLoader = new GLTFLoader();
  const rgbeLoader = new RGBELoader();
  const texLoader = new THREE.TextureLoader();

  const tasks = [];
  const tex = {};
  const palettes = {};
  const kkBuildings = {};
  const kkNeutral = {};
  const kkNature = {};
  const kkProps = {};
  const chars = {};
  const ph = {};
  let hdr = null;

  tasks.push(['HDRI do céu', async () => {
    hdr = await rgbeLoader.loadAsync('/assets/hdri/sky_1k.hdr');
  }]);

  // 6 Poly Haven 1K PBR terrain & bark textures
  for (const name of ['grass', 'forest', 'dirt', 'cobble', 'rock', 'bark']) {
    tasks.push([`Textura ${name}`, async () => {
      const [d, n] = await Promise.all([
        texLoader.loadAsync(`/assets/tex/${name}_diff.jpg`),
        texLoader.loadAsync(`/assets/tex/${name}_nor.jpg`)
      ]);
      d.colorSpace = THREE.SRGBColorSpace;
      for (const t of [d, n]) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
      tex[`${name}Diff`] = d;
      tex[`${name}Nor`] = n;
    }]);
  }

  // 4 Faction palette atlases for KayKit Medieval buildings
  const facToCol = { valoria: 'blue', nordheim: 'red', solaria: 'green', ferroforte: 'yellow' };
  for (const [facId, col] of Object.entries(facToCol)) {
    tasks.push([`Paleta ${facId}`, async () => {
      const t = await texLoader.loadAsync(`/assets/models/kk/palette_${col}.png`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.anisotropy = 8;
      palettes[facId] = t;
      palettes[col] = t;
    }]);
  }

  // Poly Haven 1K Natural GLTFs
  for (const name of ['shrub_02', 'rock_07']) {
    tasks.push([`Modelo ${name}`, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/ph/${name}/${name}.gltf`);
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material && /leaf|shrub|foliage/i.test((o.material.name || '') + o.name)) {
            o.material.side = THREE.DoubleSide;
            o.material.alphaTest = 0.35;
          }
        }
      });
      ph[name] = g;
    }]);
  }

  // Rigged Characters + Horse + Stork
  for (const name of ['Knight', 'Barbarian', 'Rogue_Hooded', 'Rogue', 'Horse', 'Stork']) {
    tasks.push([`Unidade ${name}`, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/chars/${name}.glb`);
      stripHorizontalRootMotion(g.animations);
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material && o.material.isMeshStandardMaterial) {
            o.material.envMapIntensity = 0.88;
            if (name === 'Knight') {
              o.material.roughness = 0.48;
              o.material.metalness = 0.25;
            } else {
              o.material.roughness = 0.65;
            }
          }
        }
      });
      chars[name] = g;
    }]);
  }

  // KayKit Medieval Buildings
  const bNames = [
    'building_castle', 'building_tavern', 'building_home_A', 'building_home_B',
    'building_lumbermill', 'building_windmill', 'building_mine', 'building_barracks',
    'building_archeryrange', 'building_blacksmith', 'building_market',
    'building_tower_A', 'building_tower_B', 'building_tower_catapult',
    'building_church', 'building_well'
  ];
  for (const name of bNames) {
    tasks.push([name, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/kk/buildings/${name}.gltf`);
      g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      kkBuildings[name] = g.scene;
    }]);
  }

  // Neutral structures & props
  const nNames = [
    'building_grain', 'building_bridge_A', 'building_destroyed', 'building_scaffolding',
    'building_stage_A', 'building_stage_B', 'wall_straight', 'wall_straight_gate',
    'fence_wood_straight', 'projectile_catapult'
  ];
  for (const name of nNames) {
    tasks.push([name, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/kk/neutral/${name}.gltf`);
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material && o.material.isMeshStandardMaterial) {
            o.material.roughness = 0.68;
            o.material.envMapIntensity = 0.8;
          }
        }
      });
      kkNeutral[name] = g.scene;
    }]);
  }

  const natNames = [
    'mountain_A_grass', 'hills_A_trees', 'waterlily_A', 'waterplant_A',
    'tree_single_A_cut', 'rock_single_A', 'rock_single_B'
  ];
  for (const name of natNames) {
    tasks.push([name, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/kk/nature/${name}.gltf`);
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material && o.material.isMeshStandardMaterial) {
            o.material.roughness = 0.78;
            o.material.envMapIntensity = 0.75;
          }
        }
      });
      kkNature[name] = g.scene;
    }]);
  }

  const pNames = [
    'barrel', 'crate_A_big', 'wheelbarrow', 'sack', 'resource_lumber', 'resource_stone',
    'weaponrack', 'target', 'bucket_arrows', 'tent',
    'flag_blue', 'flag_red', 'flag_green', 'flag_yellow'
  ];
  for (const name of pNames) {
    tasks.push([name, async () => {
      const g = await gltfLoader.loadAsync(`/assets/models/kk/props/${name}.gltf`);
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material && o.material.isMeshStandardMaterial) {
            o.material.roughness = 0.68;
            o.material.envMapIntensity = 0.8;
          }
        }
      });
      kkProps[name] = g.scene;
    }]);
  }

  let done = 0;
  const total = tasks.length;
  await Promise.all(
    tasks.map(async ([label, fn]) => {
      try {
        await fn();
      } catch (err) {
        console.warn(`[assetLoader] Falha ao carregar ${label}:`, err);
      } finally {
        done++;
        onProgress(Math.round((done / total) * 100), label);
      }
    })
  );

  // Build faction-tinted shared MeshStandardMaterials for KayKit buildings (subtle roughness + PBR env)
  const factionBuildingMats = {};
  for (const facId of ['valoria', 'nordheim', 'solaria', 'ferroforte']) {
    factionBuildingMats[facId] = new THREE.MeshStandardMaterial({
      map: palettes[facId],
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.85
    });
  }

  // Recolor Rogue/Rogue_Hooded teal-green tunic & hood atlas per faction so villagers/archers clearly match team colors!
  const factionRogueMats = {};
  let baseRogueTex = null;
  chars.Rogue?.scene?.traverse((o) => {
    if (!baseRogueTex && o.isMesh && o.material?.map) baseRogueTex = o.material.map;
  });
  if (baseRogueTex) {
    for (const facId of ['valoria', 'nordheim', 'solaria', 'ferroforte']) {
      const f = FACTIONS[facId];
      if (!f) continue;
      const texRecolored = facId === 'solaria' ? baseRogueTex : recolorTextureToFaction(baseRogueTex, f.colorHex);
      factionRogueMats[facId] = new THREE.MeshStandardMaterial({
        map: texRecolored,
        roughness: 0.65,
        metalness: 0.04,
        envMapIntensity: 0.85
      });
    }
  }

  // Upgrade subtle PBR sheen on KayKit neutral/prop sets
  return {
    hdr,
    tex,
    palettes,
    factionBuildingMats,
    factionRogueMats,
    kkBuildings,
    kkNeutral,
    kkNature,
    kkProps,
    chars,
    ph,
    cloneSkinned: (scene) => SkeletonUtils.clone(scene)
  };
}
