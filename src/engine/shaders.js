import * as THREE from 'three';

/**
 * Custom GLSL water shader with true depth-based turquoise/deep blue refraction ramp,
 * animated shoreline foam, crisp multi-octave ripples, sky Fresnel reflections & soft Fog of War.
 */
export function createRTSWaterMaterial({ fogTexture, mapSize = 180, waterLevel = -0.32 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1cc) },
      uShallowColor: { value: new THREE.Color(0x4ea6ab) },
      uDeepColor: { value: new THREE.Color(0x164a66) },
      uSkyColor: { value: new THREE.Color(0x88b4d8) },
      uFogMap: { value: fogTexture },
      uMapSize: { value: mapSize },
      uWaterLevel: { value: waterLevel }
    },
    vertexShader: /* glsl */ `
      attribute float aWaterDepth;
      varying vec3 vWorldPos;
      varying float vDepth;
      void main() {
        vDepth = aWaterDepth;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform sampler2D uFogMap;
      uniform float uMapSize;
      varying vec3 vWorldPos;
      varying float vDepth;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.13 + vec2(4.2, 7.1);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        if (vDepth < -0.06) discard;
        vec2 wp = vWorldPos.xz;
        float w1 = fbm(wp * 0.44 + vec2(uTime * 0.24, uTime * 0.14));
        float w2 = fbm(wp * 0.85 - vec2(uTime * 0.19, -uTime * 0.22));
        float w3 = noise(wp * 2.8 + vec2(uTime * 0.62, uTime * 0.34));
        vec3 N = normalize(vec3(
          (w1 - 0.5) * 0.22 + (w2 - 0.5) * 0.16 + (w3 - 0.5) * 0.09,
          1.0,
          (w2 - 0.5) * 0.22 - (w1 - 0.5) * 0.16 + (w3 - 0.5) * 0.08
        ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(uSunDir + V);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        float glint = pow(max(dot(N, H), 0.0), 210.0) * 1.65;
        float caustic = smoothstep(0.56, 0.88, w1 * 0.6 + w2 * 0.4) * 0.22;

        float depthFactor = clamp(vDepth / 1.15, 0.0, 1.0);
        vec3 col = mix(uShallowColor, uDeepColor, depthFactor);
        col = mix(col, uSkyColor, fresnel * 0.56);
        col += vec3(0.32, 0.62, 0.65) * caustic * (1.0 - depthFactor * 0.6);
        col += uSunColor * glint;

        // Animated shoreline foam hugging riverbanks & ford edges
        float foamWave = sin(vDepth * 15.0 - uTime * 3.0 + w1 * 4.8) * 0.5 + 0.5;
        float shoreEdge = 1.0 - smoothstep(0.0, 0.34, vDepth);
        float foamBand = smoothstep(0.45, 0.85, foamWave) * smoothstep(0.42, 0.05, vDepth) * 0.72;
        float foam = clamp(shoreEdge * 0.55 + foamBand, 0.0, 0.88);
        col = mix(col, vec3(0.92, 0.96, 0.98), foam);

        // Soft atmospheric Fog of War
        vec2 fogUv = (wp / uMapSize) + 0.5;
        float fn = (fbm(wp * 0.06 + uTime * 0.02) - 0.5) * 0.03;
        float fogVal = texture2D(uFogMap, clamp(fogUv + fn, 0.0, 1.0)).r;
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 exploredCol = mix(vec3(lum), col, 0.36) * 0.58;
        vec3 unexploredCol = vec3(0.115, 0.13, 0.165);
        vec3 finalCol = mix(unexploredCol, exploredCol, smoothstep(0.04, 0.52, fogVal));
        finalCol = mix(finalCol, col, smoothstep(0.56, 0.94, fogVal));

        float alpha = clamp(smoothstep(-0.04, 0.22, vDepth) * 0.94, 0.0, 0.95);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `
  });
}

/**
 * 5-Layer World-Space PBR Terrain Splatting Material (MeshStandardMaterial + onBeforeCompile)
 * Preserves REAL Three.js directional PCFSoftShadowMap, HDRI IBL & ACES Filmic Tone Mapping!
 * Blends real Poly Haven 1K textures: Grass, Forest Moss, Dirt Roads, Cobblestone Courtyards & Cliff Rock.
 */
export function createRTSTerrainPBRMaterial({ texSet, splatTexture, fogTexture, mapSize = 180 } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.55
  });

  mat.userData.uTime = { value: 0 };
  mat.userData.uMapSize = { value: mapSize };
  mat.userData.uFogMap = { value: fogTexture };
  mat.userData.uSplatMap = { value: splatTexture };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mat.userData.uTime;
    shader.uniforms.uMapSize = mat.userData.uMapSize;
    shader.uniforms.uFogMap = mat.userData.uFogMap;
    shader.uniforms.uSplatMap = mat.userData.uSplatMap;
    shader.uniforms.uGrassDiff = { value: texSet.grassDiff };
    shader.uniforms.uForestDiff = { value: texSet.forestDiff };
    shader.uniforms.uDirtDiff = { value: texSet.dirtDiff };
    shader.uniforms.uCobbleDiff = { value: texSet.cobbleDiff };
    shader.uniforms.uRockDiff = { value: texSet.rockDiff };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRtsWorldPos;\nvarying vec3 vRtsWorldNrm;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvRtsWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRtsWorldNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform float uTime;
        uniform float uMapSize;
        uniform sampler2D uFogMap;
        uniform sampler2D uSplatMap;
        uniform sampler2D uGrassDiff;
        uniform sampler2D uForestDiff;
        uniform sampler2D uDirtDiff;
        uniform sampler2D uCobbleDiff;
        uniform sampler2D uRockDiff;
        varying vec3 vRtsWorldPos;
        varying vec3 vRtsWorldNrm;
        float rtsHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float rtsNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rtsHash(i),rtsHash(i+vec2(1.0,0.0)),f.x),mix(rtsHash(i+vec2(0.0,1.0)),rtsHash(i+vec2(1.0,1.0)),f.x),f.y);}
        vec3 rtsSampleTiled(sampler2D t, vec2 uv, float sA, float sB){
          return mix(texture2D(t, uv * sA).rgb, texture2D(t, uv * sB + vec2(0.37, 0.61)).rgb, 0.36);
        }
      `)
      .replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec2 tUv = vRtsWorldPos.xz;
        vec2 mapUv = (tUv / uMapSize) + 0.5;
        vec4 splat = texture2D(uSplatMap, clamp(mapUv, 0.0, 1.0));
        float slope = 1.0 - clamp(vRtsWorldNrm.y, 0.0, 1.0);
        float shoreMask = 1.0 - smoothstep(-0.34, 0.24, vRtsWorldPos.y);
        float rockMask = clamp(smoothstep(0.11, 0.34, slope) + smoothstep(2.9, 5.8, vRtsWorldPos.y) * 0.72, 0.0, 1.0);
        float forestMask = clamp(splat.b, 0.0, 1.0);
        float dirtMask = clamp(max(splat.g, shoreMask * 0.90), 0.0, 1.0);
        float cobbleMask = clamp(splat.r, 0.0, 1.0);

        vec3 cGrass = rtsSampleTiled(uGrassDiff, tUv, 0.14, 0.048) * vec3(0.92, 1.08, 0.78);
        vec3 cForest = rtsSampleTiled(uForestDiff, tUv, 0.15, 0.052) * vec3(0.84, 0.96, 0.76);
        vec3 cDirt = rtsSampleTiled(uDirtDiff, tUv, 0.16, 0.058) * vec3(1.06, 0.96, 0.84);
        vec3 cCobble = rtsSampleTiled(uCobbleDiff, tUv, 0.30, 0.15) * vec3(1.08, 1.04, 0.98);
        float strata = 0.82 + 0.22 * sin(vRtsWorldPos.y * 2.4 + rtsNoise(tUv * 0.065) * 4.5);
        vec3 cRock = rtsSampleTiled(uRockDiff, tUv, 0.095, 0.036) * strata * vec3(0.84, 0.83, 0.82);
        float snowMask = clamp(smoothstep(7.5, 15.0, vRtsWorldPos.y) * (1.0 - slope * 0.68), 0.0, 0.88);
        cRock = mix(cRock, vec3(0.86, 0.89, 0.93), snowMask);

        vec3 albedo = mix(cGrass, cForest, forestMask);
        albedo = mix(albedo, cDirt, dirtMask);
        albedo = mix(albedo, cCobble, cobbleMask);
        albedo = mix(albedo, cRock, rockMask);

        float wet = 1.0 - smoothstep(-0.34, 0.06, vRtsWorldPos.y);
        albedo *= (1.0 - wet * 0.32);

        float macro = rtsNoise(tUv * 0.042) - 0.5;
        albedo *= (1.0 + macro * 0.22);

        float cloud = smoothstep(0.46, 0.80, rtsNoise(tUv * 0.022 + vec2(uTime * 0.032, uTime * 0.016)));
        albedo *= (1.0 - cloud * 0.15);

        diffuseColor.rgb = albedo;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec2 fUv = (vRtsWorldPos.xz / uMapSize) + 0.5;
        vec2 fWarp = vec2(rtsNoise(vRtsWorldPos.xz * 0.075) - 0.5, rtsNoise(vRtsWorldPos.xz * 0.075 + vec2(9.1, 4.7)) - 0.5) * 0.038;
        float rtsFog = texture2D(uFogMap, clamp(fUv + fWarp, 0.0, 1.0)).r;
        float rtsLum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 rtsExplored = mix(vec3(rtsLum), gl_FragColor.rgb, 0.42) * 0.56;
        float mist = rtsNoise(vRtsWorldPos.xz * 0.10) * 0.035;
        vec3 rtsUnexplored = vec3(0.08 + mist, 0.092 + mist, 0.12 + mist);
        vec3 rtsFinal = mix(rtsUnexplored, rtsExplored, smoothstep(0.03, 0.52, rtsFog));
        rtsFinal = mix(rtsFinal, gl_FragColor.rgb, smoothstep(0.56, 0.94, rtsFog));
        float edge = max(abs(vRtsWorldPos.x), abs(vRtsWorldPos.z)) / (uMapSize * 0.5);
        rtsFinal *= 1.0 - smoothstep(1.42, 1.68, edge) * 0.85;
        gl_FragColor.rgb = rtsFinal;
        #include <dithering_fragment>
        `
      );
  };
  return mat;
}

/**
 * Adds gentle organic wind sway + optional alphaTest foliage cutout + Fog of War integration.
 */
export function createWindFoliageMaterial(baseColor = 0xffffff, swayAmp = 0.16, fogTexture = null, mapSize = 180, alphaMapTex = null) {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    map: alphaMapTex || null,
    alphaTest: alphaMapTex ? 0.38 : 0.0,
    side: alphaMapTex ? THREE.DoubleSide : THREE.FrontSide,
    roughness: 0.84,
    metalness: 0.0
  });
  mat.userData.uTime = { value: 0 };
  mat.userData.uFogMap = { value: fogTexture };
  mat.userData.uMapSize = { value: mapSize };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mat.userData.uTime;
    shader.uniforms.uFogMap = mat.userData.uFogMap;
    shader.uniforms.uMapSize = mat.userData.uMapSize;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vWindWorldPos;`)
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float hMask = clamp((transformed.y - 0.6) * 0.35, 0.0, 1.5);
        vec4 wpTmp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpTmp = instanceMatrix * wpTmp;
        #endif
        vWindWorldPos = (modelMatrix * wpTmp).xyz;
        float phase = wpTmp.x * 0.35 + wpTmp.z * 0.27;
        transformed.x += sin(uTime * 1.55 + phase) * ${swayAmp.toFixed(3)} * hMask;
        transformed.z += cos(uTime * 1.2 + phase * 1.3) * ${(swayAmp * 0.7).toFixed(3)} * hMask;
        `
      );
    if (fogTexture) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D uFogMap;\nuniform float uMapSize;\nvarying vec3 vWindWorldPos;`)
        .replace(
          '#include <dithering_fragment>',
          `
          vec2 wfUv = (vWindWorldPos.xz / uMapSize) + 0.5;
          float wf = texture2D(uFogMap, clamp(wfUv, 0.0, 1.0)).r;
          if (wf < 0.14) discard;
          gl_FragColor.rgb = mix(vec3(0.12, 0.135, 0.17), gl_FragColor.rgb, smoothstep(0.14, 0.72, wf));
          #include <dithering_fragment>
          `
        );
    }
  };
  return mat;
}
