# Passagem de bastão: de onde viemos e por onde começar

Nota escrita em 19/12/2026, no fim de uma conversa com o Leo que começou no projeto `colonia-formigas`. Resume tudo o que foi falado sobre o Gang Wars, para o próximo Claude continuar sem perder contexto. Atualize ou apague quando deixar de valer.

## Como a ideia surgiu

O Leo lembrou de um jogo de Flash antigo, de sites como Click Jogos e Ojogos, com quatro gangues coloridas brigando numa plataforma grande. Os bonecos eram selecionados em massa e mandados atacar, como no Age of Empires, e era todos contra todos. Não conseguimos identificar o jogo (uma busca na web não achou nada que batesse). Decidimos fazer **um jogo nosso inspirado na ideia**, com nome, visual e mapa próprios.

O que o Leo lembra do original, e que vale para o nosso:

- 4 gangues: **Verde, Cinza, Roxa e Vermelha**.
- Verde: menos vida e nasce mais rápido. Cinza: mais vida que o Verde e nasce um pouco mais devagar. Roxa: mais que o Cinza e mais devagar. Vermelha: a que tem mais vida e demora mais para nascer.
- As gangues diferem **só** em vida e tempo de nascer (no nosso jogo o dano também acompanha; veja abaixo).
- O jogador **escolhe a gangue** no começo.
- Os bonecos não caem da plataforma: eles **morrem** em combate.
- **Vence quem elimina os bonecos dos outros.**
- Projeto **só do Leo** (o Luiz participa só do `colonia-formigas`).

## Decisões tomadas com o Leo

### 1. Eliminação: base com vida (opção A)

Cada gangue tem uma **base** que cria bonecos sozinha. A base tem vida e pode ser atacada; destruída, **para de criar bonecos**. Uma gangue é eliminada quando não sobra nenhum boneco dela. Vence a última gangue com bonecos vivos.

Descartada: (B) um número limitado de reforços por gangue.

### 2. Equilíbrio: o dano acompanha a vida e o tempo de nascer

Se todos tivessem o mesmo dano, o Verde ganharia sempre: muitos bonecos batendo ao mesmo tempo vencem poucos fortes (lei quadrática de Lanchester). Para equilibrar, **vida e dano crescem na mesma proporção do tempo de nascer**. Assim, cada segundo de produção vale o mesmo em vida e em dano para todas as gangues, e a força de cada exército (proporcional a quantidade² × vida × dano) fica igual.

Números iniciais sugeridos (ponto de partida, não definitivos):

| Gangue   | Nasce a cada | Vida | Dano por segundo |
| -------- | ------------ | ---- | ---------------- |
| Verde    | 1,5 s        | 40   | 6                |
| Cinza    | 3,0 s        | 80   | 12               |
| Roxa     | 4,5 s        | 120  | 18               |
| Vermelha | 6,0 s        | 160  | 24               |

Na prática outros fatores pesam: espaço para cercar, dano desperdiçado em quem já morreu, a base. Por isso o equilíbrio final vem de um **teste automático em que as IAs jogam milhares de partidas entre si, sem tela**, mostrando a taxa de vitória de cada gangue. A meta é ficar perto de 25% para cada. Todos os números ficam num arquivo de configuração.

### 3. Nome

**Gang Wars** (Guerra de Gangues em inglês). Pasta: `C:\Estudos\gang-wars`.

### 4. Respostas do Leo (19/12/2026)

- **Idioma da tela:** português e inglês, e o jogador escolhe.
- **Mapa:** tamanho **G** (cerca de 5.400 × 5.400 px do mundo, umas 13 telas). Formato: **octógono** (confirmado). É convexo, então não precisa de pathfinding.
- **Limite de bonecos:** nenhum, por enquanto. Em 20/12/2026 o Leo pediu **100 por gangue** (`unit.maxPerGang`). Com a gangue cheia, o próximo boneco fica pronto esperando e nasce no passo em que alguém morrer.
- **Base:** vida alta, para aguentar um bom tempo de ataque, e **1 arqueiro** que a defende atirando de longe.
- **Combate:** só corpo a corpo e de curta distância, a murros (troca de socos). O arqueiro da base é a única exceção.

## Primeira versão (o mínimo jogável)

- Mapa: uma plataforma convexa de tamanho G (octógono) com as 4 bases perto dos cantos, sem obstáculos (pathfinding fica para depois).
- Bonecos nascem sozinhos no ritmo de cada gangue, com um limite por gangue para não pesar (decidido: 100 por gangue).
- Controles:
  - arrastar o mouse seleciona vários bonecos;
  - botão direito no chão move, e num inimigo (boneco ou base) ataca;
  - quem está parado ataca sozinho quem chegar perto.
- Combate corpo a corpo, com barra de vida nos bonecos e nas bases.
- IA simples para as 3 rivais: junta bonecos, escolhe um alvo (o mais fraco ou o mais perto), ataca e recua se estiver perdendo. As IAs também brigam entre si.
- Telas: escolha da gangue, partida e vitória ou derrota.

## Entregas, em ordem (PRs pequenos)

1. **Base do projeto:** `git init`, Vite + TS + Canvas, ESLint (com a regra que separa motor e tela), Prettier, Vitest, CI, README, `.gitignore` e modelo de PR. Usar `C:\Estudos\colonia-formigas` como referência. Criar o repositório no GitHub (`Siriius1/gang-wars`) só com autorização.
2. **Motor:** mundo, gangues, bases, nascimento, movimento e combate, com testes.
3. **Tela:** mapa, bonecos com as cores das gangues, barras de vida e loop de passo fixo.
4. **Seleção em massa e ordens com o mouse.**
5. **IA das gangues rivais.**
6. **Telas de escolha da gangue e de fim de partida.**
7. **Equilíbrio:** o teste das IAs jogando entre si, para ajustar os números.
8. **Publicar no GitHub Pages**, para qualquer um jogar no navegador (bom para o portfólio).

## Perguntas ainda abertas (decidir com o Leo quando chegar a hora)

- Números do arqueiro da base (alcance, dano, se pode morrer).
- A Vermelha ficou um pouco abaixo no teste de equilíbrio (15%). Dá para afinar mais, mas o resultado é muito sensível (veja a entrega 7).
- Visual dos bonecos (o Leo gosta de capricho visual; no projeto das formigas pediu para melhorar o desenho várias vezes).

## Próximo passo

Entregas 1 a 6 mescladas na `main` (PRs #1 a #7; o #5 foi mesclado por engano na `feat/selection` e substituído pelo #7). Entrega 7 (equilíbrio) na branch `feat/balance`. Próxima: entrega 8 (GitHub Pages).

Sobre o equilíbrio (entrega 7):

- `npm run balance -- --matches=256 --from=1 --set gangs.red.hp=100` roda partidas só de IAs em paralelo (worker threads, um por núcleo; o Vite carrega o TypeScript do motor com `runnerImport`, sem build) e mostra a taxa de vitória de cada gangue. A lógica fica em `src/sim/balance.ts` (testada); o script só divide e imprime.
- O que o teste mostrou, em ordem:
  1. Vida e dano proporcionais ao tempo de nascer (lei quadrática de Lanchester) davam Vermelha 91%. No corpo a corpo só a linha da frente alcança o inimigo, e o boneco forte sai na frente. O expoente que equilibra é 0,65: vida e dano = Verde × (tempo ÷ 1,5)^0,65.
  2. Com forças parecidas, as partidas empatavam (até 48 de 64 sem vencedor): ninguém derrubava base defendida. Resolvido com a **pressão do tempo** (aos 15 min, todas as bases começam a desmoronar e caem em 10 min; relógio e aviso no topo da tela) e com a **IA de cerco** (exige 40% mais força contra base de pé, entra em cerco que outra gangue já começou e mira no líder).
  3. Com as quatro IAs jogando igual, a menor vantagem decidia quase toda partida (de 0% a 60% com 5% de diferença nos números). Resolvido em parte com a **personalidade sorteada** de cada IA (ousadia, ganância, apego ao bairro, paciência e teimosia; faixas em `config.ts`).
  4. As gangues se movem em duplas diagonais (Verde e Vermelha contra Cinza e Roxa), porque cada uma é vizinha da dupla oposta.
- Números finais, em 256 partidas novas: Verde 27%, Cinza 27%, Roxa 30%, Vermelha 15%, sem empates, 16 min em média. Ainda muito sensível: 1,5% de mudança move 10 pontos.
- Os testes de regra usam `src/sim/testConfig.ts` (números redondos fixos e personalidade neutra), para ajuste de equilíbrio não quebrar teste.
- O limite de 100 bonecos não pesou: em partida normal ninguém chega a 100.

Sobre os menus (entrega 6):

- Menus em HTML/CSS por cima do canvas (`src/ui/menu.ts`), não desenhados no canvas: botões, foco e teclado vêm prontos. Textos entram com `textContent`, nunca `innerHTML`.
- Menu inicial: escolha da gangue (cartões com o boneco desenhado pelo mesmo código do jogo e barras de nascer, vida e soco), dificuldade, idioma, Jogar e Assistir as IAs. Atrás do menu roda uma partida só de IAs, com o mapa inteiro na tela (modo `showcase`).
- As escolhas ficam no `localStorage` (`src/ui/settings.ts`), conferidas campo a campo ao ler. `?lang` no endereço ainda força o idioma; `?watch` pula o menu.
- P pausa (e trocar de aba pausa sozinho). Na pausa: Continuar ou Sair para o menu.
- Fim: vitória, derrota ou resultado (quem assistiu), com tempo e tabela (classificação, nasceram, morreram). Se o jogador cai antes do fim, pode continuar assistindo.
- Dificuldade (`aiLevels` em `config.ts`): muda só o comportamento da IA (tempo de reação, ousadia, tamanho do grupo de reforço, teimosia para recuar e foco no jogador). No difícil a IA prefere atacar o jogador; no fácil, evita.
- `src/ui/match.ts` junta tudo de uma partida na tela; o app cria uma nova a cada Jogar e descarta a anterior com `dispose()`.

Sobre a IA (entrega 5):

- Fica em `src/sim/ai.ts`, no motor, e usa só as ordens do jogador (`moveUnits`, `attackMove`, `attack`). `src/sim/match.ts` roda uma partida inteira sem tela, só com IAs: é a base do teste de equilíbrio.
- Decide 1 vez por segundo, cada gangue num passo diferente. Prioridades: defender a base, recuar se a briga está perdida, manter o ataque, juntar e escolher alvo.
- Força de um grupo = vida total × dano total (Lanchester). O alvo preferido é o mais fraco e mais perto. Cada IA sorteia (com a semente) o quanto precisa de força para atacar, entre 0,9 e 1,3 da força do alvo.
- Reforços esperam no ponto de encontro e saem em grupos de 6. Sem isso, cada boneco novo atravessava o mapa sozinho e morria no caminho (fila indiana).
- Nova ordem `attackMove` (atacar andando): anda até o ponto, mas briga com quem encontrar. O jogador usa com **F + clique**. O padrão dos RTS é A + clique, mas o A já move a câmera (WASD).
- Uma dificuldade só (média). A escolha fica para a entrega 6. Todos os números da IA estão em `config.ts`, seção `ai`.
- `?watch` no endereço: a gangue do jogador também vira IA, e ele só assiste. O `?demo` saiu.
- **Equilíbrio (para a entrega 7):** em 8 partidas só de IAs, a Vermelha venceu 7. Não é o limite de 100 (ninguém chega a 100) nem a IA: numa briga pura com a mesma produção, 10 vermelhos vencem 40 verdes. No corpo a corpo, nem todos os bonecos de um bando grande conseguem bater ao mesmo tempo, então a lei quadrática não vale inteira e os bonecos fortes saem na frente.

Sobre a seleção e as ordens:

- Botão esquerdo: clique seleciona um boneco, arrastar seleciona vários; Shift soma (no clique, tira se já estava). Ctrl+A seleciona todos, Esc limpa.
- Botão direito: ataca o inimigo (boneco ou base) sob o cursor, senão anda até o ponto. Vale também no minimapa. O cursor vira mira sobre um inimigo.
- A lógica fica em `src/ui/selection.ts`, sem navegador (testada). O `orderInput.ts` só traduz mouse e teclado em ações, e o `app.ts` aplica uma vez por quadro.
- A folga do clique é de 6 px de tela convertidos para o mundo, então acertar um boneco é igualmente fácil com qualquer zoom.
- No `?demo`, a gangue do jogador não é mais movida pela demo.

Sobre a tela:

- Endereço aceita `?seed=123` (repetir partida), `?lang=en` e `?demo`. O `?demo` faz as gangues correrem para o centro de tempos em tempos e é provisório: sai quando a IA (entrega 5) chegar.
- Câmera: WASD/setas, mouse na borda, roda (zoom no cursor), botão do meio arrasta, clique no minimapa, H volta para a base.
- Abaixo de zoom 0,45, os bonecos viram bolinhas (mais leve e legível de longe).

O que o motor já decidiu e a tela precisa saber:

- Estado em `src/sim/types.ts`. A tela lê `world.units`, `world.bases` e `world.events` (flechas, socos e mortes, para animar) e chama `step(world)` 60 vezes por segundo.
- Ordens em `src/sim/commands.ts`: `moveUnits` e `attack`.
- Os bonecos contornam as bases pela quina mais curta. As bases são os únicos obstáculos, então isso basta, sem pathfinding.
- Desempenho medido: 2.000 bonecos levam de 3,5 a 6 ms por passo.

## Dicas de ambiente (aprendidas no projeto das formigas)

- Windows, com VS Code. Os terminais disponíveis são PowerShell e Git Bash. O Node instalado é recente (o projeto das formigas pede 22 ou mais).
- Se o `npm test` falhar com `Cannot read properties of undefined (reading 'config')`, o terminal está em `c:\...` com a letra minúscula. Rode a partir de `C:\...` com a letra maiúscula. Não é erro no código.
- Para conferir a tela sem o Leo, funcionou abrir o Chrome headless (`C:\Program Files\Google\Chrome\Application\chrome.exe`) com `--remote-debugging-port` e controlá-lo pelo protocolo DevTools (CDP) num script Node: clicar, arrastar com `Input.dispatchMouseEvent` e tirar prints com `Page.captureScreenshot`, inclusive ampliados (`clip` com `scale`) e simulando telas com zoom (`Emulation.setDeviceMetricsOverride` com `deviceScaleFactor`). Feche o Chrome e o servidor que você abrir.
- Canvas: use `devicePixelRatio` para ficar nítido em telas com zoom do Windows, converta a posição do mouse com `getBoundingClientRect` (o canvas pode aparecer encolhido) e desenhe uma vez numa imagem guardada aquilo que se repete (sprites).
