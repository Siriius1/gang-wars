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
- Efeito do limite de 100 no equilíbrio: com todas cheias, as gangues de boneco forte (Vermelha) ficam muito à frente, porque o equilíbrio por "segundo de produção" deixa de valer. Medir na entrega 7. Alternativa a propor: limite por "peso" (Verde 100, Cinza 50, Roxa 33, Vermelha 25), que mantém a força total igual.
- Visual dos bonecos (o Leo gosta de capricho visual; no projeto das formigas pediu para melhorar o desenho várias vezes).

## Próximo passo

Entrega 1 (base do projeto) concluída (PR #1). Entrega 2 (motor) na branch `feat/engine`, entrega 3 (tela) na `feat/screen` e entrega 4 (seleção e ordens, mais o limite de 100) na `feat/selection`, cada uma partindo da anterior. Nenhuma foi enviada: o Leo vai mandar todas juntas para o Sirius revisar. Próxima: entrega 5 (IA das outras três gangues).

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
