/**
 * Procedural Web Audio Engine for Crown of Ashes RTS:
 * - Adaptive modal medieval lute/harp ambient soundtrack transitioning to war drums in battle
 * - Distinct SFX for chopping wood, mining ore, harvesting, hammering, marching, horses,
 *   swords, arrows/bolts, catapult/trebuchet siege impacts, Age Up fanfare, UI & Victory/Defeat.
 */
export class RTSAudio {
  constructor() {
    this.ctx = null;
    this.masterVol = 0.72;
    this.musicVol = 0.42;
    this.sfxVol = 0.78;
    this.muted = false;
    this.inBattle = false;
    this._musicTimer = null;
    this._step = 0;
    this._lastSfx = {};
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    // Unlock iOS Safari WebAudio on first user gesture with silent 1-sample buffer
    try {
      const unlockBuf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = unlockBuf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {}
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVol;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVol;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.master);

    // Subtle hall reverb for fanfare & siege booms
    this.reverb = this.ctx.createConvolver();
    const len = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb.buffer = buf;
    this.revGain = this.ctx.createGain();
    this.revGain.gain.value = 0.25;
    this.reverb.connect(this.revGain);
    this.revGain.connect(this.master);

    this._startMusic();
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (this.musicGain) this.musicGain.gain.value = music;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.masterVol;
    return this.muted;
  }

  _canPlay(key, minMs = 85) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (now - (this._lastSfx[key] || 0) < minMs) return false;
    this._lastSfx[key] = now;
    return true;
  }

  _noise(dur) {
    const b = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  playUI(kind = 'click') {
    if (!this._canPlay(`ui_${kind}`, 40)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    if (kind === 'click') {
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.05);
      g.gain.setValueAtTime(0.14, t);
    } else if (kind === 'command') {
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.setValueAtTime(620, t + 0.045);
      g.gain.setValueAtTime(0.16, t);
    } else if (kind === 'error') {
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.setValueAtTime(155, t + 0.07);
      g.gain.setValueAtTime(0.2, t);
    }
    g.gain.exponentialRampToValueAtTime(0.004, t + 0.12);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t); osc.stop(t + 0.13);
  }

  playGather(resType = 'wood') {
    if (!this._canPlay(`gather_${resType}`, 260)) return;
    const t = this.ctx.currentTime;
    if (resType === 'wood') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(185, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.07);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.003, t + 0.08);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.09);
    } else if (resType === 'gold' || resType === 'stone') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(resType === 'gold' ? 2100 : 1280, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.09);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.003, t + 0.1);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.11);
    }
  }

  playBuildHammer() {
    if (!this._canPlay('hammer', 290)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.07);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.004, t + 0.08);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t); osc.stop(t + 0.09);
  }

  playBuildComplete() {
    if (!this._canPlay('build_done', 300)) return;
    const t = this.ctx.currentTime;
    [392, 494, 587].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);
      g.gain.setValueAtTime(0.16, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.004, t + i * 0.07 + 0.25);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t + i * 0.07); osc.stop(t + i * 0.07 + 0.28);
    });
  }

  playSwordClash() {
    if (!this._canPlay('sword', 130)) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this._noise(0.09);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 900; bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.003, t + 0.09);
    n.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    n.start(t);
  }

  playArrow() {
    if (!this._canPlay('arrow', 110)) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this._noise(0.08);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'highpass'; bp.frequency.setValueAtTime(1600, t);
    bp.frequency.exponentialRampToValueAtTime(4200, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.003, t + 0.08);
    n.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    n.start(t);
  }

  playSiegeBoom() {
    if (!this._canPlay('siege', 220)) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this._noise(0.55);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(75, t + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.004, t + 0.55);
    n.connect(lp); lp.connect(g); g.connect(this.sfxGain); g.connect(this.reverb);
    n.start(t);
  }

  playHorseStep() {
    if (!this._canPlay('horse', 360)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.002, t + 0.055);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t); osc.stop(t + 0.06);
  }

  playAgeUpFanfare() {
    if (!this._canPlay('fanfare', 800)) return;
    const t = this.ctx.currentTime;
    [293.66, 369.99, 440, 587.33].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1200;
      osc.frequency.setValueAtTime(freq, t + i * 0.14);
      g.gain.setValueAtTime(0.001, t + i * 0.14);
      g.gain.linearRampToValueAtTime(0.18, t + i * 0.14 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.003, t + i * 0.14 + 0.72);
      osc.connect(lp); lp.connect(g); g.connect(this.sfxGain); g.connect(this.reverb);
      osc.start(t + i * 0.14); osc.stop(t + i * 0.14 + 0.75);
    });
  }

  playVictory() {
    if (!this._canPlay('victory', 1000)) return;
    const t = this.ctx.currentTime;
    [261.6, 329.6, 392, 523.25, 659.25].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.16);
      g.gain.setValueAtTime(0.22, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.004, t + i * 0.16 + 0.9);
      osc.connect(g); g.connect(this.sfxGain); g.connect(this.reverb);
      osc.start(t + i * 0.16); osc.stop(t + i * 0.16 + 0.95);
    });
  }

  playDefeat() {
    if (!this._canPlay('defeat', 1000)) return;
    const t = this.ctx.currentTime;
    [293.66, 261.6, 220, 174.6].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      osc.frequency.setValueAtTime(f, t + i * 0.24);
      g.gain.setValueAtTime(0.18, t + i * 0.24);
      g.gain.exponentialRampToValueAtTime(0.004, t + i * 0.24 + 0.7);
      osc.connect(lp); lp.connect(g); g.connect(this.sfxGain); g.connect(this.reverb);
      osc.start(t + i * 0.24); osc.stop(t + i * 0.24 + 0.75);
    });
  }

  _startMusic() {
    if (this._musicTimer) return;
    // D Dorian medieval modal harp motif
    const calmNotes = [293.66, 349.23, 440, 392, 329.63, 293.66, 261.63, 329.63];
    const warNotes = [146.83, 146.83, 174.61, 146.83, 164.81, 146.83, 130.81, 196.0];
    this._musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const idx = this._step++ % 8;

      if (this.inBattle) {
        // War drum thump + tense low brass motif
        const drum = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        drum.type = 'sine';
        drum.frequency.setValueAtTime(idx % 2 === 0 ? 105 : 82, t);
        drum.frequency.exponentialRampToValueAtTime(34, t + 0.22);
        dg.gain.setValueAtTime(0.28, t);
        dg.gain.exponentialRampToValueAtTime(0.004, t + 0.24);
        drum.connect(dg); dg.connect(this.musicGain);
        drum.start(t); drum.stop(t + 0.26);

        const bass = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(warNotes[idx], t);
        bg.gain.setValueAtTime(0.11, t);
        bg.gain.exponentialRampToValueAtTime(0.003, t + 0.42);
        bass.connect(lp); lp.connect(bg); bg.connect(this.musicGain);
        bass.start(t); bass.stop(t + 0.45);
      } else if (idx % 2 === 0 || Math.random() > 0.35) {
        // Gentle medieval harp/lute pluck
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(calmNotes[idx], t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.002, t + 0.92);
        osc.connect(g); g.connect(this.musicGain); g.connect(this.reverb);
        osc.start(t); osc.stop(t + 0.95);
      }
    }, 560);
  }
}
