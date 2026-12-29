import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export class RTSRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      depth: true
    });
    if (!gl) {
      throw new Error('WebGL 2 é necessário para executar Crown of Ashes.');
    }

    this.gl = gl;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      powerPreference: 'high-performance'
    });

    this.quality = 'balanced'; // 'fast' | 'balanced' | 'ultra'
    this.dayNightEnabled = false;
    this.timeOfDay = 0.27; // crisp golden-morning daylight inspired by AoE IV

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8db8dc);
    this.scene.fog = new THREE.FogExp2(0xb6cade, 0.0038);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.8, 360);

    // Classic golden-hour sunlit key + cool sky bounce fill
    this.hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x4b5634, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffeed0, 2.35);
    this.sunLight.position.set(48, 66, 36);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    const d = 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool sky rim fill so shadowed facades retain crisp stone/timber detail
    this.fillLight = new THREE.DirectionalLight(0x8eb7e8, 0.48);
    this.fillLight.position.set(-54, 34, -42);
    this.scene.add(this.fillLight);

    // Camera RTS rig state
    this.target = new THREE.Vector3(-42, 0, 42);
    this.yaw = Math.PI * 0.25;
    this.zoom = 44;
    this.targetZoom = 44;
    this.targetYaw = Math.PI * 0.25;
    this.worldHalf = 86;

    // Post-processing composer (for Ultra mode)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.14,
      0.34,
      1.15
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this._lastShadowX = -9999;
    this._lastShadowZ = -9999;
    this._sunDirOffset = new THREE.Vector3(48, 66, 36);
    this.applyQuality('balanced');
    this.updateCamera(0.016, false);
  }

  setupEnvironment(hdrTexture) {
    if (!hdrTexture) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
    const envRT = pmrem.fromEquirectangular(hdrTexture);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.62;
    this.scene.background = hdrTexture;
    this.scene.backgroundIntensity = 0.85;
    this.scene.backgroundBlurriness = 0.08;
    pmrem.dispose();
  }

  applyQuality(q) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'fast') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.bloomPass.enabled = false;
    } else if (q === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.bloomPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.6));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.bloomPass.enabled = true;
    }
    this.resize();
  }

  setDayNight(enabled) {
    this.dayNightEnabled = Boolean(enabled);
    if (!this.dayNightEnabled) {
      this.timeOfDay = 0.27;
      this._applyLighting(0.27);
    }
  }

  _applyLighting(tod) {
    const sunAngle = tod * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const daylight = THREE.MathUtils.clamp((elev + 0.18) / 0.85, 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(elev - 0.08) * 3.8);

    const skyCol = new THREE.Color(0x0f1a2d)
      .lerp(new THREE.Color(0x9bc4e8), daylight)
      .lerp(new THREE.Color(0xd98a5b), dusk * 0.65);
    if (!this.scene.background?.isTexture) {
      this.scene.background?.copy?.(skyCol);
    } else {
      this.scene.backgroundIntensity = 0.25 + daylight * 0.65;
    }
    this.scene.fog.color.copy(skyCol).lerp(new THREE.Color(0xcfdce8), daylight * 0.35);

    const sunCol = new THREE.Color(0x7ca2dc)
      .lerp(new THREE.Color(0xffeed0), daylight)
      .lerp(new THREE.Color(0xff9b4a), dusk * 0.72);
    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = 0.65 + daylight * 1.72;
    this.hemiLight.intensity = 0.42 + daylight * 0.48;
    if (this.scene.environment) {
      this.scene.environmentIntensity = 0.25 + daylight * 0.42;
    }
    this.renderer.toneMappingExposure = 0.96 + daylight * 0.14;
    this._sunDirOffset.set(
      Math.cos(sunAngle) * 58,
      28 + Math.max(0, elev) * 50,
      36 + Math.sin(sunAngle * 0.5) * 18
    );
  }

  updateCamera(dt, clampBounds = true) {
    this.zoom = THREE.MathUtils.lerp(this.zoom, this.targetZoom, 1 - Math.exp(-11 * dt));
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, 1 - Math.exp(-10 * dt));

    if (clampBounds) {
      this.target.x = THREE.MathUtils.clamp(this.target.x, -this.worldHalf, this.worldHalf);
      this.target.z = THREE.MathUtils.clamp(this.target.z, -this.worldHalf, this.worldHalf);
    }

    const pitch = THREE.MathUtils.lerp(0.54, 0.92, THREE.MathUtils.clamp((this.zoom - 16) / 72, 0, 1));
    const horiz = Math.cos(pitch) * this.zoom;
    const vert = Math.sin(pitch) * this.zoom;

    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + vert,
      this.target.z + Math.cos(this.yaw) * horiz
    );
    this.camera.lookAt(this.target.x, this.target.y, this.target.z);

    if (this.dayNightEnabled) {
      this.timeOfDay = (this.timeOfDay + dt * 0.0085) % 1;
    }
    this._applyLighting(this.timeOfDay);

    const sx = Math.round(this.target.x / 2) * 2;
    const sz = Math.round(this.target.z / 2) * 2;
    if (sx !== this._lastShadowX || sz !== this._lastShadowZ || this.dayNightEnabled) {
      this._lastShadowX = sx;
      this._lastShadowZ = sz;
      const off = this._sunDirOffset;
      this.sunLight.position.set(sx + off.x, off.y, sz + off.z);
      this.sunLight.target.position.set(sx, 0, sz);
      this.sunLight.target.updateMatrixWorld();
      const sSpan = Math.max(36, Math.min(84, this.zoom * 1.15));
      this.sunLight.shadow.camera.left = -sSpan;
      this.sunLight.shadow.camera.right = sSpan;
      this.sunLight.shadow.camera.top = sSpan;
      this.sunLight.shadow.camera.bottom = -sSpan;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
  }

  getCameraRectOnGround() {
    const span = this.zoom * 0.92;
    return { x: this.target.x, z: this.target.z, halfW: span * this.camera.aspect * 0.45, halfH: span * 0.42 };
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  render() {
    if (this.quality === 'ultra' && this.bloomPass.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
