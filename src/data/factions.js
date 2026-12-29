export const FACTIONS = {
  valoria: {
    id: 'valoria',
    name: 'Coroa de Valória',
    shortName: 'Valória',
    motto: 'Aço, Honra e Cidadela',
    emblem: '⚜',
    colorHex: 0x2563eb,
    colorCss: '#3b82f6',
    secondaryHex: 0xeab308,
    roofHex: 0x364f78,
    stoneHex: 0xd5d2c7,
    timberHex: 0x5c4632,
    uniqueUnit: 'valoria_paladin',
    archStyle: 'gothic',
    bonuses: [
      'Infantaria Pesada e Cavalaria Pesada: +15% PV',
      'Fazendas custam −20% de Madeira',
      'Torres Defensivas: +2,5m de alcance'
    ],
    mods: {
      heavyHpMult: 1.15,
      farmWoodMult: 0.8,
      towerRangeBonus: 2.5
    }
  },
  nordheim: {
    id: 'nordheim',
    name: 'Clãs de Nordheim',
    shortName: 'Nordheim',
    motto: 'Sangue no Machado, Cinzas no Vento',
    emblem: '🪓',
    colorHex: 0xdc2626,
    colorCss: '#ef4444',
    secondaryHex: 0xd97706,
    roofHex: 0x5c2b29,
    stoneHex: 0xa49e93,
    timberHex: 0x452d1d,
    uniqueUnit: 'nordheim_berserker',
    archStyle: 'nordic',
    bonuses: [
      'Aldeões coletam Madeira +20% mais rápido',
      'Infantaria move-se +10% mais rápido',
      'Infantaria causa +20% dano contra construções'
    ],
    mods: {
      woodGatherMult: 1.2,
      infantrySpeedMult: 1.1,
      infantryBuildingMult: 1.2
    }
  },
  solaria: {
    id: 'solaria',
    name: 'Soberania de Solária',
    shortName: 'Solária',
    motto: 'Ouro Eterno, Flecha Precisa',
    emblem: '☀',
    colorHex: 0x0d9488,
    colorCss: '#14b8a6',
    secondaryHex: 0xf59e0b,
    roofHex: 0x1f6e6d,
    stoneHex: 0xe6d3a7,
    timberHex: 0x6b4c2e,
    uniqueUnit: 'solaria_guard',
    archStyle: 'solar',
    bonuses: [
      'Mineração de Ouro +20% mais rápida',
      'Tecnologias e avanços de Era custam −15%',
      'Mercado com taxas 20% mais favoráveis'
    ],
    mods: {
      goldGatherMult: 1.2,
      techCostMult: 0.85,
      marketBonus: 1.2
    }
  },
  ferroforte: {
    id: 'ferroforte',
    name: 'Principado de Ferroforte',
    shortName: 'Ferroforte',
    motto: 'Muralha Inquebrável, Fogo de Cerco',
    emblem: '🏰',
    colorHex: 0xd97706,
    colorCss: '#f59e0b',
    secondaryHex: 0x64748b,
    roofHex: 0x475569,
    stoneHex: 0x9aa0a6,
    timberHex: 0x3b3532,
    uniqueUnit: 'ferroforte_arbalester',
    archStyle: 'citadel',
    bonuses: [
      'Mineração de Pedra +20% mais rápida',
      'Muralhas, Portões e Torres: +35% PV',
      'Cerco e Besteiros: +15% dano e treino 20% mais rápido'
    ],
    mods: {
      stoneGatherMult: 1.2,
      fortHpMult: 1.35,
      siegeDamageMult: 1.15,
      siegeTrainMult: 0.8
    }
  }
};

export const FACTION_LIST = Object.values(FACTIONS);

export const DIFFICULTIES = [
  { id: 'easy', name: 'Fácil', desc: 'Economia tranquila e ataques tardios.', targetVillagers: 12, attackWaveMin: 4, decisionInterval: 4.5, maxAge: 3, scoutRate: 0.35, counterWeight: 0.25 },
  { id: 'normal', name: 'Normal', desc: 'Desenvolvimento equilibrado e contra-ataques.', targetVillagers: 18, attackWaveMin: 7, decisionInterval: 2.8, maxAge: 4, scoutRate: 0.65, counterWeight: 0.6 },
  { id: 'hard', name: 'Difícil', desc: 'Macro eficiente, contra-unidades e cerco.', targetVillagers: 24, attackWaveMin: 10, decisionInterval: 1.8, maxAge: 5, scoutRate: 0.9, counterWeight: 0.85 },
  { id: 'very_hard', name: 'Muito Difícil', desc: 'Excelência tática, micro e recuo estratégico.', targetVillagers: 30, attackWaveMin: 12, decisionInterval: 1.2, maxAge: 5, scoutRate: 1.0, counterWeight: 1.0 }
];
