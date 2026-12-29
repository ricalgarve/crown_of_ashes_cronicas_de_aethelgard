import * as THREE from 'three';
import { createRTSWaterMaterial, createRTSTerrainPBRMaterial, createWindFoliageMaterial } from '../engine/shaders.js';
import { getRTSTextureSet, getFoliageTextures } from '../engine/textures.js';
import { createDeerMesh, createSheepMesh, createLandmarkMesh, createRealisticBridgeMesh } from '../render/proceduralModels.js';

export const MAP_SIZE = 180;
export const GRID_N = 90;
export const SPLAT_N = 180;
export const CELL_SIZE = MAP_SIZE / GRID_N; // 2.0m per cell
export const HALF_MAP = MAP_SIZE / 2;

function createSeededRng(seed) {
  let s = (seed >>> 0) || 123456;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(x, z, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, z, seed) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i++) {
    v += smoothNoise(x * f, z * f, seed + i * 31) * a;
    f *= 2.02;
    a *= 0.5;
  }
  return v;
}

function ridgedFbm(x, z, seed) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < 4; i++) {
    const n = smoothNoise(x * freq, z * freq, seed + i * 47);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = Math.max(0.18, Math.min(1.0, signal * 1.8));
    sum += signal * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

class MinHeap {
  constructor() { this.items = []; }
  get length() { return this.items.length; }
  push(node) {
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      const t = a[p]; a[p] = a[i]; a[i] = t;
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      const n = a.length;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && a[l].f < a[s].f) s = l;
        if (r < n && a[r].f < a[s].f) s = r;
        if (s === i) break;
        const t = a[i]; a[i] = a[s]; a[s] = t;
        i = s;
      }
    }
    return top;
  }
}

export class RTSMap {
  constructor(scene, mapType = 'twin_rivers', seed = 104729, assets = null) {
    this.scene = scene;
    this.mapType = mapType;
    this.seed = seed;
    this.assets = assets;
    this.rng = createSeededRng(seed);
    this.root = new THREE.Group();
    scene.add(this.root);

    this.heights = new Float32Array((GRID_N + 1) * (GRID_N + 1));
    this.blocked = new Uint8Array(GRID_N * GRID_N);
    this.gateOwner = new Int8Array(GRID_N * GRID_N);

    // Dynamic ground splat mask (RGBA: R=cobblestone courtyard, G=dirt road, B=forest floor)
    this.splatData = new Uint8Array(SPLAT_N * SPLAT_N * 4);
    this.splatTexture = new THREE.DataTexture(this.splatData, SPLAT_N, SPLAT_N, THREE.RGBAFormat);
    this.splatTexture.minFilter = THREE.LinearFilter;
    this.splatTexture.magFilter = THREE.LinearFilter;
    this.splatTexture.needsUpdate = true;

    // Fog of War texture
    this.fogData = new Uint8Array(GRID_N * GRID_N);
    this.fogTexture = new THREE.DataTexture(this.fogData, GRID_N, GRID_N, THREE.RedFormat);
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.magFilter = THREE.LinearFilter;
    this.fogTexture.needsUpdate = true;

    this.resources = [];
    this.deer = [];
    this.sheep = [];
    this.birds = [];
    this.landmarks = [];
    this.bridges = [];
    this.windMaterials = [];
    this.terrainMaterial = null;
    this.waterMaterial = null;
    this.terrainMesh = null;

    this.playerStart = { x: -46, z: 46 };
    this.aiStart = { x: 46, z: -46 };

    this._buildTerrainAndWater();
    this._populateWorld();
  }

  worldToCell(x, z) {
    return {
      cx: Math.max(0, Math.min(GRID_N - 1, Math.floor((x + HALF_MAP) / CELL_SIZE))),
      cz: Math.max(0, Math.min(GRID_N - 1, Math.floor((z + HALF_MAP) / CELL_SIZE)))
    };
  }

  cellToWorld(cx, cz) {
    return {
      x: (cx + 0.5) * CELL_SIZE - HALF_MAP,
      z: (cz + 0.5) * CELL_SIZE - HALF_MAP
    };
  }

  paintGroundSplat(wx, wz, radius, cobbleAdd = 0, dirtAdd = 0, forestAdd = 0) {
    const px = ((wx + HALF_MAP) / MAP_SIZE) * SPLAT_N;
    const pz = ((wz + HALF_MAP) / MAP_SIZE) * SPLAT_N;
    const rPx = (radius / MAP_SIZE) * SPLAT_N;
    const x0 = Math.max(0, Math.floor(px - rPx));
    const x1 = Math.min(SPLAT_N - 1, Math.ceil(px + rPx));
    const z0 = Math.max(0, Math.floor(pz - rPx));
    const z1 = Math.min(SPLAT_N - 1, Math.ceil(pz + rPx));
    const d = this.splatData;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const dist = Math.hypot(x - px, z - pz);
        if (dist > rPx) continue;
        const k = Math.pow(1 - dist / rPx, 1.35);
        const i = (z * SPLAT_N + x) * 4;
        if (cobbleAdd > 0) d[i] = Math.min(255, Math.max(d[i], Math.round(d[i] + (255 - d[i]) * k * cobbleAdd)));
        if (dirtAdd > 0) d[i + 1] = Math.min(255, Math.max(d[i + 1], Math.round(d[i + 1] + (255 - d[i + 1]) * k * dirtAdd)));
        if (forestAdd > 0) d[i + 2] = Math.min(255, Math.max(d[i + 2], Math.round(d[i + 2] + (255 - d[i + 2]) * k * forestAdd)));
        d[i + 3] = 255;
      }
    }
    this.splatTexture.needsUpdate = true;
  }

  paintRoadLine(ax, az, bx, bz, width = 3.2, dirtStrength = 0.72) {
    const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.8));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.paintGroundSplat(ax + (bx - ax) * t, az + (bz - az) * t, width, 0, dirtStrength, 0);
    }
  }

  _getTerrainHeight(x, z) {
    const gx = Math.max(0, Math.min(GRID_N - 0.001, (x + HALF_MAP) / CELL_SIZE));
    const gz = Math.max(0, Math.min(GRID_N - 0.001, (z + HALF_MAP) / CELL_SIZE));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const stride = GRID_N + 1;
    const h00 = this.heights[iz * stride + ix];
    const h10 = this.heights[iz * stride + ix + 1];
    const h01 = this.heights[(iz + 1) * stride + ix];
    const h11 = this.heights[(iz + 1) * stride + ix + 1];
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  getHeight(x, z) {
    const h = this._getTerrainHeight(x, z);
    if (this.bridges?.length) {
      for (let i = 0; i < this.bridges.length; i++) {
        const br = this.bridges[i];
        const dx = x - br.cx;
        const dz = z - br.cz;
        const along = dx * br.dirX + dz * br.dirZ;
        const across = Math.abs(-dx * br.dirZ + dz * br.dirX);
        if (Math.abs(along) <= br.halfLen && across <= br.halfW) {
          const zNorm = along / br.halfLen;
          const deckH = 0.14 + Math.cos(zNorm * Math.PI * 0.5) * 0.96;
          return Math.max(h, deckH);
        }
      }
    }
    return h;
  }

  isVisible(x, z) {
    const { cx, cz } = this.worldToCell(x, z);
    return this.fogData[cz * GRID_N + cx] >= 210;
  }

  isExplored(x, z) {
    const { cx, cz } = this.worldToCell(x, z);
    return this.fogData[cz * GRID_N + cx] >= 90;
  }

  revealAll() {
    this.fogData.fill(255);
    this.fogTexture.needsUpdate = true;
  }

  updateFog(visionSources, revealFull = false) {
    if (revealFull) {
      this.fogData.fill(255);
      this.fogTexture.needsUpdate = true;
      return;
    }
    const fd = this.fogData;
    for (let i = 0; i < fd.length; i++) {
      if (fd[i] > 120) fd[i] = 120;
    }
    for (let s = 0; s < visionSources.length; s++) {
      const src = visionSources[s];
      const { cx, cz } = this.worldToCell(src.x, src.z);
      const rCells = Math.ceil(src.vision / CELL_SIZE);
      const rSq = rCells * rCells;
      const x0 = Math.max(0, cx - rCells);
      const x1 = Math.min(GRID_N - 1, cx + rCells);
      const z0 = Math.max(0, cz - rCells);
      const z1 = Math.min(GRID_N - 1, cz + rCells);
      for (let z = z0; z <= z1; z++) {
        const dz = z - cz;
        const row = z * GRID_N;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          if (dx * dx + dz * dz <= rSq) fd[row + x] = 255;
        }
      }
    }
    this.fogTexture.needsUpdate = true;
  }

  isCellWalkable(cx, cz, team = 0) {
    if (cx < 0 || cz < 0 || cx >= GRID_N || cz >= GRID_N) return false;
    const idx = cz * GRID_N + cx;
    const b = this.blocked[idx];
    if (b === 0) return true;
    if (b === 3 && this.gateOwner[idx] === team + 1) return true;
    return false;
  }

  setCellBlock(cx, cz, code, ownerTeam = -1) {
    if (cx < 0 || cz < 0 || cx >= GRID_N || cz >= GRID_N) return;
    const idx = cz * GRID_N + cx;
    this.blocked[idx] = code;
    this.gateOwner[idx] = ownerTeam >= 0 ? ownerTeam + 1 : 0;
  }

  findPath(startX, startZ, goalX, goalZ, team = 0, maxNodes = 4000) {
    const s = this.worldToCell(startX, startZ);
    let g = this.worldToCell(goalX, goalZ);

    if (!this.isCellWalkable(g.cx, g.cz, team)) {
      let found = null;
      let bestD = Infinity;
      for (let r = 1; r <= 4 && !found; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = g.cx + dx;
            const nz = g.cz + dz;
            if (this.isCellWalkable(nx, nz, team)) {
              const d = dx * dx + dz * dz;
              if (d < bestD) { bestD = d; found = { cx: nx, cz: nz }; }
            }
          }
        }
      }
      if (!found) return [{ x: goalX, z: goalZ }];
      g = found;
    }

    if (s.cx === g.cx && s.cz === g.cz) return [{ x: goalX, z: goalZ }];

    const total = GRID_N * GRID_N;
    const closed = new Uint8Array(total);
    const cameFrom = new Int32Array(total).fill(-1);
    const gScore = new Float32Array(total).fill(1e9);
    const startIdx = s.cz * GRID_N + s.cx;
    const goalIdx = g.cz * GRID_N + g.cx;
    gScore[startIdx] = 0;

    const heap = new MinHeap();
    heap.push({ idx: startIdx, cx: s.cx, cz: s.cz, f: Math.hypot(g.cx - s.cx, g.cz - s.cz) });
    let bestIdx = startIdx;
    let bestH = Math.hypot(g.cx - s.cx, g.cz - s.cz);
    let expanded = 0;
    const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[-1,1,1.414],[1,-1,1.414],[-1,-1,1.414]];

    while (heap.length > 0 && expanded < maxNodes) {
      const cur = heap.pop();
      if (closed[cur.idx]) continue;
      closed[cur.idx] = 1;
      expanded++;
      if (cur.idx === goalIdx) { bestIdx = goalIdx; break; }
      for (let i = 0; i < 8; i++) {
        const nx = cur.cx + dirs[i][0];
        const nz = cur.cz + dirs[i][1];
        if (!this.isCellWalkable(nx, nz, team)) continue;
        if (dirs[i][0] !== 0 && dirs[i][1] !== 0) {
          if (!this.isCellWalkable(cur.cx + dirs[i][0], cur.cz, team) || !this.isCellWalkable(cur.cx, cur.cz + dirs[i][1], team)) continue;
        }
        const nIdx = nz * GRID_N + nx;
        if (closed[nIdx]) continue;
        const ng = gScore[cur.idx] + dirs[i][2];
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng;
          cameFrom[nIdx] = cur.idx;
          const h = Math.hypot(g.cx - nx, g.cz - nz);
          if (h < bestH) { bestH = h; bestIdx = nIdx; }
          heap.push({ idx: nIdx, cx: nx, cz: nz, f: ng + h * 1.05 });
        }
      }
    }

    const rev = [];
    let c = bestIdx;
    while (c !== -1 && c !== startIdx) {
      rev.push(this.cellToWorld(c % GRID_N, Math.floor(c / GRID_N)));
      c = cameFrom[c];
    }
    rev.reverse();
    const out = [];
    for (let i = 0; i < rev.length; i++) if (i === rev.length - 1 || i % 2 === 0) out.push(rev[i]);
    if (bestIdx === goalIdx && out.length > 0) out[out.length - 1] = { x: goalX, z: goalZ };
    return out;
  }

  _buildTerrainAndWater() {
    const stride = GRID_N + 1;
    const waterLevel = -0.32;

    // Precompute exact bridge crossings centered on the curved twin_rivers channel
    if (this.mapType === 'twin_rivers') {
      for (const p of [-26, 0, 26]) {
        const curve = Math.sin((p + p) * 0.032 + this.seed * 0.01) * 6.5;
        const cx = p + curve * 0.707;
        const cz = p - curve * 0.707;
        this.bridges.push({ cx, cz, dirX: 0.707, dirZ: -0.707, halfLen: 12.8, halfW: 2.7 });
      }
    }

    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const x = ix * CELL_SIZE - HALF_MAP;
        const z = iz * CELL_SIZE - HALF_MAP;
        let h = (fbm(x * 0.025, z * 0.025, this.seed) - 0.45) * 3.1;

        if (this.mapType === 'twin_rivers') {
          const riverCurve = Math.sin((x + z) * 0.032 + this.seed * 0.01) * 6.5;
          const distRiver = Math.abs((x - z) * 0.707 - riverCurve);
          if (distRiver < 9.6) {
            const k = 1 - distRiver / 9.6;
            h = THREE.MathUtils.lerp(h, -1.65, k * k);
          }
        } else if (this.mapType === 'crown_highlands') {
          const distC = Math.hypot(x, z);
          if (distC < 18) h = THREE.MathUtils.lerp(h, 0.35, 0.8);
          const ridgeA = Math.max(0, 1 - Math.abs(x - 16) / 8.5) * (z > 16 && z < 68 ? 1 : 0);
          const ridgeB = Math.max(0, 1 - Math.abs(x + 16) / 8.5) * (z < -16 && z > -68 ? 1 : 0);
          const ridgeC = Math.max(0, 1 - Math.hypot(x - 52, z + 4) / 18);
          const ridgeD = Math.max(0, 1 - Math.hypot(x + 52, z - 4) / 18);
          const rMask = Math.max(ridgeA, ridgeB, ridgeC * 0.72, ridgeD * 0.72);
          if (rMask > 0.01) {
            const rf = ridgedFbm(x * 0.048, z * 0.048, this.seed + 19);
            h += rMask * (2.6 + rf * 7.2);
          }
        } else {
          const lake1 = Math.hypot(x + 18, z + 38);
          const lake2 = Math.hypot(x - 22, z - 36);
          if (lake1 < 11) h = THREE.MathUtils.lerp(h, -1.45, 1 - lake1 / 11);
          if (lake2 < 11) h = THREE.MathUtils.lerp(h, -1.45, 1 - lake2 / 11);
          h += 0.48;
        }

        // Dry lush meadow plateaus guaranteed AFTER river/ridge carving
        const dp = Math.hypot(x - this.playerStart.x, z - this.playerStart.z);
        const da = Math.hypot(x - this.aiStart.x, z - this.aiStart.z);
        if (dp < 22) { const b = Math.max(0, Math.min(1, (22 - dp) / 8)); h = THREE.MathUtils.lerp(h, 0.55, b * b); }
        if (da < 22) { const b = Math.max(0, Math.min(1, (22 - da) / 8)); h = THREE.MathUtils.lerp(h, 0.55, b * b); }

        const edge = Math.max(Math.abs(x), Math.abs(z));
        if (edge > HALF_MAP - 11) {
          const tEdge = (edge - (HALF_MAP - 11)) / 11;
          const rf = ridgedFbm(x * 0.036, z * 0.036, this.seed + 91);
          h += tEdge * tEdge * (2.4 + rf * 6.8);
        }

        this.heights[iz * stride + ix] = h;
      }
    }

    // High-resolution 180x180 visual terrain mesh with real Poly Haven PBR splatting!
    const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 160, 160);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this._getTerrainHeight(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    this.terrainMaterial = createRTSTerrainPBRMaterial({
      texSet: this.assets.tex,
      splatTexture: this.splatTexture,
      fogTexture: this.fogTexture,
      mapSize: MAP_SIZE
    });
    this.terrainMesh = new THREE.Mesh(geo, this.terrainMaterial);
    this.terrainMesh.receiveShadow = true;
    this.root.add(this.terrainMesh);

    // Paint initial medieval village cobblestone courtyards & dirt roads connecting bases to bridges!
    this.paintGroundSplat(this.playerStart.x, this.playerStart.z, 10.5, 0.78, 0.45, 0);
    this.paintGroundSplat(this.aiStart.x, this.aiStart.z, 10.5, 0.78, 0.45, 0);
    if (this.bridges.length) {
      const cMid = this.bridges[1] || this.bridges[0];
      const cWest = this.bridges[0];
      const cEast = this.bridges[2] || this.bridges[0];
      this.paintRoadLine(this.playerStart.x, this.playerStart.z, cMid.cx - cMid.dirX * 10, cMid.cz - cMid.dirZ * 10, 3.6, 0.65);
      this.paintRoadLine(this.aiStart.x, this.aiStart.z, cMid.cx + cMid.dirX * 10, cMid.cz + cMid.dirZ * 10, 3.6, 0.65);
      this.paintRoadLine(this.playerStart.x, this.playerStart.z, cWest.cx - cWest.dirX * 10, cWest.cz - cWest.dirZ * 10, 2.8, 0.55);
      this.paintRoadLine(this.aiStart.x, this.aiStart.z, cEast.cx + cEast.dirX * 10, cEast.cz + cEast.dirZ * 10, 2.8, 0.55);
    }

    // Mark water and steep cliffs blocked in A* grid (bridges stay walkable across the river!)
    for (let cz = 0; cz < GRID_N; cz++) {
      for (let cx = 0; cx < GRID_N; cx++) {
        const w = this.cellToWorld(cx, cz);
        let onBridge = false;
        for (const br of this.bridges) {
          const dx = w.x - br.cx;
          const dz = w.z - br.cz;
          const along = Math.abs(dx * br.dirX + dz * br.dirZ);
          const across = Math.abs(-dx * br.dirZ + dz * br.dirX);
          if (along <= br.halfLen + 0.8 && across <= br.halfW + 0.4) { onBridge = true; break; }
        }
        if (onBridge) continue;
        const h = this.getHeight(w.x, w.z);
        if (h < waterLevel - 0.1 || h > 4.2) this.blocked[cz * GRID_N + cx] = 1;
      }
    }

    // Dark border skirt so corners never expose sky triangles past fog
    const edgeSkirt = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_SIZE * 2.4, MAP_SIZE * 2.4),
      new THREE.MeshBasicMaterial({ color: 0x161a22 })
    );
    edgeSkirt.rotation.x = -Math.PI / 2;
    edgeSkirt.position.y = -2.2;
    this.root.add(edgeSkirt);

    // Realistic water sheet with depth ramp & animated shoreline foam
    this.waterMaterial = createRTSWaterMaterial({
      fogTexture: this.fogTexture,
      mapSize: MAP_SIZE,
      waterLevel
    });
    const waterGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, GRID_N, GRID_N);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    const depths = new Float32Array(wPos.count);
    for (let i = 0; i < wPos.count; i++) {
      depths[i] = waterLevel - this._getTerrainHeight(wPos.getX(i), wPos.getZ(i));
    }
    waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depths, 1));
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    waterMesh.position.y = waterLevel;
    this.root.add(waterMesh);
  }

  _buildBotanicalTreeMesh(isPine, rng, pineMat, oakMat, barkMat) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(isPine ? 0.16 : 0.22, isPine ? 0.30 : 0.36, isPine ? 4.4 : 2.8, 7),
      barkMat
    );
    trunk.position.y = isPine ? 2.1 : 1.3;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const cardGeo = new THREE.PlaneGeometry(1, 1);
    if (isPine) {
      // Stacked crossed & angled alpha-cutout pine bough sprays (volumetric conifer silhouette!)
      const layers = [
        { y: 1.85, s: 3.45, sh: true }, { y: 2.5, s: 3.0, sh: false }, { y: 3.15, s: 2.55, sh: true },
        { y: 3.8, s: 2.1, sh: false }, { y: 4.4, s: 1.55, sh: true }, { y: 4.95, s: 1.05, sh: false }
      ];
      for (const lay of layers) {
        const c = new THREE.Mesh(cardGeo, pineMat);
        c.position.y = lay.y;
        c.rotation.set(-Math.PI * 0.5 + (rng() - 0.5) * 0.18, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
        c.scale.set(lay.s, lay.s, 1);
        c.castShadow = lay.sh;
        g.add(c);
        const c2 = new THREE.Mesh(cardGeo, pineMat);
        c2.position.y = lay.y + 0.12;
        c2.rotation.set((rng() - 0.5) * 0.45, rng() * Math.PI, 0);
        c2.scale.set(lay.s * 0.85, lay.s * 0.58, 1);
        g.add(c2);
      }
    } else {
      // Lush billowing oak crown made of 12 angled/crossed alpha-cutout broadleaf sprays
      const offsets = [
        [0, 3.3, 0, 2.85, true], [-0.85, 2.85, 0.55, 2.3, true], [0.82, 2.95, -0.5, 2.35, false],
        [0.45, 3.85, 0.4, 2.15, true], [-0.4, 3.7, -0.55, 2.1, false], [0, 2.6, 0.9, 2.0, false]
      ];
      for (const [ox, oy, oz, sz, sh] of offsets) {
        for (let k = 0; k < 2; k++) {
          const c = new THREE.Mesh(cardGeo, oakMat);
          c.position.set(ox, oy, oz);
          c.rotation.set((k === 0 ? -0.45 : 0.35) + (rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
          c.scale.set(sz, sz, 1);
          c.castShadow = sh && k === 0;
          g.add(c);
        }
      }
    }
    return g;
  }

  _populateWorld() {
    let resId = 1;
    const rng = this.rng;
    const folTex = getFoliageTextures();
    const uiTex = getRTSTextureSet();

    const barkMat = new THREE.MeshStandardMaterial({
      map: this.assets.tex.barkDiff,
      normalMap: this.assets.tex.barkNor,
      roughness: 0.92,
      color: 0xbda790
    });
    const pineMat = createWindFoliageMaterial(0xffffff, 0.14, this.fogTexture, MAP_SIZE, folTex.pineTex);
    const oakMat = createWindFoliageMaterial(0xffffff, 0.18, this.fogTexture, MAP_SIZE, folTex.oakTex);
    const bushMat = createWindFoliageMaterial(0x4b8737, 0.08, this.fogTexture, MAP_SIZE, folTex.oakTex);
    this.windMaterials.push(pineMat, oakMat, bushMat);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf7c948, metalness: 0.86, roughness: 0.22, emissive: 0x6b4400, emissiveIntensity: 0.22
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.assets.tex.rockDiff, normalMap: this.assets.tex.rockNor, roughness: 0.84, color: 0xd8dce0
    });
    const goldHostRockMat = new THREE.MeshStandardMaterial({
      map: this.assets.tex.rockDiff, normalMap: this.assets.tex.rockNor, roughness: 0.88, color: 0x8b8579
    });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, emissive: 0x450a0a, emissiveIntensity: 0.25 });
    const bushCardGeo = new THREE.PlaneGeometry(1, 1);
    const berryGeo = new THREE.SphereGeometry(0.085, 6, 5);
    const nuggetGeo = new THREE.DodecahedronGeometry(0.28, 0);

    // Build closed, organically sculpted boulder geometry with real Poly Haven 1K rock PBR UVs
    const makeBoulderGeo = (rad, seedOff = 0) => {
      const g = new THREE.IcosahedronGeometry(rad, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const n = 0.78 + 0.38 * hash2(Math.round((vx + seedOff) * 19), Math.round((vz + seedOff) * 23), this.seed + Math.round(vy * 13));
        p.setXYZ(i, vx * n, vy * n * 0.76, vz * n);
      }
      g.computeVertexNormals();
      return g;
    };
    const boulderGeoA = makeBoulderGeo(0.95, 11);
    const boulderGeoB = makeBoulderGeo(0.68, 37);
    const boulderGeoC = makeBoulderGeo(0.52, 71);

    const aoMat = new THREE.MeshBasicMaterial({ map: uiTex.aoTex, transparent: true, depthWrite: false, opacity: 0.85 });

    const isFreeSpot = (x, z, minClear = 0) => {
      if (Math.abs(x) > HALF_MAP - 5 || Math.abs(z) > HALF_MAP - 5) return false;
      const { cx, cz } = this.worldToCell(x, z);
      if (this.blocked[cz * GRID_N + cx] !== 0) return false;
      if (Math.hypot(x - this.playerStart.x, z - this.playerStart.z) < 9.5 + minClear) return false;
      if (Math.hypot(x - this.aiStart.x, z - this.aiStart.z) < 9.5 + minClear) return false;
      for (const br of this.bridges) {
        const dx = x - br.cx;
        const dz = z - br.cz;
        const along = Math.abs(dx * br.dirX + dz * br.dirZ);
        const across = Math.abs(-dx * br.dirZ + dz * br.dirX);
        if (along <= br.halfLen + 3.2 && across <= br.halfW + 3.2) return false;
      }
      for (const r of this.resources) if (Math.hypot(r.x - x, r.z - z) < 2.0 + minClear) return false;
      return true;
    };

    const addResource = (type, x, z, amount, scale = 1) => {
      const y = this.getHeight(x, z);
      const grp = new THREE.Group();

      // Soft radial contact shadow decal
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(type === 'wood' ? 3.2 : 2.6, type === 'wood' ? 3.2 : 2.6), aoMat);
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.04;
      grp.add(ao);

      if (type === 'wood') {
        const isPine = rng() > 0.42;
        grp.add(this._buildBotanicalTreeMesh(isPine, rng, pineMat, oakMat, barkMat));
        this.paintGroundSplat(x, z, 3.2, 0, 0, 0.72);
      } else if (type === 'gold') {
        // Solid sculpted PBR granite boulders + rich shimmering metallic gold ore veins
        const mainRk = new THREE.Mesh(boulderGeoA, goldHostRockMat);
        mainRk.position.set(0, 0.36, 0);
        mainRk.castShadow = true;
        mainRk.receiveShadow = true;
        grp.add(mainRk);
        const sideRk = new THREE.Mesh(boulderGeoB, goldHostRockMat);
        sideRk.position.set(0.68, 0.26, 0.38);
        sideRk.rotation.y = 1.9;
        sideRk.receiveShadow = true;
        grp.add(sideRk);
        const veinSpots = [
          [-0.42, 0.56, 0.52, 1.05], [0.36, 0.72, -0.22, 0.92], [0.05, 0.92, 0.24, 0.88],
          [0.72, 0.44, 0.56, 0.96], [-0.28, 0.42, -0.58, 0.82], [0.56, 0.36, 0.82, 0.74]
        ];
        for (const [vx, vy, vz, vs] of veinSpots) {
          const nugget = new THREE.Mesh(nuggetGeo, goldMat);
          nugget.position.set(vx, vy, vz);
          nugget.scale.set(vs * (0.95 + rng() * 0.35), vs * 0.9, vs * (0.95 + rng() * 0.35));
          nugget.rotation.set(rng() * 3, rng() * 3, rng() * 3);
          nugget.castShadow = true;
          grp.add(nugget);
        }
        this.paintGroundSplat(x, z, 2.8, 0, 0.55, 0);
      } else if (type === 'stone') {
        // Solid bright cool-slate PBR granite quarry cluster (unmistakable vs gold!)
        const mainRk = new THREE.Mesh(boulderGeoA, stoneMat);
        mainRk.position.set(0, 0.42, 0);
        mainRk.scale.set(1.12, 1.08, 1.05);
        mainRk.castShadow = true;
        mainRk.receiveShadow = true;
        grp.add(mainRk);
        const sideRk = new THREE.Mesh(boulderGeoB, stoneMat);
        sideRk.position.set(-0.68, 0.3, 0.46);
        sideRk.rotation.y = 1.7;
        sideRk.castShadow = true;
        sideRk.receiveShadow = true;
        grp.add(sideRk);
        const chipRk = new THREE.Mesh(boulderGeoC, stoneMat);
        chipRk.position.set(0.62, 0.22, -0.45);
        chipRk.rotation.y = 0.8;
        chipRk.receiveShadow = true;
        grp.add(chipRk);
        this.paintGroundSplat(x, z, 2.8, 0, 0.52, 0);
      } else if (type === 'food') {
        // Lush layered dark-green foliage bush + glossy crimson berries (replaces sparse twig shrub_02)
        const bushClusters = [
          [0, 0.55, 0, 1.45, -0.65], [-0.42, 0.45, 0.3, 1.15, -0.35], [0.42, 0.46, -0.22, 1.18, 0.38],
          [0.12, 0.44, 0.44, 1.12, 0.42], [-0.28, 0.62, -0.28, 1.15, -0.45], [0, 0.72, 0, 1.25, -1.35]
        ];
        for (const [bx, by, bz, bs, rx] of bushClusters) {
          const c = new THREE.Mesh(bushCardGeo, bushMat);
          c.position.set(bx, by, bz);
          c.rotation.set(rx + (rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
          c.scale.set(bs, bs, 1);
          c.castShadow = bs > 1.3;
          grp.add(c);
        }
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 + rng() * 0.4;
          const rad = 0.22 + (i % 3) * 0.22;
          const b = new THREE.Mesh(berryGeo, berryMat);
          b.position.set(Math.cos(ang) * rad, 0.58 + (i % 3) * 0.16, Math.sin(ang) * rad);
          grp.add(b);
        }
      }

      grp.position.set(x, y, z);
      grp.scale.setScalar(scale);
      grp.rotation.y = rng() * Math.PI * 2;
      this.root.add(grp);

      const { cx, cz } = this.worldToCell(x, z);
      this.blocked[cz * GRID_N + cx] = 2;

      const node = {
        id: resId++, type, x, z, y, amount, maxAmount: amount,
        mesh: grp, cx, cz, active: true, radius: type === 'wood' ? 0.95 : 1.15
      };
      this.resources.push(node);
      return node;
    };

    const spawnCluster = (type, cx, cz, count, spread, amountEach) => {
      for (let i = 0; i < count; i++) {
        for (let tries = 0; tries < 10; tries++) {
          const ang = rng() * Math.PI * 2;
          const dist = rng() * spread;
          const x = cx + Math.cos(ang) * dist;
          const z = cz + Math.sin(ang) * dist;
          if (isFreeSpot(x, z)) {
            addResource(type, x, z, amountEach, 0.86 + rng() * 0.32);
            break;
          }
        }
      }
    };

    // Guaranteed symmetric starting resources near both bases
    for (const base of [this.playerStart, this.aiStart]) {
      const sign = base === this.playerStart ? -1 : 1;
      spawnCluster('wood', base.x + sign * 15, base.z + sign * 4, 14, 7.5, 160);
      spawnCluster('wood', base.x - sign * 8, base.z - sign * 16, 12, 7.0, 160);
      spawnCluster('food', base.x + sign * 11, base.z - sign * 9, 5, 3.8, 175);
      spawnCluster('gold', base.x - sign * 14, base.z + sign * 10, 4, 3.6, 520);
      spawnCluster('stone', base.x + sign * 14, base.z + sign * 14, 4, 3.6, 460);
    }

    // Rich contested expansion deposits (clear of river bridges)
    for (const [gx, gz] of [[-16, 16], [16, -16], [-36, -18], [36, 18], [-12, -52], [12, 52], [-66, 20], [66, -20]]) spawnCluster('gold', gx, gz, 3, 3.5, 680);
    for (const [sx, sz] of [[-48, -32], [48, 32], [0, -34], [0, 34]]) spawnCluster('stone', sx, sz, 3, 3.2, 560);

    // Dense scenic forests
    for (const [fx, fz] of [
      [-68, 66], [68, -66], [-66, -12], [66, 12], [-22, 68], [22, -68],
      [-70, -56], [70, 56], [-4, 62], [4, -62], [-34, -56], [34, 56]
    ]) spawnCluster('wood', fx, fz, 12, 10.5, 170);

    // Realistic stone-arch medieval bridges spanning cleanly across the river channel
    for (const br of this.bridges) {
      const bridgeMesh = createRealisticBridgeMesh(br.halfLen * 2, br.halfW * 2);
      bridgeMesh.position.set(br.cx, 0, br.cz);
      bridgeMesh.rotation.y = Math.atan2(br.dirX, br.dirZ);
      br.mesh = bridgeMesh;
      this.root.add(bridgeMesh);
    }

    // Scenic river waterlilies & aquatic plants along shallow riverbanks
    const lilySrc = this.assets.kkNature?.waterlily_A;
    if (lilySrc) {
      for (let i = 0; i < 24; i++) {
        const lx = (rng() - 0.5) * 140;
        const lz = (rng() - 0.5) * 140;
        const lh = this.getHeight(lx, lz);
        if (lh < -0.55 || lh > -0.34) continue;
        const li = lilySrc.clone();
        li.position.set(lx, -0.30, lz);
        li.scale.setScalar(1.8 + rng() * 1.4);
        li.rotation.y = rng() * Math.PI * 2;
        this.root.add(li);
      }
    }

    // Realistic sculpted Alpine Horizon Mountain Ring (domain-warped organic foothills, zero square creases)
    const ringSize = MAP_SIZE * 1.72;
    const mtnGeo = new THREE.PlaneGeometry(ringSize, ringSize, 180, 180);
    mtnGeo.rotateX(-Math.PI / 2);
    const mPos = mtnGeo.attributes.position;
    for (let i = 0; i < mPos.count; i++) {
      const mx = mPos.getX(i);
      const mz = mPos.getZ(i);
      const edgeRaw = Math.max(Math.abs(mx), Math.abs(mz));
      const warpEdge = edgeRaw + (fbm(mx * 0.028, mz * 0.028, this.seed + 31) - 0.5) * 16.0;
      const clampedX = Math.max(-HALF_MAP + 1, Math.min(HALF_MAP - 1, mx));
      const clampedZ = Math.max(-HALF_MAP + 1, Math.min(HALF_MAP - 1, mz));
      const foothill = this.getHeight(clampedX, clampedZ);
      if (edgeRaw < HALF_MAP - 2.0) {
        mPos.setY(i, foothill - 0.35);
      } else {
        const tOut = Math.max(0, Math.min(1, (warpEdge - (HALF_MAP - 4)) / 24));
        const seamBlend = Math.min(1, (edgeRaw - (HALF_MAP - 2.0)) / 4.5);
        const fadeOut = Math.max(0, 1 - Math.max(0, (edgeRaw - (HALF_MAP + 46)) / 22));
        const warpX = mx + (fbm(mx * 0.022, mz * 0.022, this.seed + 5) - 0.5) * 18;
        const warpZ = mz + (fbm(mx * 0.022, mz * 0.022, this.seed + 17) - 0.5) * 18;
        const ridge = ridgedFbm(warpX * 0.036, warpZ * 0.036, this.seed + 101);
        const peakH = foothill - (1 - seamBlend) * 0.35 + seamBlend * (Math.pow(tOut, 1.35) * (4.0 + ridge * 32.0)) * fadeOut;
        mPos.setY(i, peakH);
      }
    }
    mtnGeo.computeVertexNormals();
    const mtnMesh = new THREE.Mesh(mtnGeo, this.terrainMaterial);
    mtnMesh.receiveShadow = true;
    mtnMesh.castShadow = true;
    this.root.add(mtnMesh);

    // Sculpted PBR granite foothill boulders along mountain bases
    for (let i = 0; i < 24; i++) {
      const side = i % 4;
      const along = (rng() - 0.5) * (MAP_SIZE - 26);
      const inset = HALF_MAP - 8 - rng() * 5;
      const rx = side === 0 ? along : side === 1 ? along : side === 2 ? -inset : inset;
      const rz = side === 0 ? -inset : side === 1 ? inset : along;
      const rh = this.getHeight(rx, rz);
      if (rh < 0.8) continue;
      const br = new THREE.Mesh(i % 2 === 0 ? boulderGeoA : boulderGeoB, stoneMat);
      br.position.set(rx, rh + 0.25, rz);
      br.scale.set(1.8 + rng() * 1.4, 1.3 + rng() * 1.1, 1.8 + rng() * 1.4);
      br.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
      br.castShadow = true;
      br.receiveShadow = true;
      this.root.add(br);
    }

    // Living wildlife: graceful deer herds
    for (const [dx, dz] of [[-32, 32], [32, -32], [-58, 10], [58, -10], [18, 60], [-18, -60]]) {
      for (let i = 0; i < 2; i++) {
        const x = dx + (rng() - 0.5) * 6;
        const z = dz + (rng() - 0.5) * 6;
        if (!isFreeSpot(x, z)) continue;
        const dm = createDeerMesh();
        dm.root.position.set(x, this.getHeight(x, z), z);
        this.root.add(dm.root);
        this.deer.push({
          id: resId++, x, z, homeX: x, homeZ: z, targetX: x, targetZ: z,
          wait: rng() * 3, hp: 20, maxHp: 20, food: 165, alive: true, mesh: dm, walkPhase: rng() * 6
        });
      }
    }

    // Herdable domestic sheep near bases + neutral flocks across the map (classic AoE style!)
    const sheepFlocks = [
      [this.playerStart.x + 8, this.playerStart.z + 7, 4],
      [this.aiStart.x - 8, this.aiStart.z - 7, 4],
      [-24, 18, 3],
      [24, -18, 3],
      [-14, -28, 3]
    ];
    for (const [sx, sz, count] of sheepFlocks) {
      for (let i = 0; i < count; i++) {
        const x = sx + (rng() - 0.5) * 4.5;
        const z = sz + (rng() - 0.5) * 4.5;
        if (Math.abs(x) > HALF_MAP - 6 || Math.abs(z) > HALF_MAP - 6) continue;
        const { cx, cz } = this.worldToCell(x, z);
        if (this.blocked[cz * GRID_N + cx] !== 0) continue;
        const sm = createSheepMesh();
        sm.root.position.set(x, this.getHeight(x, z), z);
        sm.root.rotation.y = rng() * Math.PI * 2;
        this.root.add(sm.root);
        this.sheep.push({
          id: resId++, kind: 'sheep', x, z, homeX: x, homeZ: z, targetX: x, targetZ: z,
          owner: -1, hp: 14, maxHp: 14, food: 125, alive: true, mesh: sm,
          walkPhase: rng() * 6, wait: rng() * 2.5, order: 'graze', radius: 0.45
        });
      }
    }

    // Circling Stork birds overhead for a truly living Age of Empires landscape!
    const storkGltf = this.assets.chars?.Stork;
    if (storkGltf) {
      for (let i = 0; i < 5; i++) {
        const bird = storkGltf.scene.clone();
        bird.scale.setScalar(0.035);
        const mixer = new THREE.AnimationMixer(bird);
        if (storkGltf.animations?.[0]) {
          const act = mixer.clipAction(storkGltf.animations[0]);
          act.time = Math.random() * 1.5;
          act.play();
        }
        this.root.add(bird);
        this.birds.push({ mesh: bird, mixer, ang: rng() * Math.PI * 2, rad: 22 + rng() * 34, y: 15 + rng() * 6, spd: 0.14 + rng() * 0.08 });
      }
    }

    // 3 Strategic Landmarks for Conquest Mode (clear of river bridges)
    const lmCoords = this.mapType === 'twin_rivers' ? [[-18, 12], [-38, -14], [38, 14]] : [[0, 0], [-36, -36], [36, 36]];
    for (const [i, [lx, lz]] of lmCoords.entries()) {
      const m = createLandmarkMesh();
      m.root.position.set(lx, this.getHeight(lx, lz), lz);
      this.root.add(m.root);
      this.landmarks.push({ id: i, x: lx, z: lz, owner: -1, captureProg: 0, mesh: m, radius: 6.5 });
    }

  }

  removeResourceNode(node) {
    if (!node.active) return;
    node.active = false;
    node.amount = 0;
    node.mesh.visible = false;
    this.blocked[node.cz * GRID_N + node.cx] = 0;
    // Leave authentic cut tree stump behind!
    if (node.type === 'wood' && this.assets.kkNature?.tree_single_A_cut) {
      const stump = this.assets.kkNature.tree_single_A_cut.clone();
      stump.position.set(node.x, node.y, node.z);
      stump.scale.setScalar(2.4);
      this.root.add(stump);
    }
  }

  findNearestResource(type, x, z, maxRadius = 24) {
    let best = null;
    let bestSq = maxRadius * maxRadius;
    for (let i = 0; i < this.resources.length; i++) {
      const r = this.resources[i];
      if (!r.active || r.type !== type || r.amount <= 0) continue;
      const dSq = (r.x - x) * (r.x - x) + (r.z - z) * (r.z - z);
      if (dSq < bestSq) { bestSq = dSq; best = r; }
    }
    return best;
  }

  update(elapsed, dt) {
    if (this.waterMaterial) this.waterMaterial.uniforms.uTime.value = elapsed;
    if (this.terrainMaterial?.userData?.uTime) this.terrainMaterial.userData.uTime.value = elapsed;
    for (let i = 0; i < this.windMaterials.length; i++) this.windMaterials[i].userData.uTime.value = elapsed;

    // Circling overhead birds
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.ang += b.spd * dt;
      const bx = Math.cos(b.ang) * b.rad;
      const bz = Math.sin(b.ang) * b.rad;
      b.mesh.position.set(bx, b.y + Math.sin(elapsed * 0.9 + i) * 1.2, bz);
      b.mesh.rotation.y = Math.atan2(-Math.sin(b.ang), Math.cos(b.ang));
      b.mixer.update(dt);
    }

    // Grazing deer herds
    for (let i = 0; i < this.deer.length; i++) {
      const d = this.deer[i];
      if (!d.alive) continue;
      const dx = d.targetX - d.x;
      const dz = d.targetZ - d.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.3) {
        const step = Math.min(dist, dt * 1.45);
        d.x += (dx / dist) * step;
        d.z += (dz / dist) * step;
        d.mesh.root.rotation.y = Math.atan2(dx, dz);
        d.walkPhase += dt * 7;
        d.mesh.legs.forEach((leg, li) => { leg.rotation.x = Math.sin(d.walkPhase + (li % 2 ? Math.PI : 0)) * 0.45; });
      } else {
        d.mesh.legs.forEach((leg) => { leg.rotation.x *= 0.85; });
        d.wait -= dt;
        if (d.wait <= 0) {
          d.wait = 2.5 + this.rng() * 4.5;
          const nx = d.homeX + (this.rng() - 0.5) * 14;
          const nz = d.homeZ + (this.rng() - 0.5) * 14;
          const { cx, cz } = this.worldToCell(nx, nz);
          if (this.isCellWalkable(cx, cz, 0)) { d.targetX = nx; d.targetZ = nz; }
        }
      }
      d.mesh.root.position.set(d.x, this.getHeight(d.x, d.z), d.z);
    }

    // Domesticable sheep flocks (graze calmly or trot to player-commanded pasture)
    for (let i = 0; i < this.sheep.length; i++) {
      const s = this.sheep[i];
      if (!s.alive) continue;
      const dx = s.targetX - s.x;
      const dz = s.targetZ - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25) {
        const spd = s.order === 'move' ? 2.85 : 1.05;
        const step = Math.min(dist, dt * spd);
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
        s.mesh.root.rotation.y = Math.atan2(dx, dz);
        s.walkPhase += dt * (s.order === 'move' ? 9.5 : 5.5);
        s.mesh.legs.forEach((leg, li) => { leg.rotation.x = Math.sin(s.walkPhase + (li % 2 ? Math.PI : 0)) * 0.42; });
      } else {
        if (s.order === 'move') {
          s.order = 'graze';
          s.homeX = s.x;
          s.homeZ = s.z;
        }
        s.mesh.legs.forEach((leg) => { leg.rotation.x *= 0.85; });
        s.wait -= dt;
        if (s.wait <= 0) {
          s.wait = 2.0 + this.rng() * 3.8;
          const nx = s.homeX + (this.rng() - 0.5) * 4.5;
          const nz = s.homeZ + (this.rng() - 0.5) * 4.5;
          const { cx, cz } = this.worldToCell(nx, nz);
          if (this.isCellWalkable(cx, cz, 0)) { s.targetX = nx; s.targetZ = nz; }
        }
      }
      s.mesh.root.position.set(s.x, this.getHeight(s.x, s.z), s.z);
    }

    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      lm.mesh.crown.rotation.y += dt * 1.4;
      lm.mesh.crown.position.y = 4.4 + Math.sin(elapsed * 2 + i) * 0.25;
    }

    // Tree shake impact feedback when villagers chop wood
    for (let i = 0; i < this.resources.length; i++) {
      const r = this.resources[i];
      if (r.shake > 0 && r.active) {
        r.mesh.rotation.z = Math.sin(elapsed * 44) * 0.045 * r.shake;
        r.shake = Math.max(0, r.shake - dt * 3.4);
        if (r.shake === 0) r.mesh.rotation.z = 0;
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.fogTexture.dispose();
    this.splatTexture.dispose();
  }
}
