import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'public', 'assets');
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; CrownOfAshesAssetFetch/1.0)' };

async function downloadFile(url, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

async function fetchPool(items, concurrency = 8, label = 'assets') {
  let done = 0;
  let bytes = 0;
  const errors = [];
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const i = idx++;
      const [url, dest] = items[i];
      try {
        bytes += await downloadFile(url, dest);
        done++;
      } catch (err) {
        errors.push(`${path.relative(ROOT, dest)}: ${err.message}`);
      }
    }
  });
  await Promise.all(workers);
  console.log(`[${label}] ${done}/${items.length} OK (${(bytes / 1048576).toFixed(2)} MB)`);
  if (errors.length) {
    console.warn(`[${label}] warnings (${errors.length}):`, errors.slice(0, 10));
  }
}

async function fetchPolyHavenTexture(id, shortName) {
  const data = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: HEADERS }).then((r) => r.json());
  const diffUrl = data.Diffuse?.['1k']?.jpg?.url;
  const norUrl = data.nor_gl?.['1k']?.jpg?.url;
  const items = [];
  if (diffUrl) items.push([diffUrl, path.join(OUT, 'tex', `${shortName}_diff.jpg`)]);
  if (norUrl) items.push([norUrl, path.join(OUT, 'tex', `${shortName}_nor.jpg`)]);
  return items;
}

async function fetchPolyHavenModel(id, destDirName) {
  const data = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: HEADERS }).then((r) => r.json());
  const entry = data.gltf?.['1k']?.gltf;
  if (!entry?.url) throw new Error(`Missing 1k gltf for ${id}`);
  const baseDir = path.join(OUT, 'models', 'ph', destDirName);
  const items = [[entry.url, path.join(baseDir, `${destDirName}.gltf`)]];
  for (const [relPath, info] of Object.entries(entry.include || {})) {
    items.push([info.url, path.join(baseDir, relPath)]);
  }
  return items;
}

async function main() {
  console.log('=== Crown of Ashes: Fetching CC0 PBR Textures, HDRI & 3D Medieval Assets ===');

  // 1. HDRI & Three.js Horse + Stork
  const coreItems = [
    ['https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_puresky_1k.hdr', path.join(OUT, 'hdri', 'sky_1k.hdr')],
    ['https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Horse.glb', path.join(OUT, 'models', 'chars', 'Horse.glb')],
    ['https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Stork.glb', path.join(OUT, 'models', 'chars', 'Stork.glb')]
  ];

  // 2. Rigged Medieval Characters (KayKit Adventures CC0, 76 skeletal animations each)
  const kayCharBase = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/main/addons/kaykit_character_pack_adventures/Characters/gltf/';
  for (const ch of ['Knight.glb', 'Barbarian.glb', 'Rogue_Hooded.glb', 'Rogue.glb']) {
    coreItems.push([kayCharBase + ch, path.join(OUT, 'models', 'chars', ch)]);
  }
  await fetchPool(coreItems, 6, 'HDRI & Characters');

  // 3. Poly Haven 1K PBR terrain & bark textures + shrub_02 & rock_07
  const texDefs = [
    ['aerial_grass_rock', 'grass'],
    ['forrest_ground_01', 'forest'],
    ['dirt_aerial_02', 'dirt'],
    ['cobblestone_floor_04', 'cobble'],
    ['rock_face_03', 'rock'],
    ['bark_brown_02', 'bark']
  ];
  const phItems = [];
  for (const [id, shortName] of texDefs) {
    phItems.push(...(await fetchPolyHavenTexture(id, shortName)));
  }
  phItems.push(...(await fetchPolyHavenModel('shrub_02', 'shrub_02')));
  phItems.push(...(await fetchPolyHavenModel('rock_07', 'rock_07')));
  await fetchPool(phItems, 8, 'Poly Haven PBR');

  // 4. KayKit Medieval Hexagon Pack (CC0) — Buildings in 4 faction colors + Neutral & Props
  const kkBase = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/main/addons/kaykit_medieval_hexagon_pack/Assets/gltf/';
  const factionColors = ['blue', 'red', 'green', 'yellow'];
  const buildingNames = [
    'building_castle',
    'building_tavern',
    'building_home_A',
    'building_home_B',
    'building_lumbermill',
    'building_windmill',
    'building_mine',
    'building_barracks',
    'building_archeryrange',
    'building_blacksmith',
    'building_market',
    'building_tower_A',
    'building_tower_B',
    'building_tower_catapult',
    'building_church',
    'building_well'
  ];

  // Download the 4 faction atlas PNGs + the blue geometry set (all 4 factions share identical geometry!)
  const kkItems = [];
  for (const col of factionColors) {
    kkItems.push([
      `${kkBase}buildings/${col}/hexagons_medieval.png`,
      path.join(OUT, 'models', 'kk', `palette_${col}.png`)
    ]);
  }
  // Download blue GLTFs + BINs + shared hexagons_medieval.png into buildings/
  kkItems.push([
    `${kkBase}buildings/blue/hexagons_medieval.png`,
    path.join(OUT, 'models', 'kk', 'buildings', 'hexagons_medieval.png')
  ]);
  for (const name of buildingNames) {
    const file = `${name}_blue`;
    kkItems.push([`${kkBase}buildings/blue/${file}.gltf`, path.join(OUT, 'models', 'kk', 'buildings', `${name}.gltf`)]);
    kkItems.push([`${kkBase}buildings/blue/${file}.bin`, path.join(OUT, 'models', 'kk', 'buildings', `${name}.bin`)]);
  }

  // Neutral structures
  const neutralNames = [
    'building_grain',
    'building_bridge_A',
    'building_destroyed',
    'building_scaffolding',
    'building_stage_A',
    'building_stage_B',
    'wall_straight',
    'wall_straight_gate',
    'fence_wood_straight',
    'projectile_catapult'
  ];
  kkItems.push([
    `${kkBase}buildings/neutral/hexagons_medieval.png`,
    path.join(OUT, 'models', 'kk', 'neutral', 'hexagons_medieval.png')
  ]);
  for (const name of neutralNames) {
    kkItems.push([`${kkBase}buildings/neutral/${name}.gltf`, path.join(OUT, 'models', 'kk', 'neutral', `${name}.gltf`)]);
    kkItems.push([`${kkBase}buildings/neutral/${name}.bin`, path.join(OUT, 'models', 'kk', 'neutral', `${name}.bin`)]);
  }

  // Props & nature decorations
  const natureNames = [
    'mountain_A_grass',
    'hills_A_trees',
    'waterlily_A',
    'waterplant_A',
    'tree_single_A_cut',
    'rock_single_A',
    'rock_single_B'
  ];
  kkItems.push([
    `${kkBase}decoration/nature/hexagons_medieval.png`,
    path.join(OUT, 'models', 'kk', 'nature', 'hexagons_medieval.png')
  ]);
  for (const name of natureNames) {
    kkItems.push([`${kkBase}decoration/nature/${name}.gltf`, path.join(OUT, 'models', 'kk', 'nature', `${name}.gltf`)]);
    kkItems.push([`${kkBase}decoration/nature/${name}.bin`, path.join(OUT, 'models', 'kk', 'nature', `${name}.bin`)]);
  }

  const propNames = [
    'barrel',
    'crate_A_big',
    'wheelbarrow',
    'sack',
    'resource_lumber',
    'resource_stone',
    'weaponrack',
    'target',
    'bucket_arrows',
    'tent',
    'flag_blue',
    'flag_red',
    'flag_green',
    'flag_yellow'
  ];
  kkItems.push([
    `${kkBase}decoration/props/hexagons_medieval.png`,
    path.join(OUT, 'models', 'kk', 'props', 'hexagons_medieval.png')
  ]);
  for (const name of propNames) {
    kkItems.push([`${kkBase}decoration/props/${name}.gltf`, path.join(OUT, 'models', 'kk', 'props', `${name}.gltf`)]);
    kkItems.push([`${kkBase}decoration/props/${name}.bin`, path.join(OUT, 'models', 'kk', 'props', `${name}.bin`)]);
  }

  await fetchPool(kkItems, 10, 'KayKit Medieval');

  // Fix .gltf bin URI mismatch where building_castle.gltf references building_castle_blue.bin
  for (const name of buildingNames) {
    const gltfPath = path.join(OUT, 'models', 'kk', 'buildings', `${name}.gltf`);
    if (fs.existsSync(gltfPath)) {
      const txt = fs.readFileSync(gltfPath, 'utf8').replaceAll(`${name}_blue.bin`, `${name}.bin`);
      fs.writeFileSync(gltfPath, txt, 'utf8');
    }
  }

  console.log('=== All CC0 RTS assets downloaded & patched! ===');
}

main().catch((err) => {
  console.error('Asset fetch failed:', err);
  process.exit(1);
});
