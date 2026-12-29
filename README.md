# Crown of Ashes: Crônicas de Aethelgard

Jogo original de **Estratégia em Tempo Real (RTS) 3D** desenvolvido para navegador em **Three.js + WebGL 2 + Shaders GLSL + Texturas PBR 1K + Web Audio API**, inspirado nos clássicos do gênero (*Age of Empires II/IV*, *Stronghold*).

![Menu Principal — Crown of Ashes](promo/screenshots/menu_showcase_pbr.png)

### Capturas de Tela

| Escaramuça & Aldeões | Montanhas Alpinas & Planalto |
| :---: | :---: |
| ![Escaramuça em Valória](promo/screenshots/skirmish_pbr_final.png) | ![Montanhas Alpinas PBR](promo/screenshots/alpine_mountains_pbr.png) |

---

## História e Universo

Após a queda do antigo império que mantinha a paz em **Aethelgard**, o trono ficou reduzido a cinzas e o continente foi dividido entre **quatro potências rivais**, cada uma disputando os recursos dos vales, os vaus dos rios e os Marcos Imperiais para reerguer a coroa sob sua própria bandeira:

- **Coroa de Valória** (*"Aço, Honra e Cidadela"*): cavaleiros e fortalezas que protegem o sul e o vau de Cinzafonte com armaduras pesadas e torres de longo alcance (**Paladino Real**).
- **Clãs de Nordheim** (*"Sangue no Machado, Cinzas no Vento"*): povos guerreiros das florestas e terras do norte, rápidos na coleta de madeira e implacáveis contra muralhas (**Berserker de Ferro**).
- **Soberania de Solária** (*"Ouro Eterno, Flecha Precisa"*): potência mercante e tecnológica que domina as minas de ouro, o comércio e o avanço acelerado de Eras (**Guardião Solar**).
- **Principado de Ferroforte** (*"Muralha Inquebrável, Fogo de Cerco"*): engenheiros e mestres de fortificações especializados em defesa pesada e máquinas de cerco (**Arbalesteiro Pavês**).

A crônica da guerra pelo trono atravessa **quatro atos** (presentes na prévia da campanha do menu):
1. **Ato I — O Cerco de Cinzafonte** (*Valória*): defender o vau sul contra os batedores de Nordheim e reerguer a ponte antiga.
2. **Ato II — Brasas do Norte** (*Nordheim*): unir os clãs fragmentados através das florestas e muralhas de pedra.
3. **Ato III — A Caravana Dourada** (*Solária*): proteger as rotas de ouro e alcançar a Era Imperial antes dos invasores.
4. **Ato IV — Coroa das Cinzas** (*Ferroforte*): derrubar as cidadelas rivais e reclamar o trono de Aethelgard.

---

## Tecnologias Utilizadas

- **Renderização 3D e Gráficos:**
  - **Three.js (`^0.170.0`)** + **WebGL 2** com ACES Filmic Tone Mapping, `PCFSoftShadowMap` (`2048×2048`) e iluminação baseada em imagem (**HDRI + `PMREMGenerator`**).
  - **Shaders GLSL customizados (`onBeforeCompile` / `ShaderMaterial`):**
    - Terreno PBR em 5 camadas com anti-tiling (*grama, solo de floresta, estrada de terra, calçamento medieval e rocha/neve alpina*), sombras de nuvens animadas e **Névoa de Guerra** em tempo real.
    - Água animada com rampa de profundidade, reflexo Fresnel e espuma na margem.
    - Folhagem volumétrica *alpha-cutout* com balanço ao vento.
- **Modelos 3D e Animação:**
  - Carregamento assíncrono via `GLTFLoader`, `RGBELoader` e `SkeletonUtils` (`src/engine/assetLoader.js`).
  - Animação esquelética com `AnimationMixer` para infantaria, arqueiros, aldeões (com ferramentas dinâmicas acopladas ao osso `handslot.r` / `head` / `hips`), cavalaria articulada, cegonhas e rebanhos.
  - Recoloração dinâmica de atlas de textura por facção em `<canvas>` para distinguir equipes.
- **Simulação, IA e Navegação:**
  - **JavaScript (ES Modules)** puro, sem frameworks pesados de UI.
  - **Pathfinding A\* com Binary Heap** em grade `90×90` (`maxNodes = 4000`) com contorno automático de rios, pontes, penhascos e muralhas.
  - **IA estratégica** em 4 dificuldades sem trapaça de recursos infinitos.
- **Áudio e Interface:**
  - **Web Audio API** procedural (música modal medieval dinâmica + efeitos de coleta, construção, cavalos e combate).
  - **HTML5 / CSS3 + SVG inline** para HUD, minimapa interativo em `<canvas>` e persistência de saves em `localStorage`.
- **Build e Ferramentas:**
  - **Vite (`^6.0.0`)** para desenvolvimento rápido e empacotamento estático (`dist/`).

---

## Origem e Licenças dos Assets

Todos os assets externos estão armazenados localmente em `public/assets/` e podem ser baixados novamente pelo script `scripts/fetch-rts-assets.mjs` (`node scripts/fetch-rts-assets.mjs`):

### 1. Poly Haven — Licença **CC0** (Domínio Público)
Obtidos via `https://api.polyhaven.com` e `https://dl.polyhaven.org`:
- **HDRI do céu:** `kloppenheim_06_puresky_1k.hdr` (`public/assets/hdri/sky_1k.hdr`).
- **Texturas PBR 1K (`Diffuse` + `nor_gl`):**
  - Grama: `aerial_grass_rock` (`grass_diff.jpg` / `grass_nor.jpg`)
  - Solo de floresta: `forrest_ground_01` (`forest_diff.jpg` / `forest_nor.jpg`)
  - Estrada / terra: `dirt_aerial_02` (`dirt_diff.jpg` / `dirt_nor.jpg`)
  - Calçamento medieval: `cobblestone_floor_04` (`cobble_diff.jpg` / `cobble_nor.jpg`)
  - Rocha / penhasco: `rock_face_03` (`rock_diff.jpg` / `rock_nor.jpg`)
  - Casca de árvore: `bark_brown_02` (`bark_diff.jpg` / `bark_nor.jpg`)
- **Modelos naturais GLTF 1K:** `shrub_02` e `rock_07`.

### 2. KayKit Game Assets — Licença **CC0** (Domínio Público)
Obtidos via `https://github.com/KayKit-Game-Assets`:
- **`KayKit-Character-Pack-Adventures-1.0`:** personagens esqueletais animados (`Knight.glb`, `Barbarian.glb`, `Rogue.glb`, `Rogue_Hooded.glb`).
- **`KayKit-Medieval-Hexagon-Pack-1.0`:**
  - 16 edifícios medievais em 4 paletas de facção (`blue`, `red`, `green`, `yellow`): castelo, casas, serraria, moinho, mina, quartel, arquearia, ferraria, mercado, torres, igreja e poço.
  - Estruturas neutras: ponte (`building_bridge_A`), plantação (`building_grain`), andaimes, muralha, portão, cerca e projétil de catapulta.
  - Props e natureza: barris, caixotes, carroças, sacos, pilhas de madeira/pedra, suporte de armas, alvos, tendas, bandeiras, lírios d'água e tocos de árvore cortada.

### 3. Three.js Examples — Licença **MIT**
Obtidos via `https://github.com/mrdoob/three.js` (`examples/models/gltf/`):
- `Horse.glb` e `Stork.glb`.

### 4. Conteúdo Próprio Gerado no Código
- Terreno e montanhas alpinas com ruído multifractal (`ridgedFbm`), água GLSL, copas de árvores *alpha-cutout*, arbustos frutíferos, cervos, carneiros, cavalo articulado unificado, variação masculino/feminino de aldeões, ferramentas dinâmicas (machado/picareta), máquinas de cerco e ícones SVG da interface.

---

## Como Executar

```bash
npm install
npm run dev       # Servidor de desenvolvimento em http://localhost:5173
npm run build     # Build de produção em /dist
npm run preview   # Pré-visualização de produção em http://localhost:4173
```

Para baixar novamente os assets externos CC0/MIT:
```bash
node scripts/fetch-rts-assets.mjs
```

### Deploy na Vercel
O projeto é 100% estático (sem backend obrigatório):
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

---

## Funcionalidades Implementadas

- **4 Civilizações Assimétricas**: *Coroa de Valória*, *Clãs de Nordheim*, *Soberania de Solária* e *Principado de Ferroforte*, cada uma com paleta heráldica, bônus reais e **Unidade Única** treinada na Fortaleza Real.
- **5 Eras Históricas**: *Tribal → Antiga → Medieval → Reinos → Imperial*, desbloqueando novas construções, unidades, tecnologias e estratégias.
- **Economia Completa**: Madeira, Alimento, Ouro, Pedra, limite populacional, **Aldeões e Aldeãs** com machado (madeira/construção) e picareta (ouro/pedra), busca automática de recurso próximo, caça de cervos, **rebanhos de carneiros pastoreáveis** com conversão automática, Fazendas renováveis e Mercado dinâmico.
- **17 Construções Distintas**: Centro Urbano, Casa, Serraria, Moinho, Acampamento de Mineração, Fazenda, Quartel, Galeria de Arquearia, Estábulo, Oficina de Cerco, Mercado, Ferraria/Academia, Torre Defensiva, Muralha de Pedra, Portão Fortificado (abre para aliados), Fortaleza Real e Monumento Imperial.
- **15 Unidades com Contra-Ataques (`bonusVs`)**: Aldeão/Aldeã, Milícia, Lanceiro, Homem-de-Armas, Arqueiro, Besteiro, Ginete Leve (cavalaria inicial e batedor), Cavaleiro Pesado, Aríete Blindado, Catapulta, Trabuco Imperial e as 4 unidades únicas (*Paladino Real*, *Berserker de Ferro*, *Guardião Solar*, *Arbalesteiro Pavês*).
- **15 Tecnologias** econômicas, militares, defensivas e imperiais.
- **3 Mapas Procedurais** (*Vale dos Dois Rios*, *Planalto das Coroas*, *Fronteira Aberta*) com montanhas alpinas PBR, rios com pontes, vida selvagem e **Névoa de Guerra** em tempo real.
- **IA Honesta em 4 Dificuldades** (*Fácil, Normal, Difícil, Muito Difícil*).
- **5 Modos de Jogo**: Escaramuça, Conquista (Marcos Imperiais), Sobrevivência (8 ondas), Modo Livre e Tutorial Guiado (7 passos).
- **Salvamento e Carregamento** (`localStorage`), **Configurações Gráficas/Áudio**, **Ciclo Dia/Noite**, **Trailer Conceitual** ao vivo e **Áudio Procedural**.

## Controles

| Ação | Tecla / Mouse |
| --- | --- |
| Mover câmera | `W A S D` / Setas / Bordas da tela / Botão do meio / Minimapa |
| Rotacionar / Zoom | `Q` / `E` / `Shift + Arrastar` / Scroll do mouse |
| Selecionar / Grupo | Clique esq. / Arrasto / Duplo clique (mesmo tipo) |
| Ordenar (mover / coletar / pastorear / atacar) | Clique direito |
| Ataque-Movimento / Patrulha | `A` / `P` |
| Parar / Retirada / Centro Urbano | `S` / `R` / `H` |
| Aldeão ocioso | `.` |
| Grupos de controle | `Ctrl+1/2/3` salvar, `1/2/3` selecionar |
| Pausar / Cancelar ação | `Espaço` / `Esc` |
| **Mobile / Touch** | Toque: selecionar ou ordenar (mover/atacar/coletar) • Arrastar 1 dedo: mover câmera • Segurar + arrastar ou botão `⬚ Selecionar`: caixa de seleção • 2 dedos: pinça (zoom) e girar |

## Arquitetura Modular

- `scripts/fetch-rts-assets.mjs` — Script automatizado de download e ajuste de assets CC0/MIT.
- `src/data/` — Civilizações (`factions.js`), catálogo completo de Eras, construções, unidades e tecnologias (`catalog.js`).
- `src/engine/` — Loader assíncrono e recoloração por facção (`assetLoader.js`), Renderer WebGL 2 e câmera RTS (`renderer.js`), texturas PBR/folhagem (`textures.js`), shaders GLSL de água/terreno/vento/névoa (`shaders.js`).
- `src/render/` — Modelos 3D articulados, edifícios, ferramentas, carneiros e cavalos (`proceduralModels.js`).
- `src/world/` — Geração procedural de mapas, montanhas, recursos, cervos, carneiros, névoa de guerra e pathfinding A\* (`mapGenerator.js`).
- `src/sim/` — Simulação RTS completa, economia, combate, projéteis e serialização Save/Load (`rtsWorld.js`).
- `src/ai/` — Inteligência Artificial estratégica honesta (`rtsAI.js`).
- `src/audio/` — Motor Web Audio API procedural (`rtsAudio.js`).
- `src/ui/` — Interface comercial, ícones SVG (`icons.js`), minimapa interativo, tooltips e modais (`rtsUI.js`).
