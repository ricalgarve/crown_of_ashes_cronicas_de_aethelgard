# Preparação para Lançamento Steam — Crown of Ashes: Crônicas de Aethelgard

## Ficha Comercial da Loja (Store Page)
- **Título**: *Crown of Ashes: Crônicas de Aethelgard*
- **Gênero**: Estratégia em Tempo Real (RTS), Medieval, Base Building
- **Descrição Curta**: Comande uma das quatro grandes civilizações de Aethelgard através de cinco eras históricas. Construa cidadelas fortificadas, domine gargalos fluviais, comande formações militares e máquinas de cerco contra uma IA estratégica honesta.
- **Requisitos Mínimos Sugeridos**: Navegador/WebView Chromium ou Electron com suporte a WebGL 2, 4 GB RAM, GPU integrada moderna.

## Plano de Empacotamento e Integração Steamworks
1. **Desktop Wrapper**: Empacotar `/dist` via **Tauri** (binário leve <15 MB) ou **Electron** com `steamworks.js`.
2. **Steam Cloud Save**: Redirecionar `localStorage['crown_of_ashes_save_v1']` para a API `ISteamRemoteStorage`.
3. **Conquistas Steam**: Conectar ganchos de `world.gameOver`, `world.players[0].age`, `world.players[0].techs` e `world.players[0].stats` às conquistas (ex.: *Era Imperial*, *Demolidor de Fortalezas*, *Vitória Monumental*, *Mestre de Solária*).
4. **Multiplayer (Fase II)**: Implementar simulação determinística (fixed-timestep integer/fixed-point) sobre Steam Networking Sockets (lockstep P2P).
5. **Workshop**: Permitir exportar/importar JSONs de mapas artesanais e civilizações customizadas (arquitetura data-driven pronta em `src/data/`).

## Roteiro da Campanha Planejada (*Crônicas de Aethelgard*)
- **Ato I — O Cerco de Cinzafonte** (Valória): defesa do vau sul e reconstrução da ponte.
- **Ato II — Brasas do Norte** (Nordheim): unificação dos clãs nas florestas do norte.
- **Ato III — A Caravana Dourada** (Solária): escolta comercial e corrida tecnológica até a Era Imperial.
- **Ato IV — Coroa das Cinzas** (Ferroforte): cerco monumental final às cidadelas rivais.

## Diretório de Mídia Promocional
- Capturas de tela: `promo/screenshots/`
- Trailer conceitual interativo: integrado diretamente no menu inicial (**🎬 TRAILER CONCEITUAL**).
