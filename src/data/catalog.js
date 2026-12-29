export const RESOURCES = ['wood', 'food', 'gold', 'stone'];

export const RESOURCE_META = {
  wood: { id: 'wood', name: 'Madeira', icon: '🪵', color: '#a3e635' },
  food: { id: 'food', name: 'Alimento', icon: '🌾', color: '#fbbf24' },
  gold: { id: 'gold', name: 'Ouro', icon: '🪙', color: '#facc15' },
  stone: { id: 'stone', name: 'Pedra', icon: '🪨', color: '#cbd5e1' }
};

export const AGES = [
  { index: 0, id: 'tribal', name: 'Era Tribal', roman: 'I', cost: {}, time: 0, desc: 'Assentamento inicial, coleta e milícia.' },
  { index: 1, id: 'ancient', name: 'Era Antiga', roman: 'II', cost: { food: 400, wood: 150 }, time: 30, desc: 'Libera Quartel, Arquearia, Torres, Fazendas e Lanceiros.' },
  { index: 2, id: 'medieval', name: 'Era Medieval', roman: 'III', cost: { food: 650, wood: 200, gold: 300 }, time: 40, desc: 'Libera Estábulo, Mercado, Ferraria, Besteiros e Cavalaria.' },
  { index: 3, id: 'kingdoms', name: 'Era dos Reinos', roman: 'IV', cost: { food: 950, gold: 550, stone: 250 }, time: 50, desc: 'Libera Fortaleza Real, Oficina de Cerco, Unidades Únicas e Cavaleiro Pesado.' },
  { index: 4, id: 'imperial', name: 'Era Imperial', roman: 'V', cost: { food: 1400, gold: 900, stone: 450 }, time: 60, desc: 'Libera Trabuco Imperial, Monumento Imperial e tecnologias máximas.' }
];

export const BUILDINGS = {
  town_center: {
    id: 'town_center', name: 'Centro Urbano', short: 'Centro', icon: '🏛',
    age: 0, category: 'eco', size: 2, radius: 3.1,
    cost: { wood: 280, stone: 120 }, time: 48, hp: 2100, armor: 5, popBonus: 8,
    vision: 26, dropoff: ['wood', 'food', 'gold', 'stone'],
    trains: ['villager'], hasAgeUp: true,
    attack: 8, range: 14, attackCooldown: 1.4, projectile: 'arrow',
    desc: 'Coração da cidade. Recebe todos os recursos, treina aldeões, avança Eras e dispara flechas defensivas.'
  },
  house: {
    id: 'house', name: 'Casa', short: 'Casa', icon: '🏠',
    age: 0, category: 'eco', size: 1, radius: 1.5,
    cost: { wood: 35 }, time: 11, hp: 420, armor: 1, popBonus: 6, vision: 12,
    desc: 'Aumenta o limite populacional em +6.'
  },
  lumber_camp: {
    id: 'lumber_camp', name: 'Serraria', short: 'Serraria', icon: '🪓',
    age: 0, category: 'eco', size: 1, radius: 1.65,
    cost: { wood: 85 }, time: 15, hp: 620, armor: 2, vision: 12,
    dropoff: ['wood'], techs: ['steel_axe'],
    desc: 'Ponto de entrega próximo às florestas. Pesquisa Machado de Aço.'
  },
  mill: {
    id: 'mill', name: 'Moinho', short: 'Moinho', icon: '🌬',
    age: 0, category: 'eco', size: 1, radius: 1.75,
    cost: { wood: 90 }, time: 16, hp: 650, armor: 2, vision: 13,
    dropoff: ['food'], techs: ['heavy_plow', 'wheelbarrow'],
    desc: 'Ponto de entrega de alimentos e pesquisas agrícolas.'
  },
  mining_camp: {
    id: 'mining_camp', name: 'Acamp. de Mineração', short: 'Mineração', icon: '⛏',
    age: 0, category: 'eco', size: 1, radius: 1.65,
    cost: { wood: 95 }, time: 15, hp: 650, armor: 2, vision: 12,
    dropoff: ['gold', 'stone'], techs: ['deep_mining'],
    desc: 'Entrega de Ouro e Pedra. Pesquisa Mineração Profunda.'
  },
  farm: {
    id: 'farm', name: 'Fazenda', short: 'Fazenda', icon: '🌾',
    age: 1, category: 'eco', size: 1, radius: 1.9, walkable: true, isFarm: true,
    cost: { wood: 55 }, time: 12, hp: 360, armor: 0, vision: 8, foodYield: 260,
    desc: 'Fonte cultivável de Alimento (260). Permite passagem de tropas.'
  },
  barracks: {
    id: 'barracks', name: 'Quartel', short: 'Quartel', icon: '⚔',
    age: 0, category: 'mil', size: 2, radius: 2.35,
    cost: { wood: 155 }, time: 24, hp: 1150, armor: 3, vision: 15,
    trains: ['militia', 'spearman', 'man_at_arms'],
    desc: 'Treina infantaria leve e pesada (Milícia, Lanceiro, Homem-de-Armas).'
  },
  archery_range: {
    id: 'archery_range', name: 'Galeria de Arquearia', short: 'Arquearia', icon: '🏹',
    age: 1, category: 'mil', size: 2, radius: 2.3,
    cost: { wood: 165 }, time: 25, hp: 1050, armor: 2, vision: 15,
    trains: ['archer', 'crossbowman'],
    desc: 'Treina Arqueiros e Besteiros de precisão.'
  },
  stables: {
    id: 'stables', name: 'Estábulo', short: 'Estábulo', icon: '🐎',
    age: 2, category: 'mil', size: 2, radius: 2.45,
    cost: { wood: 185, gold: 40 }, time: 28, hp: 1250, armor: 3, vision: 16,
    trains: ['light_cav', 'heavy_cav'],
    desc: 'Cria Ginetes Leves e Cavaleiros Pesados.'
  },
  siege_workshop: {
    id: 'siege_workshop', name: 'Oficina de Cerco', short: 'Cerco', icon: '⚙',
    age: 3, category: 'mil', size: 2, radius: 2.55,
    cost: { wood: 220, gold: 80 }, time: 32, hp: 1350, armor: 4, vision: 15,
    trains: ['ram', 'catapult', 'trebuchet'],
    desc: 'Constrói Aríetes, Catapultas e Trabucos Imperiais.'
  },
  market: {
    id: 'market', name: 'Mercado', short: 'Mercado', icon: '⚖',
    age: 2, category: 'eco', size: 2, radius: 2.3,
    cost: { wood: 165 }, time: 22, hp: 980, armor: 2, vision: 16,
    techs: ['caravans'], hasMarket: true,
    desc: 'Permite compra e venda de recursos por Ouro e pesquisa Rotas de Caravana.'
  },
  blacksmith: {
    id: 'blacksmith', name: 'Academia / Ferraria', short: 'Ferraria', icon: '🔨',
    age: 2, category: 'mil', size: 2, radius: 2.25,
    cost: { wood: 150, stone: 40 }, time: 24, hp: 1100, armor: 4, vision: 14,
    techs: ['iron_forging', 'damascus_steel', 'chain_mail', 'plate_armor', 'fletching', 'fire_arrows', 'siege_engineering', 'imperial_levy'],
    desc: 'Pesquisa tecnologias avançadas de armas, armaduras, balística e cerco.'
  },
  tower: {
    id: 'tower', name: 'Torre Defensiva', short: 'Torre', icon: '🗼',
    age: 1, category: 'def', size: 1, radius: 1.45,
    cost: { wood: 65, stone: 115 }, time: 22, hp: 1200, armor: 6, vision: 24,
    attack: 12, range: 17, attackCooldown: 1.35, projectile: 'arrow',
    techs: ['oak_beams'],
    desc: 'Torre de vigia armada com arqueiros. Forte defesa de gargalos.'
  },
  wall: {
    id: 'wall', name: 'Muralha de Pedra', short: 'Muralha', icon: '🧱',
    age: 0, category: 'def', size: 1, radius: 1.0, isWall: true,
    cost: { stone: 18 }, time: 5, hp: 900, armor: 8, vision: 8,
    techs: ['royal_masonry'],
    desc: 'Fortificação robusta que bloqueia o avanço de inimigos.'
  },
  gate: {
    id: 'gate', name: 'Portão Fortificado', short: 'Portão', icon: '🚪',
    age: 0, category: 'def', size: 1, radius: 1.15, isGate: true,
    cost: { stone: 38, wood: 25 }, time: 9, hp: 1250, armor: 8, vision: 12,
    desc: 'Abre automaticamente para tropas aliadas e bloqueia inimigos.'
  },
  castle: {
    id: 'castle', name: 'Fortaleza Real', short: 'Fortaleza', icon: '🏰',
    age: 3, category: 'def', size: 3, radius: 3.45,
    cost: { stone: 480, wood: 140 }, time: 52, hp: 3800, armor: 9, popBonus: 10, vision: 30,
    attack: 18, range: 21, attackCooldown: 0.9, projectile: 'bolt',
    trainsUnique: true,
    desc: 'Bastião monumental que dispara salvas de virotes e treina a Unidade Especial da civilização.'
  },
  wonder: {
    id: 'wonder', name: 'Monumento Imperial', short: 'Monumento', icon: '👑',
    age: 4, category: 'def', size: 3, radius: 3.6, isWonder: true,
    cost: { wood: 850, gold: 850, stone: 750 }, time: 75, hp: 4800, armor: 8, vision: 28,
    desc: 'Símbolo supremo de domínio. Mantê-lo de pé por 120s garante Vitória Monumental.'
  }
};

export const BUILDING_LIST = Object.values(BUILDINGS);

export const UNITS = {
  villager: {
    id: 'villager', name: 'Aldeão', icon: '👷', role: 'worker', age: 0,
    cost: { food: 50 }, time: 11, hp: 45, attack: 4, armor: 0, pierceArmor: 0,
    speed: 3.85, range: 1.4, cooldown: 1.35, vision: 13, radius: 0.45,
    tags: ['worker'], bonusVs: {},
    desc: 'Coleta recursos, caça, cultiva fazendas, constrói e repara edifícios.'
  },
  militia: {
    id: 'militia', name: 'Milícia', icon: '🗡', role: 'infantry', age: 0,
    cost: { food: 55, wood: 25 }, time: 13, hp: 72, attack: 9, armor: 1, pierceArmor: 0,
    speed: 4.15, range: 1.5, cooldown: 1.2, vision: 15, radius: 0.46,
    tags: ['infantry', 'light'], bonusVs: { villager: 2 },
    desc: 'Infantaria inicial barata. Útil para reconhecimento e defesa rápida.'
  },
  spearman: {
    id: 'spearman', name: 'Lanceiro', icon: '🔱', role: 'infantry', age: 1,
    cost: { food: 45, wood: 40 }, time: 13, hp: 82, attack: 8, armor: 1, pierceArmor: 1,
    speed: 4.25, range: 2.0, cooldown: 1.25, vision: 15, radius: 0.46,
    tags: ['infantry', 'light', 'anti_cav'], bonusVs: { cavalry: 15 },
    desc: 'Especialista contra Cavalaria (+15 de dano bônus).'
  },
  man_at_arms: {
    id: 'man_at_arms', name: 'Homem-de-Armas', icon: '🛡', role: 'infantry', age: 2,
    cost: { food: 75, gold: 35 }, time: 17, hp: 130, attack: 14, armor: 4, pierceArmor: 2,
    speed: 3.85, range: 1.6, cooldown: 1.15, vision: 15, radius: 0.5,
    tags: ['infantry', 'heavy'], bonusVs: { building: 6, light: 4 },
    desc: 'Infantaria pesada com forte armadura. Domina combates corpo a corpo.'
  },
  archer: {
    id: 'archer', name: 'Arqueiro', icon: '🏹', role: 'ranged', age: 1,
    cost: { wood: 50, gold: 30 }, time: 14, hp: 52, attack: 8, armor: 0, pierceArmor: 0,
    speed: 4.05, range: 13.5, cooldown: 1.45, vision: 18, radius: 0.44, projectile: 'arrow',
    tags: ['ranged', 'light'], bonusVs: { infantry: 6 },
    desc: 'Atirador ágil. Eficiente contra Infantaria leve; vulnerável à Cavalaria.'
  },
  crossbowman: {
    id: 'crossbowman', name: 'Besteiro', icon: '🎯', role: 'ranged', age: 2,
    cost: { wood: 45, gold: 55 }, time: 16, hp: 64, attack: 13, armor: 1, pierceArmor: 1,
    speed: 3.8, range: 15.0, cooldown: 1.8, vision: 19, radius: 0.46, projectile: 'bolt',
    tags: ['ranged', 'light'], bonusVs: { heavy: 9 },
    desc: 'Virotes perfurantes. Excelente contra Infantaria e Cavalaria Pesadas.'
  },
  light_cav: {
    id: 'light_cav', name: 'Ginete Leve', icon: '🐎', role: 'cavalry', age: 2,
    cost: { food: 90, gold: 25 }, time: 18, hp: 112, attack: 12, armor: 1, pierceArmor: 2,
    speed: 6.35, range: 1.75, cooldown: 1.15, vision: 22, radius: 0.65,
    tags: ['cavalry', 'light'], bonusVs: { ranged: 10, siege: 12, villager: 4 },
    desc: 'Cavalaria rápida para incursões e flanquear Arqueiros e Armas de Cerco.'
  },
  heavy_cav: {
    id: 'heavy_cav', name: 'Cavaleiro Pesado', icon: '♞', role: 'cavalry', age: 3,
    cost: { food: 100, gold: 90 }, time: 22, hp: 195, attack: 20, armor: 5, pierceArmor: 4,
    speed: 5.55, range: 1.85, cooldown: 1.25, vision: 20, radius: 0.72,
    tags: ['cavalry', 'heavy'], bonusVs: { ranged: 8, light: 4 },
    desc: 'Ponta de lança da Era dos Reinos. Armadura pesada e carga devastadora.'
  },
  ram: {
    id: 'ram', name: 'Aríete Blindado', icon: '🪵', role: 'siege', age: 3,
    cost: { wood: 170, gold: 80 }, time: 26, hp: 280, attack: 24, armor: 4, pierceArmor: 16,
    speed: 2.35, range: 2.1, cooldown: 2.4, vision: 13, radius: 0.95,
    tags: ['siege', 'heavy'], bonusVs: { building: 95 },
    desc: 'Quase imune a flechas. Demolidor de Muralhas, Portões e Fortalezas.'
  },
  catapult: {
    id: 'catapult', name: 'Catapulta', icon: '☄', role: 'siege', age: 3,
    cost: { wood: 165, gold: 135 }, time: 30, hp: 125, attack: 38, armor: 1, pierceArmor: 6,
    speed: 2.2, range: 20.5, cooldown: 4.1, vision: 21, radius: 0.9, projectile: 'boulder', aoe: 3.4,
    tags: ['siege', 'ranged'], bonusVs: { building: 35, infantry: 12, ranged: 12 },
    desc: 'Dispara pedras em arco com dano em área devastador contra formações.'
  },
  trebuchet: {
    id: 'trebuchet', name: 'Trabuco Imperial', icon: '🏗', role: 'siege', age: 4,
    cost: { wood: 220, gold: 195 }, time: 36, hp: 165, attack: 78, armor: 2, pierceArmor: 10,
    speed: 1.75, range: 28.5, cooldown: 5.2, vision: 27, radius: 1.05, projectile: 'fire_boulder', aoe: 2.8,
    tags: ['siege', 'ranged'], bonusVs: { building: 125 },
    desc: 'Artilharia de alcance supremo que derruba Fortalezas à distância.'
  },
  // Unique Faction Units
  valoria_paladin: {
    id: 'valoria_paladin', name: 'Paladino Real', icon: '⚜', role: 'cavalry', age: 3, unique: 'valoria',
    cost: { food: 115, gold: 110 }, time: 23, hp: 250, attack: 23, armor: 6, pierceArmor: 5,
    speed: 5.65, range: 1.9, cooldown: 1.18, vision: 21, radius: 0.75,
    tags: ['cavalry', 'heavy', 'unique'], bonusVs: { infantry: 6, ranged: 10 },
    desc: 'Unidade Única de Valória. Cavalaria sagrada blindada com vida excepcional.'
  },
  nordheim_berserker: {
    id: 'nordheim_berserker', name: 'Berserker de Ferro', icon: '🪓', role: 'infantry', age: 3, unique: 'nordheim',
    cost: { food: 85, gold: 65 }, time: 16, hp: 145, attack: 22, armor: 2, pierceArmor: 1,
    speed: 4.85, range: 1.6, cooldown: 0.95, vision: 16, radius: 0.52, regen: 2.8,
    tags: ['infantry', 'heavy', 'unique'], bonusVs: { building: 16, heavy: 6 },
    desc: 'Unidade Única de Nordheim. Fúria veloz que regenera vida fora de combate.'
  },
  solaria_guard: {
    id: 'solaria_guard', name: 'Guardião Solar', icon: '☀', role: 'ranged', age: 3, unique: 'solaria',
    cost: { wood: 60, gold: 70 }, time: 15, hp: 78, attack: 14, armor: 1, pierceArmor: 2,
    speed: 4.45, range: 17.0, cooldown: 1.15, vision: 22, radius: 0.46, projectile: 'arrow',
    tags: ['ranged', 'light', 'unique'], bonusVs: { infantry: 8, heavy: 5 },
    desc: 'Unidade Única de Solária. Arco composto de longo alcance e disparo rápido.'
  },
  ferroforte_arbalester: {
    id: 'ferroforte_arbalester', name: 'Arbalesteiro Pavês', icon: '🛡', role: 'ranged', age: 3, unique: 'ferroforte',
    cost: { wood: 55, gold: 75 }, time: 17, hp: 98, attack: 18, armor: 3, pierceArmor: 5,
    speed: 3.7, range: 16.0, cooldown: 1.65, vision: 20, radius: 0.5, projectile: 'bolt',
    tags: ['ranged', 'heavy', 'unique'], bonusVs: { heavy: 12, ranged: 5 },
    desc: 'Unidade Única de Ferroforte. Protegido por escudo pavês contra flechas inimigas.'
  }
};

export const TECHS = {
  steel_axe: {
    id: 'steel_axe', name: 'Machado de Aço', icon: '🪓', age: 1, building: 'lumber_camp',
    cost: { food: 120, wood: 60 }, time: 18,
    desc: '+22% na velocidade de corte de Madeira.'
  },
  heavy_plow: {
    id: 'heavy_plow', name: 'Arado Pesado', icon: '🌾', age: 1, building: 'mill',
    cost: { wood: 110, gold: 60 }, time: 18,
    desc: '+22% na coleta de Alimentos e fazendas +120 Alimento.'
  },
  wheelbarrow: {
    id: 'wheelbarrow', name: 'Carroça de Mão', icon: '🛞', age: 2, building: 'mill',
    cost: { food: 175, wood: 90 }, time: 22,
    desc: 'Aldeões carregam +50% recursos e andam +12% mais rápido.'
  },
  deep_mining: {
    id: 'deep_mining', name: 'Mineração Profunda', icon: '⛏', age: 2, building: 'mining_camp',
    cost: { food: 140, wood: 120 }, time: 20,
    desc: '+25% na coleta de Ouro e Pedra.'
  },
  caravans: {
    id: 'caravans', name: 'Rotas de Caravana', icon: '🪙', age: 2, building: 'market',
    cost: { food: 160, gold: 120 }, time: 20,
    desc: 'Melhora em 25% as taxas de troca do Mercado e gera renda passiva (+3 Ouro/5s).'
  },
  iron_forging: {
    id: 'iron_forging', name: 'Forja de Ferro', icon: '⚔', age: 2, building: 'blacksmith',
    cost: { food: 160, gold: 100 }, time: 22,
    desc: '+2 de ataque para toda Infantaria e Cavalaria.'
  },
  damascus_steel: {
    id: 'damascus_steel', name: 'Aço Damasco', icon: '🗡', age: 3, building: 'blacksmith',
    cost: { food: 260, gold: 190 }, time: 28, req: 'iron_forging',
    desc: '+3 de ataque extra para toda Infantaria e Cavalaria.'
  },
  chain_mail: {
    id: 'chain_mail', name: 'Cota de Malha', icon: '🛡', age: 2, building: 'blacksmith',
    cost: { food: 150, gold: 100 }, time: 22,
    desc: '+2 de armadura corpo a corpo e à distância para Infantaria e Cavalaria.'
  },
  plate_armor: {
    id: 'plate_armor', name: 'Armadura de Placas', icon: '🦺', age: 3, building: 'blacksmith',
    cost: { food: 280, gold: 210 }, time: 28, req: 'chain_mail',
    desc: '+3 de armadura extra e +15% PV para Infantaria e Cavalaria.'
  },
  fletching: {
    id: 'fletching', name: 'Penas de Ganso', icon: '🏹', age: 2, building: 'blacksmith',
    cost: { food: 140, wood: 110 }, time: 22,
    desc: '+2 de ataque e +2m de alcance para Arqueiros, Besteiros e Torres.'
  },
  fire_arrows: {
    id: 'fire_arrows', name: 'Flechas Incendiárias', icon: '🔥', age: 3, building: 'blacksmith',
    cost: { wood: 240, gold: 190 }, time: 28, req: 'fletching',
    desc: '+3 de ataque para unidades à distância e +8 dano contra construções.'
  },
  oak_beams: {
    id: 'oak_beams', name: 'Vigas de Carvalho', icon: '🗼', age: 2, building: 'tower',
    cost: { wood: 180, stone: 100 }, time: 22,
    desc: '+35% PV para Torres Defensivas e Fortalezas.'
  },
  royal_masonry: {
    id: 'royal_masonry', name: 'Alvenaria Real', icon: '🧱', age: 2, building: 'wall',
    cost: { wood: 150, stone: 160 }, time: 24,
    desc: '+30% PV e +3 armadura para todas as construções.'
  },
  siege_engineering: {
    id: 'siege_engineering', name: 'Engenharia de Cerco', icon: '⚙', age: 3, building: 'blacksmith',
    cost: { wood: 280, gold: 240 }, time: 30,
    desc: '+30% dano, +15% velocidade e +3m alcance para Armas de Cerco.'
  },
  imperial_levy: {
    id: 'imperial_levy', name: 'Recrutamento Imperial', icon: '👑', age: 4, building: 'blacksmith',
    cost: { food: 420, gold: 320 }, time: 34,
    desc: 'Treinamento militar 25% mais rápido e +20 limite populacional máximo.'
  }
};

export const FORMATIONS = [
  { id: 'line', name: 'Linha', icon: '═' },
  { id: 'box', name: 'Caixa', icon: '▦' },
  { id: 'spread', name: 'Espalhada', icon: '⁘' }
];

export const STANCES = [
  { id: 'aggressive', name: 'Agressiva', icon: '⚔' },
  { id: 'defensive', name: 'Defensiva', icon: '🛡' },
  { id: 'stand', name: 'Manter Posição', icon: '⚓' }
];

export const GAME_MODES = [
  { id: 'skirmish', name: 'Escaramuça', icon: '⚔', desc: 'Batalha clássica contra a IA até destruir todos os centros inimigos.' },
  { id: 'conquest', name: 'Conquista', icon: '⚑', desc: 'Domine 2 de 3 Marcos Imperiais no mapa ou arrase a base inimiga.' },
  { id: 'survival', name: 'Sobrevivência', icon: '🛡', desc: 'Resista a ondas crescentes de invasores e máquinas de cerco.' },
  { id: 'sandbox', name: 'Modo Livre', icon: '🌿', desc: 'Desenvolva sua civilização sem pressão militar.' },
  { id: 'tutorial', name: 'Tutorial', icon: '📜', desc: 'Aprenda coleta, construção, exército, Eras e combate passo a passo.' }
];

export const MAP_TYPES = [
  { id: 'twin_rivers', name: 'Vale dos Dois Rios', desc: 'Rio central com 2 vaus rasos estratégicos e colinas laterais.' },
  { id: 'crown_highlands', name: 'Planalto das Coroas', desc: 'Cordilheiras rochosas e bacia central rica em ouro.' },
  { id: 'open_frontier', name: 'Fronteira Aberta', desc: 'Campos abertos para cavalaria, lagos e bosques esparsos.' }
];

export const CAMPAIGN_PREVIEW = [
  { act: 'Ato I', title: 'O Cerco de Cinzafonte', faction: 'valoria', desc: 'Defenda o vau sul contra os batedores de Nordheim e reerga a ponte antiga.' },
  { act: 'Ato II', title: 'Brasas do Norte', faction: 'nordheim', desc: 'Una os clãs fragmentados através de florestas congeladas e muralhas de pedra.' },
  { act: 'Ato III', title: 'A Caravana Dourada', faction: 'solaria', desc: 'Proteja as rotas de ouro de Solária e avance até a Era Imperial antes dos invasores.' },
  { act: 'Ato IV', title: 'Coroa das Cinzas', faction: 'ferroforte', desc: 'Derrube as cidadelas rivais e reclame o trono de Aethelgard.' }
];
