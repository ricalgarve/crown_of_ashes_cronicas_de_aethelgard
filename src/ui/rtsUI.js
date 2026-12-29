import { FACTION_LIST, FACTIONS, DIFFICULTIES } from '../data/factions.js';
import {
  AGES, BUILDINGS, BUILDING_LIST, UNITS, TECHS,
  GAME_MODES, MAP_TYPES, CAMPAIGN_PREVIEW, FORMATIONS, STANCES, RESOURCE_META
} from '../data/catalog.js';
import { GRID_N, MAP_SIZE, HALF_MAP } from '../world/mapGenerator.js';
import { ICONS, iconHtml } from './icons.js';

const TUTORIAL_STEPS = [
  '1/7 — Mova a câmera com WASD/Setas ou clique no minimapa.',
  '2/7 — Selecione um Aldeão e clique direito em Árvores ou Frutas para coletar.',
  '3/7 — Com um Aldeão selecionado, construa uma Casa (aba Economia).',
  '4/7 — Avance para a Era Antiga no Centro Urbano ou construa um Quartel (Era II).',
  '5/7 — Selecione o Quartel e treine uma unidade militar.',
  '6/7 — Selecione o Centro Urbano e pesquise a Era Antiga (ou próxima Era).',
  '7/7 — Selecione tropas militares e ataque um alvo ou use Ataque-Movimento [A]!'
];

function formatCost(cost) {
  const parts = [];
  for (const [k, v] of Object.entries(cost || {})) {
    if (v > 0) parts.push(`${RESOURCE_META[k]?.name?.slice(0, 3) || k} ${v}`);
  }
  return parts.length ? parts.join(' • ') : 'Grátis';
}

function formatCompactCost(cost) {
  const map = { wood: 'M', food: 'A', gold: 'O', stone: 'P' };
  const parts = [];
  for (const [k, v] of Object.entries(cost || {})) {
    if (v > 0) parts.push(`${map[k] || k[0]}${v}`);
  }
  return parts.join(' ');
}

export class RTSUI {
  constructor(rootEl, callbacks) {
    this.root = rootEl;
    this.cb = callbacks;
    this.menuTab = 'play'; // play | campaign | settings | credits
    this.cmdTab = 'eco';   // eco | mil | def | orders
    this.tooltipData = null;

    this.config = {
      mode: 'skirmish',
      mapType: 'twin_rivers',
      difficulty: 'normal',
      playerFaction: 'valoria',
      aiFaction: 'nordheim'
    };

    this.minimapCanvas = null;
    this.minimapCtx = null;
    this._lastSig = '';
    this._hpPool = [];
    this._floatPool = [];
    this._projVec = null;
    this.renderMenu();
  }

  hasSavedGame() {
    try { return Boolean(localStorage.getItem('crown_of_ashes_save_v1')); } catch { return false; }
  }

  renderMenu() {
    const fac = FACTIONS[this.config.playerFaction];
    const hasSave = this.hasSavedGame();

    let rightHtml = '';
    if (this.menuTab === 'play') {
      rightHtml = `
        <h3>Configurar Batalha</h3>
        <span class="cfg-label">Modo de Jogo</span>
        <div class="cfg-row cols-3">
          ${GAME_MODES.map((m) => `<button class="cfg-chip ${this.config.mode === m.id ? 'active' : ''}" data-cfg="mode" data-val="${m.id}">${m.icon} ${m.name}</button>`).join('')}
        </div>
        <span class="cfg-label">Sua Civilização</span>
        <div class="cfg-row">
          ${FACTION_LIST.map((f) => `<button class="cfg-chip ${this.config.playerFaction === f.id ? 'active' : ''}" data-cfg="playerFaction" data-val="${f.id}">${f.emblem} ${f.shortName}</button>`).join('')}
        </div>
        <div class="faction-card" style="border-left-color:${fac.colorCss}">
          <strong>${fac.emblem} ${fac.name}</strong> — <em>${fac.motto}</em>
          <ul>${fac.bonuses.map((b) => `<li>${b}</li>`).join('')}</ul>
          <div style="margin-top:4px;color:#fde68a">Unidade Única: <strong>${UNITS[fac.uniqueUnit].name}</strong></div>
        </div>
        <span class="cfg-label">Mapa & Dificuldade da IA</span>
        <div class="cfg-row cols-3">
          ${MAP_TYPES.map((m) => `<button class="cfg-chip ${this.config.mapType === m.id ? 'active' : ''}" data-cfg="mapType" data-val="${m.id}">${m.name}</button>`).join('')}
        </div>
        <div class="cfg-row" style="margin-top:6px">
          ${DIFFICULTIES.map((d) => `<button class="cfg-chip ${this.config.difficulty === d.id ? 'active' : ''}" data-cfg="difficulty" data-val="${d.id}">${d.name}</button>`).join('')}
        </div>
      `;
    } else if (this.menuTab === 'campaign') {
      rightHtml = `
        <h3>Campanha: Crônicas de Aethelgard</h3>
        <p style="font-size:12px;color:#c9bea9;margin-bottom:10px">Planejamento estruturado de 4 atos históricos (disponível em atualizações futuras):</p>
        ${CAMPAIGN_PREVIEW.map((a) => `
          <div class="faction-card" style="margin-bottom:8px;border-left-color:${FACTIONS[a.faction].colorCss}">
            <strong>${a.act} — ${a.title}</strong> (${FACTIONS[a.faction].shortName})
            <div style="margin-top:3px">${a.desc}</div>
          </div>
        `).join('')}
      `;
    } else if (this.menuTab === 'settings') {
      const s = this.cb.getSettings();
      rightHtml = `
        <h3>Configurações Gráficas & Áudio</h3>
        <span class="cfg-label">Qualidade Gráfica</span>
        <div class="cfg-row cols-3">
          ${[['fast', 'Rápido'], ['balanced', 'Equilibrado'], ['ultra', 'Ultra (Bloom)']].map(([id, n]) =>
            `<button class="cfg-chip ${s.quality === id ? 'active' : ''}" data-set="quality" data-val="${id}">${n}</button>`
          ).join('')}
        </div>
        <span class="cfg-label">Ciclo Dia / Noite Dinâmico</span>
        <div class="cfg-row">
          <button class="cfg-chip ${!s.dayNight ? 'active' : ''}" data-set="dayNight" data-val="0">☀ Dia Solar Fixo</button>
          <button class="cfg-chip ${s.dayNight ? 'active' : ''}" data-set="dayNight" data-val="1">🌙 Ciclo Dinâmico</button>
        </div>
        <div class="slider-row">
          <span>Música</span>
          <input id="sl-music" type="range" min="0" max="1" step="0.05" value="${s.musicVol}">
        </div>
        <div class="slider-row">
          <span>Efeitos</span>
          <input id="sl-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVol}">
        </div>
        <span class="cfg-label">Contador de FPS (Debug)</span>
        <div class="cfg-row">
          <button class="cfg-chip ${!s.showFps ? 'active' : ''}" data-set="showFps" data-val="0">Ocultar FPS</button>
          <button class="cfg-chip ${s.showFps ? 'active' : ''}" data-set="showFps" data-val="1">Mostrar FPS</button>
        </div>
      `;
    } else {
      rightHtml = `
        <h3>Créditos & Preparação Steam</h3>
        <p style="font-size:13px;line-height:1.5;color:#ddd4c3"><strong>Crown of Ashes: Crônicas de Aethelgard</strong><br>
        Motor WebGL 2 explícito (Three.js + Shaders GLSL + Texturas PBR procedurais + Web Audio API procedural).</p>
        <div class="faction-card" style="margin-top:10px">
          <strong>Arquitetura Steam-Ready</strong>
          <ul>
            <li>Empacotamento futuro via Electron / Tauri + Steamworks SDK</li>
            <li>Suporte planejado a Steam Cloud Save, Conquistas e Workshop</li>
            <li>Multiplayer P2P lockstep/rollback planejado para Fase II</li>
          </ul>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="menu-screen">
        <div class="menu-left">
          <div class="brand-crest">⚜ ESTÚDIO INDEPENDENTE • WEBGL 2 RTS</div>
          <h1 class="brand-title">CROWN<br>OF ASHES</h1>
          <div class="brand-sub">Crônicas de Aethelgard</div>
          <div class="menu-actions">
            <button class="menu-btn primary" id="btn-play"><span>⚔ INICIAR PARTIDA</span><span>▸</span></button>
            ${hasSave ? `<button class="menu-btn" id="btn-load"><span>💾 CARREGAR JOGO SALVO</span><span>▸</span></button>` : ''}
            <button class="menu-btn" id="btn-trailer"><span>🎬 TRAILER CONCEITUAL</span><span>▸</span></button>
            <button class="menu-btn" data-tab="campaign"><span>📜 PRÉVIA DA CAMPANHA</span><span>▸</span></button>
            <button class="menu-btn" data-tab="settings"><span>⚙ CONFIGURAÇÕES</span><span>▸</span></button>
            <button class="menu-btn" data-tab="credits"><span>★ CRÉDITOS & STEAM</span><span>▸</span></button>
          </div>
        </div>
        <div class="menu-right">${rightHtml}</div>
      </div>
    `;

    this.root.querySelector('#btn-play')?.addEventListener('click', () => this.cb.startGame({ ...this.config }));
    this.root.querySelector('#btn-load')?.addEventListener('click', () => this.cb.loadGame());
    this.root.querySelector('#btn-trailer')?.addEventListener('click', () => this.cb.startTrailer());
    this.root.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => { this.menuTab = el.dataset.tab; this.renderMenu(); });
    });
    this.root.querySelectorAll('[data-cfg]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config[el.dataset.cfg] = el.dataset.val;
        if (el.dataset.cfg === 'playerFaction' && this.config.aiFaction === this.config.playerFaction) {
          this.config.aiFaction = this.config.playerFaction === 'nordheim' ? 'valoria' : 'nordheim';
        }
        this.renderMenu();
      });
    });
    this.root.querySelectorAll('[data-set]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.set;
        const val = (key === 'dayNight' || key === 'showFps') ? el.dataset.val === '1' : el.dataset.val;
        this.cb.updateSetting(key, val);
        this.renderMenu();
      });
    });
    this.root.querySelector('#sl-music')?.addEventListener('input', (e) => this.cb.updateSetting('musicVol', parseFloat(e.target.value)));
    this.root.querySelector('#sl-sfx')?.addEventListener('input', (e) => this.cb.updateSetting('sfxVol', parseFloat(e.target.value)));
    this.minimapCanvas = null;
  }

  renderTrailerOverlay(captionTitle, captionSub) {
    this.root.innerHTML = `
      <div class="trailer-caption">
        <h2>${captionTitle}</h2>
        <p>${captionSub}</p>
      </div>
      <button class="menu-btn trailer-exit" id="btn-exit-trailer">✖ SAIR DO TRAILER</button>
    `;
    this.root.querySelector('#btn-exit-trailer')?.addEventListener('click', () => this.cb.exitTrailer());
  }

  renderHUD() {
    this.root.innerHTML = `
      <div class="hud-root">
        <div class="top-bar">
          <div class="res-strip">
            <div class="res-pill" id="res-wood" title="Madeira">${ICONS.wood}<span>0</span></div>
            <div class="res-pill" id="res-food" title="Alimento">${ICONS.food}<span>0</span></div>
            <div class="res-pill" id="res-gold" title="Ouro">${ICONS.gold}<span>0</span></div>
            <div class="res-pill" id="res-stone" title="Pedra">${ICONS.stone}<span>0</span></div>
            <div class="res-pill" id="res-pop" title="População">${ICONS.pop}<span>0/0</span></div>
            <button class="idle-btn" id="btn-idle" title="Localizar Aldeão Ocioso [.]">${ICONS.idle}<span id="idle-cnt">0</span></button>
          </div>
          <div class="age-strip">
            <span class="age-badge" id="hud-age">Era Tribal</span>
            <span id="hud-clock" style="color:#c8bca6">00:00</span>
            <span id="hud-fps" class="hidden" style="color:#4ade80;font-size:11px">60 FPS</span>
          </div>
          <div class="top-controls">
            <button class="icon-btn" data-spd="0" title="Pausar [Space]">${ICONS.pause}</button>
            <button class="icon-btn active" data-spd="1">1×</button>
            <button class="icon-btn" data-spd="1.5">1.5×</button>
            <button class="icon-btn" data-spd="2">2×</button>
            <button class="icon-btn" id="btn-reset-cam" title="Resetar Câmera Norte">${ICONS.compass}</button>
            <button class="icon-btn" id="btn-save" title="Salvar Partida">${ICONS.save}</button>
            <button class="icon-btn" id="btn-mute" title="Mudo">${ICONS.sound}</button>
            <button class="icon-btn" id="btn-pause-menu" title="Menu">${ICONS.menu}</button>
          </div>
        </div>

        <div class="alerts-box" id="hud-alerts"></div>
        <div class="tutorial-box hidden" id="hud-tutorial"></div>
        <div class="mode-tracker hidden" id="hud-mode-tracker"></div>

        <div class="mobile-bar" id="mobile-bar">
          <button class="mob-btn" id="mob-box" title="Modo Seleção em Caixa">⬚ Caixa</button>
          <button class="mob-btn" id="mob-idle" title="Aldeão Ocioso">👷</button>
          <button class="mob-btn" id="mob-rot" title="Girar Câmera 45°">↻</button>
          <button class="mob-btn" id="mob-clear" title="Limpar Seleção">✕</button>
          <button class="mob-btn" id="mob-fs" title="Tela Cheia">⛶</button>
        </div>

        <div class="bottom-dock">
          <div class="dock-panel minimap-panel">
            <canvas id="minimap-canvas" width="156" height="156"></canvas>
            <div class="minimap-hint">Esq: Câmera • Dir: Ordem</div>
          </div>
          <div class="dock-panel selection-panel" id="sel-panel"></div>
          <div class="dock-panel command-panel" id="cmd-panel"></div>
        </div>
        <div class="tooltip-box hidden" id="hud-tooltip"></div>
      </div>
    `;

    this.minimapCanvas = this.root.querySelector('#minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.minimapCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.minimapCanvas.addEventListener('mousedown', (e) => {
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const nz = (e.clientY - rect.top) / rect.height;
      const wx = nx * MAP_SIZE - HALF_MAP;
      const wz = nz * MAP_SIZE - HALF_MAP;
      if (e.button === 0) this.cb.onMinimapClick(wx, wz, false);
      if (e.button === 2) this.cb.onMinimapClick(wx, wz, true);
    });
    const handleMiniTouch = (e) => {
      if (!e.touches?.length) return;
      e.preventDefault();
      const t = e.touches[0];
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (t.clientX - rect.left) / rect.width));
      const nz = Math.max(0, Math.min(1, (t.clientY - rect.top) / rect.height));
      this.cb.onMinimapClick(nx * MAP_SIZE - HALF_MAP, nz * MAP_SIZE - HALF_MAP, false);
    };
    this.minimapCanvas.addEventListener('touchstart', handleMiniTouch, { passive: false });
    this.minimapCanvas.addEventListener('touchmove', handleMiniTouch, { passive: false });

    this.root.querySelector('#mob-box')?.addEventListener('click', () => {
      const on = this.cb.toggleMobileBox?.();
      this.root.querySelector('#mob-box')?.classList.toggle('active', !!on);
    });
    this.root.querySelector('#mob-idle')?.addEventListener('click', () => this.cb.findIdleVillager());
    this.root.querySelector('#mob-rot')?.addEventListener('click', () => this.cb.rotateCameraStep?.());
    this.root.querySelector('#mob-clear')?.addEventListener('click', () => this.cb.clearSelection?.());
    this.root.querySelector('#mob-fs')?.addEventListener('click', () => this.cb.toggleFullscreen?.());

    this.root.querySelector('#btn-idle')?.addEventListener('click', () => this.cb.findIdleVillager());
    this.root.querySelector('#btn-reset-cam')?.addEventListener('click', () => this.cb.resetCamera());
    this.root.querySelector('#btn-save')?.addEventListener('click', () => this.cb.saveGame());
    this.root.querySelector('#btn-mute')?.addEventListener('click', (e) => {
      const muted = this.cb.toggleMute();
      e.currentTarget.innerHTML = muted ? ICONS.muted : ICONS.sound;
    });
    this.root.querySelector('#btn-pause-menu')?.addEventListener('click', () => this.cb.openPauseMenu());
    this.root.querySelectorAll('[data-spd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = parseFloat(btn.dataset.spd);
        this.cb.setSpeed(s);
        this.root.querySelectorAll('[data-spd]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    this._lastSig = '';
  }

  updateHUD(world, fps, cameraRect, buildPlacementType, commandMode, floatingLayerEl, camera) {
    if (!this.minimapCanvas || !world) return;
    const p = world.players[0];
    const pop = world.getPopulation(0);

    // Top bar fast DOM updates
    this.root.querySelector('#res-wood span').textContent = Math.floor(p.resources.wood);
    this.root.querySelector('#res-food span').textContent = Math.floor(p.resources.food);
    this.root.querySelector('#res-gold span').textContent = Math.floor(p.resources.gold);
    this.root.querySelector('#res-stone span').textContent = Math.floor(p.resources.stone);
    const popEl = this.root.querySelector('#res-pop');
    popEl.querySelector('span').textContent = `${pop.used}/${pop.cap}`;
    popEl.classList.toggle('warn', pop.used >= pop.cap);

    const idleCount = world.units.filter((u) => u.alive && u.team === 0 && u.type === 'villager' && u.order === 'idle').length;
    const idleCntEl = this.root.querySelector('#idle-cnt');
    if (idleCntEl) idleCntEl.textContent = `Ociosos: ${idleCount}`;

    const fac = FACTIONS[p.factionId];
    const ageLabel = p.agingTo >= 0
      ? `${fac.shortName} • Era ${AGES[p.age].roman} → ${AGES[p.agingTo].roman} (${Math.round(p.agingProgress * 100)}%)`
      : `${fac.shortName} • ${AGES[p.age].name}`;
    this.root.querySelector('#hud-age').textContent = ageLabel;

    const mins = Math.floor(world.gameTime / 60);
    const secs = Math.floor(world.gameTime % 60);
    this.root.querySelector('#hud-clock').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const fpsEl = this.root.querySelector('#hud-fps');
    if (fpsEl) {
      fpsEl.classList.toggle('hidden', !this.cb.getSettings().showFps);
      fpsEl.textContent = `${fps} FPS`;
    }

    // Alerts
    const alertsEl = this.root.querySelector('#hud-alerts');
    alertsEl.innerHTML = world.alerts.map((a) => `<div class="alert-pill ${a.kind}">${a.text}</div>`).join('');

    // Tutorial tracker
    const tutEl = this.root.querySelector('#hud-tutorial');
    if (world.mode === 'tutorial' && world.tutorialStep < TUTORIAL_STEPS.length) {
      tutEl.classList.remove('hidden');
      tutEl.innerHTML = `<strong>TUTORIAL GUIADO</strong>${TUTORIAL_STEPS[world.tutorialStep]}`;
    } else {
      tutEl.classList.add('hidden');
    }

    // Mode objective tracker
    const mtEl = this.root.querySelector('#hud-mode-tracker');
    if (world.mode === 'conquest') {
      mtEl.classList.remove('hidden');
      mtEl.textContent = `⚑ Conquista: Você ${Math.floor(world.conquestScore[0])}% • IA ${Math.floor(world.conquestScore[1])}%`;
    } else if (world.mode === 'survival') {
      mtEl.classList.remove('hidden');
      mtEl.textContent = `🛡 Onda ${world.survivalWave}/8 • Próx: ${Math.ceil(world.survivalTimer)}s`;
    } else if (world.wonderTimer[0] > 0 || world.wonderTimer[1] > 0) {
      mtEl.classList.remove('hidden');
      mtEl.textContent = `👑 Monumento: ${Math.floor(Math.max(world.wonderTimer[0], world.wonderTimer[1]))}/120s`;
    } else {
      mtEl.classList.add('hidden');
    }

    // Selection & command card (separate signatures so HP/queue changes never swallow command clicks)
    const selSig = world.selection.map((s) => `${s.id}:${Math.round(s.hp)}:${s.queue?.length || 0}:${s.order || ''}`).join(',');
    if (selSig !== this._lastSelSig) {
      this._lastSelSig = selSig;
      this._renderSelectionPanel(world);
    } else {
      const qBar = this.root.querySelector('#active-q-prog');
      const b = world.selection[0];
      if (qBar && b?.kind === 'building' && b.queue.length > 0) {
        const pct = Math.max(0, Math.min(100, (1 - b.queue[0].timeLeft / b.queue[0].totalTime) * 100));
        qBar.style.width = `${pct}%`;
      }
    }

    const cmdIds = world.selection.map((s) => `${s.id}:${s.type || s.kind}:${s.complete ? 1 : 0}`).join(',');
    const cmdSig = `${cmdIds}|${this.cmdTab}|${buildPlacementType || ''}|${commandMode || ''}|${p.age}|${p.agingTo}|${world.formation}|${world.stance}|${Object.keys(p.techs).length}`;
    if (cmdSig !== this._lastCmdSig) {
      this._lastCmdSig = cmdSig;
      this._renderCommandPanel(world, buildPlacementType, commandMode);
    }

    this._drawMinimap(world, cameraRect);
  }

  _renderSelectionPanel(world) {
    const el = this.root.querySelector('#sel-panel');
    const sel = world.selection.filter((s) => s.alive);
    if (!sel.length) {
      el.innerHTML = `<div style="color:#b4a995;font-size:13px;margin:auto;text-align:center">Selecione unidades ou edifícios (clique ou arraste).<br><span style="font-size:11px;opacity:0.8">Atalhos: [.] Aldeão ocioso • [A] Ataque-Mov • [P] Patrulha • [Ctrl+1/2/3] Grupos</span></div>`;
      return;
    }

    if (sel.length === 1) {
      const e = sel[0];
      const hpPct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
      if (e.kind === 'sheep') {
        const status = e.order === 'move' ? 'Trotando' : 'Pastando';
        el.innerHTML = `
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="sel-emblem">${ICONS.food}</div>
            <div style="flex:1;min-width:0">
              <div class="sel-header">
                <span class="sel-title">Carneiro</span>
                <span style="font-size:12px;color:#93c5fd">${status}</span>
              </div>
              <div class="hp-bar-lg"><div style="width:${hpPct}%"></div></div>
              <div class="sel-stats">
                <span title="Alimento">${ICONS.food} ${e.food} Alimento</span>
              </div>
              <div style="font-size:11px;color:#cbd5e1;margin-top:4px">Clique direito para guiar o rebanho ou envie um Aldeão para coletar alimento.</div>
            </div>
          </div>
        `;
      } else if (e.kind === 'building') {
        const cfg = BUILDINGS[e.type];
        const qHtml = e.queue.length > 0 ? `
          <div class="queue-strip">
            ${e.queue.map((q, idx) => {
              const name = q.kind === 'unit' ? UNITS[q.id].name : q.kind === 'tech' ? TECHS[q.id].name : AGES[q.ageIndex].name;
              const pct = idx === 0 ? Math.round((1 - q.timeLeft / q.totalTime) * 100) : 0;
              return `<div class="q-item" data-qcancel="${idx}" title="Clique para cancelar">${name}<div class="q-prog" ${idx === 0 ? 'id="active-q-prog"' : ''} style="width:${pct}%"></div></div>`;
            }).join('')}
          </div>` : '';
        const unitTitle = e.type === 'villager' && e.gender === 'female' ? 'Aldeã' : cfg.name;
        el.innerHTML = `
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="sel-emblem">${iconHtml(e.type)}</div>
            <div style="flex:1;min-width:0">
              <div class="sel-header">
                <span class="sel-title">${unitTitle}</span>
                <span style="font-size:12px;color:#cbd5e1">${e.complete ? `${Math.ceil(e.hp)}/${e.maxHp} PV` : `Construindo ${Math.round(e.progress * 100)}%`}</span>
              </div>
              <div class="hp-bar-lg"><div style="width:${hpPct}%"></div></div>
              <div class="sel-stats">
                <span title="Armadura">${ICONS.armor} ${e.armor}</span>
                ${cfg.attack ? `<span title="Ataque / Alcance">${ICONS.attack} ${cfg.attack} (${cfg.range}m)</span>` : ''}
                ${cfg.popBonus ? `<span title="População">${ICONS.pop} +${cfg.popBonus}</span>` : ''}
                ${cfg.isFarm ? `<span title="Alimento restante">${ICONS.food} ${Math.ceil(e.foodLeft)}</span>` : ''}
              </div>
            </div>
          </div>
          ${qHtml}
        `;
        el.querySelectorAll('[data-qcancel]').forEach((qn) => {
          qn.addEventListener('click', () => this.cb.cancelQueue(e, parseInt(qn.dataset.qcancel, 10)));
        });
      } else {
        const cfg = UNITS[e.type];
        const st = world.getUnitStats(e.team, e.type);
        const task = e.order === 'gather' ? `Coletando ${RESOURCE_META[e.targetResource?.type || 'food']?.name || ''}`
          : e.order === 'build' ? 'Construindo'
          : e.order === 'return_res' ? 'Entregando recurso'
          : e.order === 'attack' ? 'Em combate'
          : e.order === 'patrol' ? 'Patrulhando'
          : e.order === 'move' ? 'Movendo' : 'Pronto';
        const unitTitle = e.type === 'villager' && e.gender === 'female' ? 'Aldeã' : cfg.name;
        el.innerHTML = `
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="sel-emblem">${iconHtml(e.type)}</div>
            <div style="flex:1;min-width:0">
              <div class="sel-header">
                <span class="sel-title">${unitTitle}</span>
                <span style="font-size:12px;color:#93c5fd">${task}</span>
              </div>
              <div class="hp-bar-lg"><div style="width:${hpPct}%"></div></div>
              <div class="sel-stats">
                <span title="Vida">${ICONS.hp} ${Math.ceil(e.hp)}/${e.maxHp}</span>
                <span title="Ataque">${ICONS.attack} ${st.attack}</span>
                <span title="Armadura Corpo a Corpo / Distância">${ICONS.armor} ${st.armor}/${st.pierceArmor}</span>
                <span title="Alcance">${ICONS.range} ${st.range}m</span>
                <span title="Velocidade">${ICONS.speed} ${st.speed.toFixed(1)}</span>
              </div>
            </div>
          </div>
          <div style="font-size:11px;color:#b4a995;margin-top:6px">${cfg.desc}</div>
        `;
      }
      return;
    }

    // Multiple units/sheep selected — group badges with click-to-filter
    const counts = {};
    for (const u of sel) {
      const k = u.kind === 'sheep' ? 'sheep' : u.type;
      counts[k] = (counts[k] || 0) + 1;
    }
    el.innerHTML = `
      <div class="sel-header">
        <span class="sel-title">Seleção (${sel.length})</span>
        <span style="font-size:11px;color:#b4a995">Clique num tipo para filtrar</span>
      </div>
      <div class="sel-grid">
        ${Object.entries(counts).map(([uid, cnt]) => {
          const cfg = uid === 'sheep' ? { icon: '🐑', name: 'Carneiro' } : UNITS[uid];
          return `<button class="sel-chip" data-filter="${uid}">${cfg.icon} ${cfg.name} ×${cnt}</button>`;
        }).join('')}
      </div>
    `;
    el.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.filterSelection(btn.dataset.filter));
    });
  }

  _renderCommandPanel(world, buildPlacementType, commandMode) {
    const el = this.root.querySelector('#cmd-panel');
    const sel = world.selection.filter((s) => s.alive && s.team === 0);
    const p = world.players[0];

    const bindTip = (node, title, cost, desc) => {
      node.addEventListener('mouseenter', () => this._showTooltip(title, cost, desc));
      node.addEventListener('mouseleave', () => this._hideTooltip());
    };

    if (!sel.length) {
      el.innerHTML = `<div style="color:#b4a995;font-size:12px;margin:auto;text-align:center">Comandos aparecerão ao selecionar um Aldeão, Exército ou Edifício.</div>`;
      return;
    }

    // Single player building selected -> Train / Research / AgeUp / Market
    if (sel.length === 1 && sel[0].kind === 'building') {
      const b = sel[0];
      const cfg = BUILDINGS[b.type];
      const btns = [];

      if (b.complete) {
        if (cfg.trains) {
          for (const uid of cfg.trains) {
            const uc = UNITS[uid];
            const locked = p.age < uc.age;
            btns.push({
              html: `<span class="cmd-icon">${iconHtml(uid)}</span><span>${uc.name}</span><span class="cmd-cost ${locked ? 'lock-tag' : ''}">${locked ? `Era ${AGES[uc.age].roman}` : formatCompactCost(uc.cost)}</span>`,
              locked, tipTitle: `${uc.name} ${locked ? `(Era ${AGES[uc.age].roman})` : ''}`,
              tipCost: formatCost(uc.cost), tipDesc: uc.desc,
              action: () => this.cb.queueUnit(b, uid)
            });
          }
        }
        if (cfg.trainsUnique) {
          const uid = FACTIONS[p.factionId].uniqueUnit;
          const uc = UNITS[uid];
          btns.push({
            html: `<span class="cmd-icon">${uc.icon}</span><span>${uc.name}</span>`,
            locked: false, tipTitle: `${uc.name} (Única)`, tipCost: formatCost(uc.cost), tipDesc: uc.desc,
            action: () => this.cb.queueUnit(b, uid)
          });
        }
        if (cfg.hasAgeUp && p.age + 1 < AGES.length && p.agingTo < 0) {
          const na = AGES[p.age + 1];
          const cost = world.getModifiedCost(0, na.cost, 'age');
          btns.push({
            html: `<span class="cmd-icon">👑</span><span>Era ${na.roman}</span>`,
            locked: false, tipTitle: `Avançar: ${na.name}`, tipCost: formatCost(cost), tipDesc: na.desc,
            action: () => this.cb.queueAgeUp(b)
          });
        }
        if (cfg.techs) {
          for (const tid of cfg.techs) {
            if (p.techs[tid]) continue;
            const tc = TECHS[tid];
            const locked = p.age < tc.age || (tc.req && !p.techs[tc.req]);
            const cost = world.getModifiedCost(0, tc.cost, 'tech');
            btns.push({
              html: `<span class="cmd-icon">${tc.icon}</span><span>${tc.name.split(' ')[0]}</span>`,
              locked, tipTitle: `${tc.name} ${locked ? `(Era ${AGES[tc.age].roman})` : ''}`,
              tipCost: formatCost(cost), tipDesc: tc.desc,
              action: () => this.cb.queueTech(b, tid)
            });
          }
        }
        if (cfg.hasMarket) {
          for (const r of ['wood', 'food', 'stone']) {
            btns.push({
              html: `<span class="cmd-icon">${RESOURCE_META[r].icon}</span><span>Vender 100</span>`,
              locked: false, tipTitle: `Vender 100 ${RESOURCE_META[r].name}`, tipCost: 'Recebe Ouro', tipDesc: 'Troca dinâmica no Mercado.',
              action: () => this.cb.trade(r, 'sell')
            });
            btns.push({
              html: `<span class="cmd-icon">${RESOURCE_META[r].icon}</span><span>Comprar 100</span>`,
              locked: false, tipTitle: `Comprar 100 ${RESOURCE_META[r].name}`, tipCost: 'Custa Ouro', tipDesc: 'Compra imediata de recursos.',
              action: () => this.cb.trade(r, 'buy')
            });
          }
        }
      }

      el.innerHTML = `<div class="cmd-tabs"><span class="cmd-tab active">${cfg.icon} ${cfg.name}</span></div><div class="cmd-grid"></div>`;
      const grid = el.querySelector('.cmd-grid');
      btns.forEach((item) => {
        const node = document.createElement('button');
        node.className = `cmd-btn ${item.locked ? 'locked' : ''}`;
        node.innerHTML = item.html;
        node.addEventListener('click', item.action);
        bindTip(node, item.tipTitle, item.tipCost, item.tipDesc);
        grid.appendChild(node);
      });
      return;
    }

    // Villager selected -> Build tabs + Orders tab
    const hasVillager = sel.some((u) => u.type === 'villager');
    if (hasVillager && this.cmdTab !== 'orders') {
      const cat = this.cmdTab;
      const list = BUILDING_LIST.filter((b) => b.category === cat);
      el.innerHTML = `
        <div class="cmd-tabs">
          <button class="cmd-tab ${cat === 'eco' ? 'active' : ''}" data-ct="eco">Economia</button>
          <button class="cmd-tab ${cat === 'mil' ? 'active' : ''}" data-ct="mil">Militar</button>
          <button class="cmd-tab ${cat === 'def' ? 'active' : ''}" data-ct="def">Defesa</button>
          <button class="cmd-tab" data-ct="orders">Ordens</button>
        </div>
        <div class="cmd-grid"></div>
      `;
      el.querySelectorAll('[data-ct]').forEach((t) => {
        t.addEventListener('click', () => { this.cmdTab = t.dataset.ct; this._lastSig = ''; });
      });
      const grid = el.querySelector('.cmd-grid');
      for (const b of list) {
        const locked = p.age < b.age;
        const cost = world.getModifiedCost(0, b.cost, 'building', b.id);
        const btn = document.createElement('button');
        btn.className = `cmd-btn ${locked ? 'locked' : ''} ${buildPlacementType === b.id ? 'active-mode' : ''}`;
        const subLine = locked
          ? `<span class="cmd-cost lock-tag">Era ${AGES[b.age].roman}</span>`
          : `<span class="cmd-cost">${formatCompactCost(cost)}</span>`;
        btn.innerHTML = `<span class="cmd-icon">${iconHtml(b.id)}</span><span>${b.short}</span>${subLine}`;
        btn.addEventListener('click', () => this.cb.startBuildPlacement(b.id));
        bindTip(btn, `${b.name} ${locked ? `(Requer Era ${AGES[b.age].roman})` : ''}`, formatCost(cost), b.desc);
        grid.appendChild(btn);
      }
      return;
    }

    // Military / Orders tab
    el.innerHTML = `
      <div class="cmd-tabs">
        ${hasVillager ? `<button class="cmd-tab" data-ct="eco">Construir</button>` : ''}
        <button class="cmd-tab active" data-ct="orders">Ordens & Formação</button>
      </div>
      <div class="cmd-grid"></div>
    `;
    el.querySelector('[data-ct="eco"]')?.addEventListener('click', () => { this.cmdTab = 'eco'; this._lastSig = ''; });
    const grid = el.querySelector('.cmd-grid');

    const orderBtns = [
      { icon: ICONS.attack_move, label: 'Atq-Mov [A]', active: commandMode === 'attack_move', tip: 'Ataque-Movimento: avança atacando inimigos pelo caminho.', fn: () => this.cb.setCommandMode('attack_move') },
      { icon: ICONS.patrol, label: 'Patrulha [P]', active: commandMode === 'patrol', tip: 'Patrulha entre a posição atual e o destino.', fn: () => this.cb.setCommandMode('patrol') },
      { icon: ICONS.stop, label: 'Parar [S]', active: false, tip: 'Interrompe imediatamente a ação atual.', fn: () => this.cb.orderStop() },
      { icon: ICONS.retreat, label: 'Recuar [R]', active: false, tip: 'Retirada estratégica até o Centro Urbano.', fn: () => this.cb.orderRetreat() }
    ];
    for (const o of orderBtns) {
      const btn = document.createElement('button');
      btn.className = `cmd-btn ${o.active ? 'active-mode' : ''}`;
      btn.innerHTML = `<span class="cmd-icon">${o.icon}</span><span>${o.label}</span>`;
      btn.addEventListener('click', o.fn);
      bindTip(btn, o.label, 'Comando Tático', o.tip);
      grid.appendChild(btn);
    }
    for (const fm of FORMATIONS) {
      const btn = document.createElement('button');
      btn.className = `cmd-btn ${world.formation === fm.id ? 'active-mode' : ''}`;
      btn.innerHTML = `<span class="cmd-icon">${ICONS[`form_${fm.id}`] || fm.icon}</span><span>${fm.name}</span>`;
      btn.addEventListener('click', () => this.cb.setFormation(fm.id));
      bindTip(btn, `Formação: ${fm.name}`, 'Agrupamento', 'Define o posicionamento tático em movimentos de grupo.');
      grid.appendChild(btn);
    }
    for (const st of STANCES) {
      const btn = document.createElement('button');
      btn.className = `cmd-btn ${world.stance === st.id ? 'active-mode' : ''}`;
      btn.innerHTML = `<span class="cmd-icon">${st.id === 'aggressive' ? ICONS.attack : st.id === 'defensive' ? ICONS.armor : ICONS.stop}</span><span>${st.name.split(' ')[0]}</span>`;
      btn.addEventListener('click', () => this.cb.setStance(st.id));
      bindTip(btn, `Postura: ${st.name}`, 'Comportamento', 'Controla como soldados reagem a inimigos próximos.');
      grid.appendChild(btn);
    }
  }

  _showTooltip(title, cost, desc) {
    const el = this.root.querySelector('#hud-tooltip');
    if (!el) return;
    el.classList.remove('hidden');
    el.innerHTML = `<strong>${title}</strong><div class="tooltip-cost">${cost}</div><div>${desc}</div>`;
  }

  _hideTooltip() {
    this.root.querySelector('#hud-tooltip')?.classList.add('hidden');
  }

  _drawMinimap(world, camRect) {
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;
    const map = world.map;

    ctx.fillStyle = '#0d110e';
    ctx.fillRect(0, 0, W, H);

    // Terrain & fog pixel grid (crisp 1px-per-cell square minimap)
    const step = 1;
    const cw = W / GRID_N;
    const ch = H / GRID_N;
    ctx.fillStyle = '#141920';
    ctx.fillRect(0, 0, W, H);
    for (let z = 0; z < GRID_N; z += step) {
      for (let x = 0; x < GRID_N; x += step) {
        const fog = map.fogData[z * GRID_N + x];
        if (fog < 40) continue;
        const b = map.blocked[z * GRID_N + x];
        const wpos = map.cellToWorld(x, z);
        const h = map.getHeight(wpos.x, wpos.z);
        if (h < -0.35) ctx.fillStyle = '#256c8a';
        else if (b === 2) ctx.fillStyle = '#2b592c';
        else if (h > 2.8) ctx.fillStyle = '#7c7669';
        else ctx.fillStyle = '#537b3a';
        ctx.globalAlpha = fog >= 200 ? 1.0 : 0.45;
        ctx.fillRect(x * cw, z * ch, cw + 0.35, ch + 0.35);
      }
    }
    ctx.globalAlpha = 1;

    const toMini = (wx, wz) => ({
      x: ((wx + HALF_MAP) / MAP_SIZE) * W,
      y: ((wz + HALF_MAP) / MAP_SIZE) * H
    });

    // Gold / Stone deposits
    for (const r of map.resources) {
      if (!r.active || (r.type !== 'gold' && r.type !== 'stone')) continue;
      if (!map.isExplored(r.x, r.z)) continue;
      const pt = toMini(r.x, r.z);
      ctx.fillStyle = r.type === 'gold' ? '#facc15' : '#cbd5e1';
      ctx.fillRect(pt.x - 1, pt.y - 1, 2.5, 2.5);
    }

    // Landmarks in Conquest
    if (world.mode === 'conquest') {
      for (const lm of map.landmarks) {
        const pt = toMini(lm.x, lm.z);
        ctx.fillStyle = lm.owner === 0 ? '#38bdf8' : lm.owner === 1 ? '#f87171' : '#facc15';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Buildings & Units
    for (const b of world.buildings) {
      if (!b.alive) continue;
      if (b.team === 1 && !map.isExplored(b.x, b.z)) continue;
      const pt = toMini(b.x, b.z);
      ctx.fillStyle = FACTIONS[world.players[b.team].factionId].colorCss;
      ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
    }
    for (const u of world.units) {
      if (!u.alive) continue;
      if (u.team === 1 && !map.isVisible(u.x, u.z)) continue;
      const pt = toMini(u.x, u.z);
      ctx.fillStyle = u.team === 0 ? '#60a5fa' : '#f87171';
      ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
    }

    // Camera viewport rect
    if (camRect) {
      const p1 = toMini(camRect.x - camRect.halfW, camRect.z - camRect.halfH);
      const p2 = toMini(camRect.x + camRect.halfW, camRect.z + camRect.halfH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    }
  }

  _updateWorldOverlays(world, layerEl, camera) {
    if (!layerEl) return;
    if (!this._projVec) this._projVec = camera.position.clone();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Project HP bars for selected/damaged visible entities (pooled DOM)
    const bars = [];
    for (const e of world.selection) {
      if (e.alive && e.hp < e.maxHp * 1.01) bars.push(e);
    }
    for (const u of world.units) {
      if (bars.length >= 28) break;
      if (u.alive && u.hp < u.maxHp && (u.team === 0 || world.map.isVisible(u.x, u.z)) && !bars.includes(u)) bars.push(u);
    }
    while (this._hpPool.length < bars.length) {
      const d = document.createElement('div');
      d.className = 'unit-hpbar';
      d.innerHTML = '<div class="unit-hpbar-fill"></div>';
      layerEl.appendChild(d);
      this._hpPool.push(d);
    }
    for (let i = 0; i < this._hpPool.length; i++) {
      const el = this._hpPool[i];
      if (i >= bars.length) { el.style.display = 'none'; continue; }
      const e = bars[i];
      const yOff = e.kind === 'building' ? 4.4 : (e.mesh?.isCavalry ? 2.75 : 2.35);
      const v = this._projVec.set(e.x, e.y + yOff, e.z).project(camera);
      if (v.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${((v.x * 0.5 + 0.5) * vw).toFixed(1)}px`;
      el.style.top = `${((-v.y * 0.5 + 0.5) * vh).toFixed(1)}px`;
      el.style.width = e.kind === 'building' ? '48px' : '28px';
      const pct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
      const fill = el.firstChild;
      fill.style.width = `${pct}%`;
      fill.style.background = e.team === 1 ? '#f87171' : (pct > 50 ? '#4ade80' : pct > 25 ? '#facc15' : '#ef4444');
    }

    // Floating +resource popups
    while (this._floatPool.length < world.floatingTexts.length) {
      const s = document.createElement('span');
      s.className = 'float-text';
      layerEl.appendChild(s);
      this._floatPool.push(s);
    }
    for (let i = 0; i < this._floatPool.length; i++) {
      const el = this._floatPool[i];
      if (i >= world.floatingTexts.length) { el.style.display = 'none'; continue; }
      const ft = world.floatingTexts[i];
      const v = this._projVec.set(ft.x, ft.y, ft.z).project(camera);
      if (v.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = 'inline-flex';
      el.style.alignItems = 'center';
      el.style.gap = '3px';
      el.innerHTML = `${ft.resType && ICONS[ft.resType] ? ICONS[ft.resType] : ''}${ft.text}`;
      el.style.color = ft.color;
      el.style.opacity = String((ft.life / ft.maxLife).toFixed(2));
      el.style.transform = `translate(${Math.round((v.x * 0.5 + 0.5) * vw)}px, ${Math.round((-v.y * 0.5 + 0.5) * vh)}px)`;
    }
  }

  showModal(html, handlers = {}) {
    const existing = document.querySelector('#active-modal');
    if (existing) existing.remove();
    const wrap = document.createElement('div');
    wrap.id = 'active-modal';
    wrap.className = 'modal-overlay';
    wrap.innerHTML = `<div class="modal-card">${html}</div>`;
    document.body.appendChild(wrap);
    for (const [sel, fn] of Object.entries(handlers)) {
      wrap.querySelector(sel)?.addEventListener('click', () => { wrap.remove(); fn(); });
    }
  }

  closeModal() {
    document.querySelector('#active-modal')?.remove();
  }
}
