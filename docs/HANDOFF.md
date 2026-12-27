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
9. **Arte dos bonecos:** uma imagem por gangue, animada pelo código.
10. **Loja:** moedas por boneco e por base derrubada, melhorias para a gangue inteira, IA comprando. Limite de bonecos sobe para 150. Depois, ajuste fino do equilíbrio (#14).
11. **Ajustes rápidos:** botão de tela cheia, foto nova do README, GitHub Actions nas versões com Node 24.
12. **Visual das bases e da loja:** bases bonitas de verdade, logo de cada gangue e loja caprichada, com imagem de cada item.
13. **Cidade no motor:** o mapa vira um bairro inspirado em Tóquio (ruas, vielas, praças, parques e prédios). Os bonecos só andam pelas ruas; as bases ficam em praças.
14. **Arte da cidade:** prédios pintados no ChatGPT, no estilo das bases, e efeitos (semáforos e postes). Os prédios já têm id, para a interação que vem depois.
15. **Visual novo:** bonecos com esqueleto, golpes, nocaute, cidade viva, loja e menu refeitos.
16. **Virada dos bonecos** em 8 direções, com arte de frente e de costas.
17. **Som e grupos com teclas.**
18. **Mapa, bonecos e prédios maiores**, com novo equilíbrio.
19. **Prédios para conquistar:** começa só pelo fliperama, no centro, à mesma distância das quatro bases.
20. **Cenas:** câmera lenta no golpe final, destruição da base e combo no último membro da gangue.
21. **Modo "às escuras"**, dia, noite e chuva, e pichação.
22. **Tutorial, conquistas e recordes** (salvos no navegador).

## Perguntas ainda abertas (decidir com o Leo quando chegar a hora)

- Números do arqueiro da base (alcance, dano, se pode morrer).

## Próximo passo

Entregas 1 a 22 mescladas na `main` (as últimas: #24, cidade maior, fliperama, às escuras, cenas, som, conquistas e tutorial, e #25, ruínas e fluidez), mais as correções do Sirius (#26) e o aviso de ataque com o gráfico do fim (#27).

Revisão do Sirius e onda de cores no menu, branch `fix/sirius-review-and-rgb-crests` (os cinco pontos dele nos PRs #35, #36 e #37):

- **Porta da sala** (`door.ts`): a vaga é reservada antes de esperar a conexão, e a conta é de ligados mais quem está entrando. Antes, várias pessoas ao mesmo tempo passavam todas; quem sobrava conectava e era desligado. Agora recebe "sala cheia".
- **Turnos adiantados** (`lockstep.ts`, `room.ts`): ninguém que joga direito passa de 3 turnos na frente dos outros, porque espera por todos. Além de 20 (`MAX_AHEAD`), o pacote é ignorado, e o dono tira a pessoa da partida. Só ignorar não bastava: os outros esperariam para sempre pelo turno jogado fora. Pelo mesmo motivo, quem pula um turno, nem que seja um só, sai na hora: a conexão entrega em ordem, e o que faltou não chega mais. Repetido é só ignorado (branch `fix/expel-on-turn-gap`, segunda revisão do Sirius).
- **Sorteio** (`draft.ts`): mais de quatro pessoas é erro na hora, e não uma partida estranha.
- **Migração das cores** toda em `classes.ts`, com testes de dados pela metade.
- **Partida de quatro** (`party.test.ts`): confere também cores distintas e o mesmo mapa de cor e classe em todos, antes e depois das saídas.
- **Onda de cores** (ideia do Leo, como teclado RGB): as quatro cores passam de um brasão para o outro. É uma máscara de CSS que corre por cima do brasão de ouro, sem JavaScript por quadro. O atraso sai do relógio da página, para a onda não recomeçar quando um clique redesenha o menu. Quem pede menos movimento no sistema vê só o ouro.
- **Equilíbrio acertado pelo sorteio livre** (`npm run balance -- --mix --matches=256`), que é como se joga. Normal: Serpente 26%, Lobo 24%, Touro 24% e Dragão 26% (era 28%, 20%, 21% e 30%). Erro de uns 3 pontos.
- **Às escuras, um método melhor.** Rodadas de 256 partidas têm 3 pontos de erro, e acertar por elas é correr atrás do acaso. Em 526 partidas, cada classe usou vida e soco até 1,5% para mais ou para menos; com outras 1024 de números fixos, uma conta (logit) mostra quanto cada classe reage: 1% nos dois números vale uns 5 pontos de vitória. O ponto de equilíbrio sai com cerca de 1 ponto de erro. Confirmado com os números finais em 512 partidas novas: Serpente 25%, Lobo 28%, Touro 22% e Dragão 23% (era 25%, 29%, 16% e 25% no PR #38), com erro de uns 2 pontos; 6 delas chegaram a 1 hora sem vencedor. Refeita com essas partidas, a conta pede menos de 0,2% de mudança em cada classe, menor que o erro dela, e por isso os números ficaram.

Classes no lugar das cores, branch `feat/classes` (ideia do Leo: escolher os números, e não a cor; várias pessoas podem querer a mesma):

- **Classe e cor são coisas separadas.** `ClassId` (`snake`, `wolf`, `bull`, `dragon`: Serpente, Lobo, Touro e Dragão) são os números; `GangId` (a cor) é o uniforme, a base e o canto do mapa. Cada mundo diz quem é o quê em `World.classes`, e o motor lê os números com `statsOf(world, gang)`.
- **O sorteio** (`src/sim/draft.ts`): cada cor tem 25% de chance para qualquer um. As pessoas escolhem a classe delas; a de cada computador sai de um sorteio entre as quatro, e qualquer uma pode repetir. Sai da semente, então no online cada navegador chega ao mesmo resultado, e a rede só leva a classe de cada um. Na primeira versão (PR #37) o computador ficava com as que sobravam; o Leo jogou, viu sempre as quatro em campo e preferiu o sorteio livre (branch `feat/random-computer-classes`).
- **Nada do que foi ganho se perdeu** (`src/ui/classes.ts`): vitórias, conquistas, visuais e preferências guardados pela cor passam para a classe que tinha aqueles números (Verde → Serpente, Cinza → Lobo, Roxa → Touro, Vermelha → Dragão).
- **Arte:** a chama da Vermelha virou dragão no brasão, no mural, na medalha e nos três visuais; o lendário da Serpente virou uma naja, para não haver dois dragões. Cada bicho foi feito uma vez no ChatGPT e pintado nas quatro cores por script (só a tinta da gangue muda; pele, ouro e olhos ficam). Descartado pintar na hora, no navegador: prenderia a tela no começo da partida.
- **Antes da partida o destaque é o ouro**, porque ninguém tem cor ainda; o brasão da classe escolhida passa pelas quatro. A partida abre com uma faixa (`intro.ts`) que diz a cor sorteada e quem são os outros. Ela some sozinha e não segura o mouse.
- **O chão continua guardado de uma partida para a outra.** Só os murais mudam de bicho, e só o quadrado de cada um é repintado (`setClasses` em `cityArt.ts`).
- **Equilíbrio medido de novo.** Antes cada classe morava sempre no mesmo canto do mapa e tinha os mesmos vizinhos; com a cor sorteada isso mudou, e os números antigos passaram a dar 18%, 34%, 31% e 17% (Serpente, Lobo, Touro, Dragão). Reajustados, em 256 partidas de confirmação: 21%, 27%, 29% e 23%, e as cores ficaram entre 23% e 28%. Com classes repetidas (todas as combinações, 315 partidas): 28%, 23%, 21% e 28%. Com o sorteio livre do computador (`--mix`, que agora repete as chances do jogo, 256 partidas): 28%, 20%, 21% e 30%. Os extremos vão um pouco melhor quando há repetição; se for reajustar, é por essa medida.
- **O modo às escuras tem a própria tabela**, e nele o Dragão tinha caído para 7%. Reajustado, em 256 partidas: 28%, 26%, 19% e 25%. O Touro é o mais fraco ali; a margem de erro de cada medida é de uns 3 pontos.

Convite por um link só, branch `feat/one-link-invite` (o Leo estranhou o passo 2, colar a resposta de cada amigo):

- **Um link curto para a sala inteira** (`…/#sala=` e 12 letras): quem abrir entra sozinho, e quem caiu volta por ele. Antes era um convite por pessoa, e cada uma mandava uma resposta de volta. A parte depois do `#` não sai do navegador, então nem o GitHub Pages a vê.
- **O correio** (`src/net/postbox.ts`, `mqtt.ts`): para dois navegadores se ligarem, cada um precisa de um texto do outro. Agora quem leva são dois serviços públicos e gratuitos de mensagens (MQTT: EMQX e Mosquitto), ao mesmo tempo; basta um funcionar. São dois recados por pessoa. Depois disso a partida é direta, como antes.
- **Tudo trancado** (`src/net/seal.ts`): nesses serviços qualquer um pode espiar, e os recados levam o endereço de internet dos jogadores. Do segredo do link saem o nome da sala (SHA-256) e a chave (AES-GCM). Sem o link, não dá para ler nem se passar pela sala.
- **Reserva:** esses serviços existem para estudo e testes, sem garantia. Se nenhum responder em 8 s, a tela troca sozinha para o convite por código, que não depende de ninguém. Se o jogo crescer, o certo é ter um correio próprio: só `postbox.ts` muda.
- **Descartados:** o servidor público do PeerJS (encerra a conexão de quem não usa a biblioteca dele) e a biblioteca `mqtt` (o que usamos são cinco pacotes, em um arquivo pequeno e testado).
- **Corrigido junto:** se a primeira mensagem do dono chegasse antes de a tela do convidado ficar pronta, ela travava. Já existia na versão anterior.
- **Prova:** testes de cada peça, com serviços e rede de mentira, e quatro Chromes com os serviços de verdade abrindo o mesmo link. **Falta testar** entre casas diferentes e no Firefox. O limite das redes que bloqueiam (empresa, 4G) continua o mesmo.

Online para até 4 pessoas, branch `feat/online-four` (o computador joga com as gangues que sobrarem). O que mudou em cima da versão para dois, descrita logo abaixo:

- **Sala em estrela** (`src/net/room.ts`): cada convidado só se liga a quem criou a sala, que repassa as ordens de um para os outros. Descartado ligar todos com todos: seriam até 6 conexões, cada uma com convite e resposta.
- **Quem sai, sai no mesmo turno para todos.** O dono sabe qual foi a última ordem de quem saiu e anuncia o turno seguinte como o da troca. Todos criam a IA nesse turno, e o sorteio dela sai igual. Se cada um decidisse sozinho, as partidas se separariam.
- **O dono pode voltar para a sala** (por exemplo, eliminado) e os outros continuam jogando: a aba dele segue repassando. Se ele fecha a página, a conexão de todos cai, e cada um termina contra o computador.
- **Ordem em 0,3 s com 3 ou 4 pessoas** (`delayFor`), e em 0,2 s com duas: de um convidado para outro o caminho é o dobro.
- **Mundo diferente:** a medida é o mundo do dono. Quem difere dele segue sozinho, e os outros continuam.
- **Queda da conexão** (`src/net/heartbeat.ts`): cada lado manda um sinal por segundo; 12 sem ouvir nada, desliga. Conta sinais, e não o relógio, para um computador que travou não culpar os outros ao voltar.
- **Convites (hoje, a reserva por código):** cada um serve para uma pessoa e leva um número, que volta na resposta. Assim dá para mandar os três de uma vez e colar as respostas em qualquer ordem.
- **Gangues:** até a chegada das classes, cada pessoa ocupava uma cor. Hoje a classe pode repetir e trocar é livre.
- **Prova** (`src/net/party.test.ts`): quatro computadores completos, com rede ruim, um convidado caindo e o dono saindo no meio. Na tela, quatro Chromes no mesmo computador. **Falta testar** entre casas diferentes e no Firefox.

Jogar com um amigo, branch `feat/multiplayer` (dois jogadores e duas IAs, todos contra todos):

- **Lockstep** (`src/net/lockstep.ts`): os dois computadores rodam a mesma simulação e trocam só as ordens. A ordem vale 0,2 s depois do clique, que é o tempo para ela chegar ao outro lado; se a rede atrasa mais, a partida espera. Descartado mandar a posição dos bonecos: são até 600, várias vezes por segundo.
- **Motor igual em qualquer navegador** (`src/sim/math.ts`): `Math.hypot` e `Math.pow` podem diferir na última casa de um navegador para outro, e isso separaria as partidas. O ESLint barra essas funções no motor. A cada segundo os dois lados comparam um resumo do mundo (`checksum.ts`); se der diferente, o jogo avisa e cada um segue sozinho.
- **Ordens são dados** (`src/sim/orders.ts`): clique e compra viram um objeto, e `applyOrder` executa. Serve também de base para um replay.
- **Sem servidor nosso** (`src/net/link.ts`): conexão direta entre os navegadores (WebRTC). O convite e a resposta são textos que os próprios jogadores trocam. Só é usado um servidor STUN público do Google, que diz a cada um o próprio endereço na internet. **Limite conhecido:** algumas redes (empresa, 4G) não deixam fechar a conexão; resolver isso pede um servidor de repasse (TURN), que é pago.
- **Convite curto** (`src/net/code.ts`): o texto que o navegador gera é quase todo igual em qualquer conexão, então o código leva só as chaves e os endereços, em bytes, e o outro lado remonta o resto. O link caiu de uns 790 para uns 200 caracteres. Na tela, ele fica escondido atrás do botão Copiar convite. Um código ainda menor, do tipo "GANG-4821", exigiria um serviço de fora para guardar os endereços.
- **Tudo o que chega é conferido** (`src/net/protocol.ts`), e uma ordem só mexe nos bonecos de quem a mandou. Não há proteção contra trapaça de quem altera o próprio jogo (por exemplo, ver tudo às escuras): é um modo para jogar com amigos.
- **Regras do modo:** não pausa, câmera lenta só no fim, não conta para conquistas nem visuais (seria fácil combinar vitórias). Se o amigo sai ou some por 12 s, o computador assume a gangue dele.
- **Falta testar:** dois computadores em redes diferentes, e Chrome contra Firefox. Até aqui foram dois Chromes na mesma máquina e uma simulação de 8 minutos com rede ruim.

Visuais por conquista, branch `feat/trophy-looks` (ideia do Leo: prêmio para quem joga muito, no tema de cada gangue; só tela, nada muda no motor):

- **Três por gangue** (`looks.ts`): a faixa sai com 15 partidas jogadas até o fim, com qualquer gangue; a máscara, com 5 vitórias da gangue; o lendário, com 3 vitórias dela no Difícil. São só aparência, então o equilíbrio não muda. As vitórias no Difícil passaram a ser contadas aqui; as de antes não têm como ser recuperadas.
- **Na cabeça**, porque é a parte do corpo que a loja não veste. Descartadas capa e bandeira: com 150 bonecos, voltariam a poluir o mapa.
- **Arte** (`assets/fighters/*-looks.webp`): 3 linhas (visuais) por 5 colunas (vistas), feitas em cima das cabeças que já existiam, no mesmo lugar, então todas prendem no pescoço pelo mesmo ponto. Cada folha só é baixada quando alguém usa um visual daquela gangue.
- **Armário** (`wardrobe.ts`): botão Visuais no menu. O que falta aparece apagado, com a conta de quanto falta. Só o jogador usa; os rivais ficam de cabeça comum.

Mapa mais limpo, branch `feat/calmer-map` (um amigo do Leo testou e achou o mapa poluído e o som da ordem repetitivo):

- **Hierarquia** (`src/ui/calm.ts`): o cenário tem menos cor e contraste que os bonecos, as bases e o fliperama. A arte é acalmada uma vez, ao entrar no cache; não custa nada por quadro. Arte nova de cenário passa por ali sozinha; para mais ou menos cor, mexa nas constantes `CALM_*`.
- **Enfeites**: de 1.795 para 797, sem árvore nem poste colados nos cruzamentos das avenidas. Luzes, letreiros, grafites e pétalas mais fracos (menos o letreiro do fliperama, que é objetivo da partida e fica aceso); contorno do boneco mais grosso.
- **Som da ordem**: um toque curto e baixo. `Gate.first` deixa soar só o primeiro de uma sequência de cliques (volta depois de 1,5 s sem ordens).

Aviso de ataque e gráfico do fim, branch `feat/base-alarm-and-chart` (só tela, nada muda no motor):

- **Aviso** (`alarm.ts`): já havia um anel no minimapa e um toque de alarme, mas nada dizia quem ataca nem com quantos. Agora uma faixa mostra isso e quanto resta da base, e um clarão na beirada aponta para o lado dela. Só aparece com a base fora da tela. Clicar na faixa, ou apertar H, leva até lá.
- **Gráfico** (`history.ts`, `chart.ts`): a força das quatro gangues do começo ao fim, com o momento em que cada base caiu. A força é medida em bonecos verdes (1 vermelho vale 4), porque contar cabeças faria a Verde parecer sempre na frente. Verde e vermelho se confundem para quem é daltônico, então cada linha leva o escudo da gangue. Descartada uma biblioteca de gráficos: seriam centenas de kB para quatro linhas.

Revisão do Sirius no PR #24, branch `fix/blackout-and-base-credit`:

- **Às escuras, a perseguição usa o último lugar visto.** A ordem de atacar guarda onde a gangue viu o alvo (`seen`). Antes, quando ele sumia, o boneco ia até a posição atual dele, até 40 px além do que tinha visto. A conferência continua a cada 1/3 de segundo: fazer a cada passo custaria caro, e nesse tempo o alvo anda no máximo uns 40 px.
- **Base fora de vista aparece inteira e parada.** O lugar das quatro bases continua visível de propósito: é fixo, e o computador também conhece. O que vazava era o estrago (fogo e rachaduras, bem fracos sob o véu). Também passou a valer enxergar qualquer pedaço da base, e não só o centro: quem socava pela quina não via a barra de vida.
- **Quem derrubou a base vem no evento** (`baseDestroyed.by`), e é `null` se foi a pressão do tempo. A cena e a medalha de derrubar as três bases olhavam o último soco, que podia ter sido minutos antes, e davam o crédito errado. As moedas já estavam certas.
- **Equilíbrio às escuras refeito** com os mesmos números, porque a perseguição mudou: Verde 25,4%, Cinza 23,2%, Roxa 25,8% e Vermelha 24,8% em 512 partidas (sementes 80001+). Não precisou de ajuste. Quatro partidas passaram do limite de tempo sem vencedor (antes, duas). O modo normal não muda.

Ruínas e fluidez, branch `feat/gang-ruins` (#25):

- **Cada base tem a própria ruína** (`ruinArt.ts`, `assets/ruins/`). Antes, as quatro viravam o mesmo monte de entulho, sem relação com o que estava ali. Agora a pintura é a mesma base, destruída, no mesmo enquadramento da inteira, então ela continua encaixada no lote. Fuligem e pedaços espalhados na praça ligam a ruína ao chão, e o letreiro caído, a brasa e a fumaça são de cada gangue. Os muros do lote não caem na animação: só o prédio.
- **De onde vinham as engasgadas**, medido quadro a quadro no Chrome: a placa de vídeo prepara cada tipo de desenho na primeira vez que ele aparece (100 a 185 ms), a música era composta na mesma linha que desenha o jogo, as imagens só eram decodificadas na hora de aparecer, e o chão da cidade era repintado a cada partida.
- **O que mudou:** um ensaio atrás do menu desenha uma vez cada coisa pesada (`rehearsal.ts`); a música e os sons são compostos em outra linha, num Web Worker (`audio/composer.ts`); as imagens chegam já decodificadas (`bitmap.ts`); o chão pintado é aproveitado de uma partida para a outra, e pinta um pedaço por quadro. Começo da partida: de até 446 ms parado para no máximo 18 ms. Queda de base: de 118 ms para uns 30 ms.
- **Descartado:** pintar os quadros dos bonecos com antecedência. Era a primeira suspeita, mas a medição mostrou que quase não pesavam.
- **Motor mais rápido** (`grid.ts`, `world.ts`): a busca de inimigos descarta cedo quem está longe e não cria listas à toa. As regras não mudaram: duas partidas com a mesma semente terminam com o mesmo vencedor e no mesmo instante de antes.
- **Equilíbrio refeito** nos dois modos, sempre com sementes novas (vida / dano por segundo):

  | Modo       | Verde         | Cinza         | Roxa          | Vermelha        | Partidas | Resultado (V/C/R/Vm)      |
  | ---------- | ------------- | ------------- | ------------- | --------------- | -------- | ------------------------- |
  | Normal     | 41,8 / 6,31   | 61,3 / 9,245  | 78,6 / 11,79  | 101,2 / 15,28   | 768      | 27,3 / 24,3 / 26,4 / 21,6 |
  | Normal     | 41,55 / 6,272 | 61,4 / 9,26   | 78,5 / 11,775 | 101,9 / 15,385  | 512      | 19,3 / 27,9 / 26,8 / 25,2 |
  | Normal     | 41,7 / 6,296  | 61,25 / 9,238 | 78,5 / 11,773 | 101,65 / 15,348 | 768      | 24,5 / 22,8 / 25,9 / 26,6 |
  | Às escuras | 42 / 6,34     | 61,7 / 9,305  | 80 / 12       | 99,7 / 15,06    | 256      | 32,0 / 24,6 / 23,4 / 19,1 |
  | Às escuras | 41,9 / 6,324  | 61,57 / 9,285 | 80,12 / 12,02 | 99,98 / 15,102  | 512      | 24,0 / 26,8 / 23,2 / 25,6 |

  Ficou a última linha de cada modo. Uma confirmação do modo normal, com mais 512 partidas e outras sementes, deu 21,1 / 25,2 / 28,5 / 25,0. Somando as duas rodadas, em 1280 partidas: **Verde 23,1%, Cinza 23,8%, Roxa 27,0%, Vermelha 25,9%**, com 1,2 ponto de margem de erro para cada (às escuras, 1,9). Diferenças desse tamanho já se confundem com sorte, então apertar mais exigiria milhares de partidas por tentativa. Os números novos vieram de uma conta que junta todas as rodadas anteriores e estima quanto a força de cada gangue muda a chance de vitória, em vez de ajustar uma de cada vez no olho.

Defesa e colisão da base, branch `fix/base-defense-and-collision`:

- **A IA não volta inteira por causa de um inimigo.** Antes, qualquer inimigo a menos de 550 px da base chamava o exército todo de volta, então um boneco sozinho travava o ataque de uma gangue. Agora a IA compara força: quem está em casa defende com sobra (`homeDefense` 4), e do exército que está longe volta só o que faltar para vencer com folga pequena (`awayDefense` 1,2).
- **Clicar na própria base não faz ninguém girar em volta dela:** o destino vai para fora da parede.
- **Ninguém pisa na pintura:** a base passou de 250 para 350 de lado, o lote inteiro da pintura. Arqueiro (345 → 395) e primeiros socorros (495 → 545) cresceram junto, para alcançar a mesma distância além da parede.
- **Equilíbrio:** as três correções mexeram nele (com os números antigos, Verde 19%, Cinza 39%, Roxa 25% e Vermelha 17% em 128 partidas). Rodadas com sementes novas (5001+), vida / dano por segundo:

  | Verde         | Cinza         | Roxa        | Vermelha       | Partidas | Resultado (V/C/R/Vm)      |
  | ------------- | ------------- | ----------- | -------------- | -------- | ------------------------- |
  | 45,95 / 6,942 | 62,1 / 9,37   | 78,0 / 11,7 | 98,24 / 14,835 | 1536     | 21,5 / 27,0 / 26,2 / 25,2 |
  | 46,27 / 6,991 | 61,73 / 9,314 | igual       | igual          | 1024     | 21,2 / 29,0 / 24,8 / 24,9 |
  | 46,64 / 7,047 | 61,28 / 9,246 | igual       | igual          | 1024     | 20,5 / 22,9 / 28,5 / 27,9 |

  Ficou a primeira linha, a que chega mais perto de 25% para todas. A Verde não ganha mais quando fica mais forte (1,5% a mais de vida e dano não mudou nada), então o próximo ajuste dela não deve ser por aí: olhar o limite de 150 bonecos e contra quem a IA dela briga primeiro. O mapa maior vai exigir refazer o equilíbrio de qualquer jeito.

Entregas 16 a 22 (pedidos do Leo de 23/12/2026), empilhadas numa sequência de branches que termina em `feat/tutorial`:

- **Virada dos bonecos** (`heading.ts`, `fighter.ts`): 8 direções, com arte pintada de frente e de costas, passo que acompanha a velocidade e inércia ao parar. A folha de quadros tem um teto fixo de páginas na memória: passou do teto, a menos usada sai.
- **Som** (`src/ui/audio/`): tudo gerado por código, sem arquivo de áudio nenhum, então não há licença para cuidar nem download. Volumes de fábrica baixos, a pedido do Leo. Muitos socos juntos não viram barulho: cada som tem um intervalo mínimo e há um teto de vozes.
- **Grupos:** Ctrl+1 a 9 guarda, 1 a 9 chama, duas vezes leva a câmera.
- **Mapa maior:** 5400 → 6800 px, com bonecos, bases, alcances e velocidade cerca de 20% a 25% maiores, para tudo crescer junto e a partida não ficar mais lenta. No centro, uma praça no lugar do cruzamento.
- **Fliperama** (`src/sim/arcade.ts`): o prédio do centro, à mesma distância das quatro bases (há teste para isso). Quem fica sozinho em volta por 12 s toma conta e ganha 5 moedas a cada 10 s. Rende moeda, e não bonecos ou dano, porque a moeda ainda passa pela loja: quem domina o centro precisa escolher o que fazer com a vantagem. A força da conquista é medida em segundos de produção, para 4 verdes e 1 vermelho tomarem no mesmo tempo. A IA manda no máximo 40% do exército.
- **Cenas** (`cinema.ts`, `cinemaArt.ts`): um combo quando cai o último boneco de uma gangue, e a base desmoronando em câmera lenta. O combo congela o motor e a queda da base só o deixa mais devagar; **a cena nunca muda o resultado**, e dá para pular. Só aparece se for com o jogador ou se for o fim.
- **Às escuras** (`src/sim/vision.ts`): cada gangue só vê perto dos próprios bonecos. Vale **para as IAs também**: elas decidem com o que veem ou lembram. Seria fácil só escurecer a tela, mas aí as rivais estariam trapaceando.
- **Dia, noite, chuva e murais** (`atmosphere.ts`, `graffiti.ts`): só desenho, função da semente e do tempo. A chuva desenhada gota a gota custava 78 ms por quadro; virou uma textura pronta que se repete, e caiu para uns 6 ms.
- **Conquistas e recordes** (`records.ts`, `trophies.ts`): 16 medalhas, guardadas no `localStorage`, sem conta. O que vem do navegador é conferido campo a campo.
- **Tutorial** (`src/sim/training.ts`, `lessons.ts`, `coach.ts`, `guideArt.ts`): 11 lições na cidade de verdade, com os rivais parados. Cada uma pede uma coisa só e espera o jogador fazer. Usa o mesmo motor, com outra configuração, para não existir uma segunda versão das regras. Os testes jogam as lições de rua com as quatro gangues.

**Equilíbrio** com o mapa maior e o fliperama, antes do reajuste contado acima (vida / dano por segundo; os números antigos davam 40% de vitórias à Verde):

| Verde        | Cinza        | Roxa         | Vermelha      | Partidas | Resultado (V/C/R/Vm)      |
| ------------ | ------------ | ------------ | ------------- | -------- | ------------------------- |
| 45,95 / 6,94 | 62,1 / 9,37  | 78,0 / 11,70 | 98,24 / 14,84 | 192      | 39,6 / 19,3 / 18,2 / 21,9 |
| 42,0 / 6,34  | 62,7 / 9,46  | 78,8 / 11,82 | 98,24 / 14,84 | 192      | 22,4 / 35,9 / 23,4 / 18,2 |
| 42,2 / 6,37  | 60,6 / 9,14  | 78,6 / 11,79 | 100,0 / 15,10 | 192      | 31,8 / 24,5 / 22,4 / 21,4 |
| 41,9 / 6,33  | 60,8 / 9,17  | 78,8 / 11,82 | 100,5 / 15,17 | 384      | 32,0 / 19,5 / 27,1 / 21,1 |
| 41,8 / 6,31  | 61,3 / 9,245 | 78,6 / 11,79 | 101,2 / 15,28 | 768      | 27,3 / 24,3 / 26,4 / 21,6 |

Ficou a última. Aprendizado: a Verde responde mais à força da Cinza do que à própria. Com 192 partidas, o erro é de uns 3 pontos para cada lado; não vale ajustar por diferença menor que isso.

**Equilíbrio às escuras**, também antes do reajuste: o modo tem a própria tabela de vida e dano (`blackoutConfig` em `vision.ts`). Com os números do modo normal, a Vermelha vencia 47% e a Roxa 6% (96 partidas). Com a tabela, em 256 partidas: Verde 32,0%, Cinza 24,6%, Roxa 23,4%, Vermelha 19,1%, com 16 minutos em média. Para medir de novo, passe `--set vision.unit=260 --set vision.base=490` e os números da tabela no `npm run balance`.

O teste também achou um defeito: 7% das partidas às escuras não acabavam (18 em 256). A IA procurava os escondidos trocando de destino a cada 25 s, menos do que leva para atravessar a cidade, e um dos pontos caía dentro do fliperama. Agora ela só muda de ponto depois de ver o atual; sobraram 2 em 256 que passam de uma hora.

O que vem depois, já combinado: o modo online começou em 24/12/2026, a pedido do Leo, sem servidor (ver `feat/multiplayer`). Mexer nos prédios vem depois, ele avisa quando. As ideias de estratégia (chefe da gangue, golpe especial, eventos da cidade, recuar e patrulhar) estão **paradas a pedido do Leo**.

Visual novo (entrega 15), branch `feat/visual-overhaul`:

- **Bonecos** (`fighter.ts`, `pose.ts`): um esqueleto com peças pintadas (cabeça, tronco, braços, pernas) no lugar da imagem única. Cada pose vira ângulo de junta, então o cotovelo dobra no soco e o joelho na corrida. Descartado: folha de quadros pintada quadro a quadro, porque a IA de imagem não mantém o mesmo boneco de um quadro para o outro, e cada roupa multiplicaria os quadros.
- **Desempenho:** desenhar o esqueleto de 600 bonecos por quadro seria caro. Cada quadro de cada movimento é pintado uma vez numa folha, por gangue, roupa e zoom, e na tela o boneco é um desenho só. O anel da gangue vai no próprio quadro. Medido com 600 bonecos na tela: 51 a 57 quadros por segundo; com 300, 83; numa partida normal, mais de 100.
- **Golpes e nocaute** (`effects.ts`, `effectsArt.ts`): sequência de quatro golpes que termina em chute, faíscas no ponto do impacto, queda com estrelas, tremor de câmera quando uma base cai (desligado se o sistema pede menos movimento). Tudo é função do tempo da partida, então a pausa congela tudo, e o motor não sabe de nada disso.
- **Cidade** (`cityDecor.ts`, `signs.ts`): árvores, postes, bancos, máquinas de bebida, barcos, pássaros, nuvens e pétalas, e letreiros de LED nos telões. Enfeite na frente de boneco fica transparente. São só desenho: não atrapalham o caminho.
- **Loja:** ícones pintados e um manequim que prova o item ao passar o mouse.
- **Menu:** arte de abertura no lugar da partida que rodava atrás, que gastava processador à toa e disputava atenção com os botões.
- **Câmera:** o zoom inicial depende da altura da tela, para o boneco não começar minúsculo em monitor grande.
- Artes geradas no ChatGPT do Leo; o logo é um SVG feito à mão.
- Conhecido, e já existia: grupos grandes atacando a mesma parede da base se amontoam.

Entregas 1 a 10 mescladas na `main`, mais as correções da câmera na borda (#11), da pausa no Esc com a partida seguindo em segundo plano (#12) e o ajuste fino do equilíbrio (#14). O jogo está no ar em https://siriius1.github.io/gang-wars/ (todo push na `main` publica, depois do CI). Entrega 11 (ajustes rápidos) na branch `chore/quick-wins`.

Base do tamanho do bairro (pedido do Leo), branch `fix/base-size`:

- Na cidade, a base de 160 parecia pequena perto dos prédios, que ocupam o quarteirão inteiro. Agora tem 250 de lado **no motor** (não só no desenho): se só a pintura crescesse, os bonecos andariam por cima do prédio pintado. A pintura, os efeitos, o arqueiro, as portas e o caminho de quem sai pela porta crescem na mesma proporção (`ART_BASE` em `baseArt.ts`).
- A base foi para o meio da praça (`baseOffset` 0,31 → 0,30556, ou 1650 px do centro); antes ficava 24 px fora, o que apareceria com a base maior.
- O arqueiro e o primeiros socorros medem do centro da base, então cresceram 45 (300 → 345 e 450 → 495): continuam alcançando a mesma distância além da parede.
- A base maior mexeu muito no equilíbrio: Verde 10,9%, Cinza 10,4%, Roxa 33,4%, Vermelha 45,1% (512 partidas). Um teste com o tamanho antigo e o resto igual deu 22 / 24 / 27 / 28, então a causa é o tamanho: base grande favorece os bonecos fortes, e as partidas ficaram mais longas (14 min, eram 10). Reajuste em relação aos números da cidade, mesmas sementes (1001+):

  | Rodada | Verde | Cinza | Roxa  | Vermelha | Resultado (V/C/R/Vm)      |
  | ------ | ----- | ----- | ----- | -------- | ------------------------- |
  | base   | 0     | 0     | 0     | 0        | 10,9 / 10,4 / 33,4 / 45,1 |
  | 1      | +2%   | +2%   | −1%   | −2,5%    | 19,3 / 15,0 / 39,8 / 25,8 |
  | 2      | +3%   | +4%   | −2,5% | −2,5%    | 22,7 / 16,4 / 28,5 / 32,2 |
  | 3      | +3%   | +5,5% | −2,5% | −3,2%    | 21,7 / 20,1 / 33,2 / 25,0 |
  | 4      | +3,5% | +6%   | −3,5% | −3,2%    | 20,1 / 21,7 / 28,1 / 30,1 |
  | 5      | +4,5% | +7%   | −3,5% | −4%      | 30,3 / 22,9 / 27,3 / 19,3 |
  | 6      | +4%   | +7,5% | −3,8% | −3,6%    | 27,9 / 22,7 / 24,8 / 24,2 |

  A rodada 6 ficou: Verde 45,66 / 6,899, Cinza 64,47 / 9,727, Roxa 76,26 / 11,439, Vermelha 95,38 / 14,403. Ainda sem a confirmação em 2048 sementes novas (fica para depois).

Entrega 13 (cidade no motor), branch `feat/city-engine`:

- Pedido do Leo: uma cidade normal, inspirada em Tóquio, onde os bonecos andam só nas ruas, nunca em cima dos prédios, e com as bases parecendo parte do bairro. Mais para a frente, os prédios vão ter interação.
- **A cidade é do motor** (`src/sim/city.ts`), não só desenho: é ela que diz onde dá para andar, e o teste de equilíbrio precisa jogar no mesmo mapa que o jogador. Uma grade de casas de 100 px (54 × 54): rua, praça, parque, prédio ou água. Cada prédio é um retângulo com id (`city.buildings`), pronto para a interação futura.
- O traçado é escrito para um quarto do mapa (avenida na borda, ruas, avenidas, quarteirões cortados por vielas) e **espelhado nos dois eixos**. O espelho leva cada base na posição de qualquer outra, então nenhuma gangue tem caminho mais curto. Rotação daria o mesmo, mas a arte das bases tem a porta sempre para baixo.
- Cada base fica numa praça de 500 × 500 cercada de rua. O centro é uma praça grande com um cruzamento em X (como o de Shibuya), com parques em volta. Os cantos do octógono viraram a baía.
- **Caminho** (`src/sim/nav.ts`): um campo de distância (Dijkstra) por casa de destino, guardado em cache. Quem quer chegar desce o campo, mirando a casa mais adiante que ainda dá para ver em linha reta (e vai direto quando nada tapa). Um campo serve a um exército inteiro, e o mapa não muda; A* por boneco custaria caro com 600 bonecos recebendo ordens. O trecho escolhido fica guardado por boneco (`world.routes`) e é refeito a cada meio segundo ou ao chegar.
- **Colisão:** os prédios empurram o boneco para fora pelo lado mais perto, como as bases. Os prédios ficam a pelo menos uma rua um do outro (testado), então sair de um nunca joga dentro de outro. Prédio cortado pela borda do mapa vira parque.
- Ordens no meio de um prédio vão para a calçada mais perto (`walkablePoint`); o nascimento também passa por aí. As bases continuam sendo contornadas pela quina, porque ficam em praças abertas.
- Custo: o caminho deixa o motor uns 15% mais lento, e uma partida na cidade roda na mesma velocidade da antiga.
- Os testes de regra usam a cidade sem prédios (`map.buildings: false` no `testConfig.ts`), para medir a regra sem depender do traçado. A cidade tem testes próprios: espelho, praças das bases, tudo ligado, prédios separados, ninguém dentro de prédio numa partida inteira com as IAs.
- **Tela** (`src/ui/cityArt.ts`): ruas com faixas de pedestre e linhas das pistas, calçadas com meio-fio, árvores nas avenidas, parques, praças de pedra, o X do cruzamento central e prédios desenhados em código (telhado com ar-condicionado, caixa d'água, heliponto ou jardim; fachada com janelas acesas, loja no térreo e letreiro de neon). A fachada fica dentro do terreno do prédio, então nenhum boneco fica atrás de parede. Tudo isso é parado, então é pintado uma vez em pedaços de 600 px guardados em cache, na resolução do zoom; de longe, vale uma versão pequena do mapa inteiro.
- **Bases no bairro:** a praça de cada base leva a marca da gangue, com borda tracejada de spray na cor dela, o logo em estêncil no chão e um brilho da cor, além da sombra do lote. As pinturas das bases já são lotes urbanos (alambrado e pátio de concreto), então combinam com a praça.
- **Equilíbrio na cidade:** as ruas mudaram quem chega primeiro em quem, e os números da #14 deram Verde 28%, Cinza 20%, Roxa 18%, Vermelha 33% (512 partidas, sementes 1001+). Mesmo método de antes (vida e dano da gangue mudam na mesma porcentagem, sempre nas mesmas sementes), em relação aos números da #14:

  | Rodada | Verde | Cinza | Roxa  | Vermelha | Resultado (V/C/R/Vm)      |
  | ------ | ----- | ----- | ----- | -------- | ------------------------- |
  | base   | 0     | 0     | 0     | 0        | 28,3 / 19,7 / 18,4 / 33,4 |
  | 1      | −0,5% | +1%   | +1%   | −1%      | 27,3 / 25,2 / 28,1 / 18,9 |
  | 2      | −0,5% | +1%   | +0,6% | −0,6%    | 24,8 / 28,9 / 26,2 / 20,1 |
  | 3      | −0,5% | +0,6% | +0,6% | −0,3%    | 27,0 / 26,6 / 20,9 / 24,6 |
  | 4      | −0,5% | +0,6% | +1%   | −0,3%    | 24,4 / 29,1 / 23,6 / 22,9 |
  | 5      | −0,5% | +0,3% | +1%   | −0,3%    | 26,0 / 26,6 / 24,4 / 22,9 |

  A rodada 5 ficou: Verde 43,9 / 6,634, Cinza 59,97 / 9,048, Roxa 79,27 / 11,891, Vermelha 98,94 / 14,941 (vida / dano por segundo). Confirmação em 2048 partidas com sementes novas (5001+): Verde 25,8%, Cinza 24,2%, Roxa 25,9%, Vermelha 24,0%, 10 min em média. Melhor que antes da cidade (a Vermelha ficava em 27,8%).

- Imagens de prédio em `src/ui/assets/buildings/` são usadas sozinhas, pelo nome: `5x5-qualquer.webp` serve para os prédios de 5 × 5 casas. Sem imagem, vale o prédio desenhado em código.

Entrega 14 (arte da cidade), na mesma branch `feat/city-engine`:

- **Prédios pintados no ChatGPT** (plano Plus do Leo, no Chrome dele), no mesmo estilo das bases: 14 imagens em `src/ui/assets/buildings/`, pelo menos uma para cada tamanho de prédio do mapa (5×5 torre e loja de departamento, 4×5 casa de banho, 5×4 fliperama, 5×2 izakaya e lojinhas, 2×5 prédio de apartamentos e bar, 2×2 lamen, loja de conveniência e apartamento, 1×2 prédio estreito, 2×1 barraquinha). O prédio pega a variante pelo id (`id % quantidade`), então o mesmo mapa tem sempre os mesmos prédios.
- Pedido: "asset pintado à mão para jogo de estratégia visto de cima, luz quente de fim de tarde, leve inclinação 3/4, fundo cinza-escuro liso, sem texto, logo, gente ou carro". Sem texto porque a IA de imagem escreve letras erradas; sem gente e carro porque eles ficariam parados no telhado.
- Recorte com o mesmo método das bases (fundo ligado à borda, flood fill, borda suavizada), corte no prédio e esticado para o tamanho exato do terreno (160 px por casa), em WebP. 1,2 MB no total.
- A loja de conveniência saiu com as cores de redes de verdade (azul, branco e verde; laranja e vermelho). As faixas foram repintadas de verde-água e rosa, para não parecer marca existente.
- Cada imagem é carregada uma vez (`decode()`); quando todas chegam, o cache do chão é jogado fora uma vez e repintado com a arte. Antes disso vale o prédio desenhado em código, então o jogo nunca espera as imagens.
- **Semáforos e postes** (`drawCityLife`): cada cruzamento de ruas tem dois semáforos, um por direção, sempre opostos (verde 5,5 s, amarelo 1,5 s, vermelho no resto do ciclo de 14 s), com o tempo de cada cruzamento um pouco defasado, para a cidade não piscar toda junta. Os postes deixam um brilho quente nas quinas. É só desenho, função do tempo da partida (sem estado), por cima do chão; some com zoom abaixo de 0,3. Os postes ficam dentro da quina da calçada, nunca em cima de prédio.

Entrega 12 (visual das bases e da loja), branch `feat/base-shop-art`:

- Logos das gangues (trocados pelos brasões de `src/ui/assets/emblems` quando vieram as classes), SVG feitos à mão em forma de escudo: Verde cobra, Cinza lobo, Roxa touro, Vermelha chama. Aparecem no telhado, no placar, no menu e na loja.
- Imagens dos itens da loja (`src/ui/assets/items`), 12 SVG, uma por nível (cada nível é um item diferente).
- Loja redesenhada (`shop.ts`, CSS `.shop*`): cartões com a imagem, níveis em pontinhos, barra de quanto falta, brilho ao comprar, ponto pulsando no botão quando dá para comprar. Veste a cor da gangue por variáveis CSS. Para antes do minimapa.
- Bases pintadas (`src/ui/assets/bases/*.webp`, `src/ui/baseArt.ts`): uma por gangue, geradas no ChatGPT (plano do Leo) a partir do tema, com fundo liso para recortar. Verde: estufa abandonada virada garagem. Cinza: galpão de ferro-velho na neve. Roxa: clube de luta com neon. Vermelha: quartel de bombeiros virado forja. O pedido deixava um círculo vazio no telhado, onde o jogo pinta o logo. O recorte (fundo escuro ligado à borda, flood fill) e a redução para 768 px em WebP foram feitos com o canvas do Chrome headless; o círculo foi achado na mesma passada.
- Efeitos animados por cima da pintura, sem estado (cada partícula é função do tempo da partida): fogo com labaredas e brasas, fumaça nas chaminés, neon e poças pulsando, luzinhas piscando, esporos, neve. Com dano: fuligem, fumaça preta a partir de 40% e fogo no telhado a partir de 60%.
- O gerador grátis sem conta (Pollinations) foi testado e descartado: imagem pequena, com marca d'água e sem seguir o pedido.
- O arqueiro do telhado usa a arte do boneco da gangue, com um arco desenhado na mão, apontado para o alvo.
- Saída pela porta (pedido do Leo): quando um boneco nasce, a porta da pintura abre (portão que sobe na Verde, que desliza na Cinza, porta dupla na Roxa e duas portas na Vermelha), ele aparece na soleira e anda até o ponto de nascer. É só desenho (`animation.ts` guarda quem nasceu e quando; `renderer.ts` desenha o caminho): no motor ele já nasce no lugar de sempre, então o equilíbrio não muda. Nas bases de baixo, o ponto de nascer fica atrás do prédio (do lado do centro do mapa), e o caminho dá a volta por fora do lote em vez de atravessar o telhado. A caminhada é mais rápida que a de verdade, para não atrasar o boneco demais.

Sobre os ajustes rápidos (entrega 11):

- Tela cheia: botão no canto de baixo à direita, ao lado do minimapa (`src/ui/fullscreen.ts`). Em tela cheia a câmera na borda funciona em qualquer canto do monitor. Sem atalho, porque o F já é "atacar andando"; o F11 do navegador também serve. Primeiro ficou em cima do minimapa, mas cobria o fim da loja aberta em telas de 720 px. Só entra em tela cheia num clique de verdade: o navegador recusa o pedido vindo de clique automático (CDP/extensão), então conferir com o Leo.
- Foto do README (`public/screenshot.png`, também a prévia do link; trocada na entrega 15 por `screenshot.jpg`): tirada no Chrome headless em 1280x720, Verdes atacando a base Cinza aos 1:30, com moedas no placar.
- GitHub Actions: checkout v7, setup-node v7, upload-pages-artifact v5 e deploy-pages v5, que rodam em Node 24 (o Node 20 saiu de uso nos runners e gerava aviso).

Sobre a loja (entrega 10, branch `feat/shop`):

- Ideia do Leo. Cada kill rende a recompensa da vítima, proporcional ao tempo de nascer (Verde 1, Cinza 2, Roxa 3, Vermelha 4: cada moeda vale 1,5 s de produção destruída). Leva quem deu o último golpe (soco ou flecha). Base derrubada na porrada rende 500 (pedido do Leo); se o último pedaço caiu pela pressão do tempo, ninguém leva.
- Melhorias valem para a gangue inteira, os vivos e os que vão nascer (como a ferraria do Age of Empires). Item por boneco morreria com ele e exigiria escolher quem equipar no meio de 150 bonecos. Os efeitos são em porcentagem, para pesarem igual em todas as gangues.
- Linhas e preços (`shop` em `config.ts`), nomes escolhidos com o Leo: Ataque (Luva de couro +10% 40, Soco inglês +25% 100, Soco inglês com espinhos +45% 200); Defesa (Jaqueta jeans +10% 40, Jaqueta de couro +25% 100, Colete +45% 200); Tênis +10% 30 e Tênis de corrida +20% 80; Recrutamento −15% no tempo de nascer 150; Muro reforçado +30% de vida da base 60 (cura na mesma proporção); Vigias treinados +50% no dano do arqueiro 80; Kit de primeiros socorros 2 de vida/s a até 450 px da base 70.
- A vida extra entra também nos vivos, na mesma proporção (quem está com metade continua com metade).
- O motor não muda a configuração: `src/sim/economy.ts` calcula dano, vida, velocidade, tempo de nascer e dano do arqueiro com as melhorias, e o `world.ts` pergunta lá.
- A IA compra (`shop` em `ai.ts`): junta moedas para o item com o maior peso ÷ preço e só compra quando dá, sem gastar no barato da vez. A personalidade muda os pesos: a gananciosa puxa para o ataque, a caseira para a defesa e a base. A força que a IA usa para decidir (Lanchester) já conta as melhorias.
- Tela: `src/ui/shop.ts`, painel HTML no canto de cima à direita, abre com B ou no botão. A partida não pausa. Com a loja aberta, o Esc só fecha a loja. O painel é montado uma vez e só atualizado (remontar a cada moeda trocaria o botão no meio do clique). Os botões não pegam foco, senão Espaço ou Enter comprariam de novo. O placar mostra as moedas de cada gangue, e as moedas do jogador sobem num "+N" amarelo onde ele matou.
- Limite de bonecos: 150 (era 100). Com 100, se ninguém atacasse, todas chegavam ao teto, e 100 vermelhos são 4,8 vezes mais fortes que 100 verdes: a Verde perdia a única vantagem dela, o número. O limite por "peso" (vermelho ocupando 2,2 vagas) resolveria de vez; o Leo escolheu 150, mais simples, e a pressão do tempo (15 min) chega antes de a Vermelha encher.
- Equilíbrio com a loja, em 256 partidas: Verde 30%, Cinza 20%, Roxa 31%, Vermelha 20% (antes: 27%, 27%, 30%, 15%). A Vermelha subiu; a Cinza caiu. Partidas de 10 min em média (antes 16): as moedas e o bônus de base aceleram o desfecho.
- Ajuste fino depois da loja (meta: perto de 25% para todas). Cada rodada muda vida e dano da gangue na mesma porcentagem, rodando 512 partidas nas mesmas sementes (1001+) para comparar só o efeito da mudança:

  | Rodada | Verde  | Cinza  | Roxa   | Vermelha | Resultado (V/C/R/Vm) |
  | ------ | ------ | ------ | ------ | -------- | -------------------- |
  | base   | 0      | 0      | 0      | 0        | 32 / 17 / 31 / 19    |
  | 1      | −1,5%  | +1,5%  | −1,5%  | +1,5%    | 27 / 19 / 16 / 38    |
  | 2      | −2%    | +4%    | −0,5%  | +0,5%    | 25 / 27 / 28 / 20    |
  | 3      | −1,9%  | +2,9%  | −0,8%  | +1,2%    | 28 / 24 / 20 / 28    |
  | 4      | −1,95% | +3,45% | −0,65% | +0,85%   | 27 / 25 / 22 / 26    |

  A rodada 4 (ponto médio entre a 2 e a 3) ficou. Confirmação em 2048 partidas com sementes novas (5001+): Verde 23,8%, Cinza 25,0%, Roxa 23,4%, Vermelha 27,8%, sem empates, 10 min em média. Margem de erro de cerca de ±2 pontos. Roxa e Vermelha ainda são muito sensíveis: 0,3% move uns 8 pontos.

Sobre a arte dos bonecos (entrega 9):

- O Leo gerou uma imagem de frente por gangue (estilo gangue de rua japonesa, _yankii_: casaco longo, calça larga, coturno), com design próprio. Inspiração só no estilo; nada de personagem, uniforme ou símbolo de obra existente.
- O caminho 3D (Tripo AI: modelo, rig, animações e sprites renderizados no Blender) foi testado e descartado: exportar exige plano pago. O modelo com rig e 4 animações ficou salvo na conta do Leo, se um dia valer a pena.
- As imagens foram recortadas (fundo branco por _flood fill_ a partir da borda, para não apagar o branco de dentro do boneco) e reduzidas para 192 px de altura com o canvas do Chrome headless. Ficam em `src/ui/assets/units/` (cerca de 30 KB cada). Os originais não estão no repositório.
- Animação recortada (como nos jogos em Flash): `src/ui/rig.ts` corta cada imagem em tronco, 2 braços e 2 pernas (o que fica fora da faixa central de cada linha é braço) e diz o ângulo de cada parte. Parado, os braços descem da pose A; andando, as pernas giram no quadril e os braços balançam ao contrário; no soco, o braço do lado do alvo sobe. A imagem é espelhada para o lado em que o boneco anda. Animação quadro a quadro exigiria dezenas de imagens iguais entre si, o que a IA de imagem não garante.
- Cada parte leva 2 px das vizinhas: sem isso, ao reduzir a imagem, aparecia um fio do chão em cada emenda.
- Um disco com a cor da gangue fica embaixo dos pés: a arte é fina e, no zoom normal, é o disco que diz o time (os cinzas sumiam no chão cinza).
- Todas as gangues têm o mesmo tamanho na tela (altura 24 × 1,15 = 27,6, escolha do Leo). Chegou a ter os fortes maiores, mas o Leo preferiu iguais.
- O jogo espera as imagens carregarem antes de abrir o menu (`preloadUnitArt` no `main.ts`). Se alguma falhar, ou nos testes (sem navegador), vale o boneco desenhado em código.

Sobre o equilíbrio (entrega 7):

- `npm run balance -- --matches=256 --from=1 --set gangs.red.hp=100` roda partidas só de IAs em paralelo (worker threads, um por núcleo; o Vite carrega o TypeScript do motor com `runnerImport`, sem build) e mostra a taxa de vitória de cada gangue. A lógica fica em `src/sim/balance.ts` (testada); o script só divide e imprime.
- O que o teste mostrou, em ordem:
  1. Vida e dano proporcionais ao tempo de nascer (lei quadrática de Lanchester) davam Vermelha 91%. No corpo a corpo só a linha da frente alcança o inimigo, e o boneco forte sai na frente. O expoente que equilibra é 0,65: vida e dano = Verde × (tempo ÷ 1,5)^0,65.
  2. Com forças parecidas, as partidas empatavam (até 48 de 64 sem vencedor): ninguém derrubava base defendida. Resolvido com a **pressão do tempo** (aos 15 min, todas as bases começam a desmoronar e caem em 10 min; relógio e aviso no topo da tela) e com a **IA de cerco** (exige 40% mais força contra base de pé, entra em cerco que outra gangue já começou e mira no líder).
  3. Com as quatro IAs jogando igual, a menor vantagem decidia quase toda partida (de 0% a 60% com 5% de diferença nos números). Resolvido em parte com a **personalidade sorteada** de cada IA (ousadia, ganância, apego ao bairro, paciência e teimosia; faixas em `config.ts`).
  4. As gangues se movem em duplas diagonais (Verde e Vermelha contra Cinza e Roxa), porque cada uma é vizinha da dupla oposta.
- Números finais, em 256 partidas novas: Verde 27%, Cinza 27%, Roxa 30%, Vermelha 15%, sem empates, 16 min em média. Ainda muito sensível: 1,5% de mudança move 10 pontos.
- Os testes de regra usam `src/sim/testConfig.ts` (números redondos fixos e personalidade neutra), para ajuste de equilíbrio não quebrar teste.
- O limite de 100 bonecos não pesou entre IAs. Mas o Leo notou, jogando, que a Verde bate no teto cedo e perde a vantagem do número; o limite subiu para 150 na entrega 10.

Sobre os menus (entrega 6):

- Menus em HTML/CSS por cima do canvas (`src/ui/menu.ts`), não desenhados no canvas: botões, foco e teclado vêm prontos. Textos entram com `textContent`, nunca `innerHTML`.
- Menu inicial: escolha da gangue (cartões com o boneco desenhado pelo mesmo código do jogo e barras de nascer, vida e soco), dificuldade, idioma, Jogar e Assistir as IAs. Atrás do menu roda uma partida só de IAs, com o mapa inteiro na tela (modo `showcase`).
- As escolhas ficam no `localStorage` (`src/ui/settings.ts`), conferidas campo a campo ao ler. `?lang` no endereço ainda força o idioma; `?watch` pula o menu.
- Esc pausa (com o atacar andando armado, o primeiro Esc só cancela). Trocar de aba ou de programa **não** pausa: com a aba escondida o navegador para o `requestAnimationFrame`, e um `setInterval` em `loop.ts` roda os passos atrasados (até 70 s por chamada, porque o Chrome segura timers de aba escondida). Na pausa: Continuar ou Sair para o menu.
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

- Botão esquerdo: clique seleciona um boneco, arrastar seleciona vários; Shift soma (no clique, tira se já estava). Ctrl+A seleciona todos (o Esc virou a pausa; para limpar, clique no chão).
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
- Os bonecos contornam as bases pela quina mais curta, e os prédios pelo campo de distância da cidade (entrega 13).
- Desempenho medido: 2.000 bonecos levam de 3,5 a 6 ms por passo.

## Dicas de ambiente (aprendidas no projeto das formigas)

- Windows, com VS Code. Os terminais disponíveis são PowerShell e Git Bash. O Node instalado é recente (o projeto das formigas pede 22 ou mais).
- Se o `npm test` falhar com `Cannot read properties of undefined (reading 'config')`, o terminal está em `c:\...` com a letra minúscula. Rode a partir de `C:\...` com a letra maiúscula. Não é erro no código.
- Para conferir a tela sem o Leo, funcionou abrir o Chrome headless (`C:\Program Files\Google\Chrome\Application\chrome.exe`) com `--remote-debugging-port` e controlá-lo pelo protocolo DevTools (CDP) num script Node: clicar, arrastar com `Input.dispatchMouseEvent` e tirar prints com `Page.captureScreenshot`, inclusive ampliados (`clip` com `scale`) e simulando telas com zoom (`Emulation.setDeviceMetricsOverride` com `deviceScaleFactor`). Feche o Chrome e o servidor que você abrir.
- Canvas: use `devicePixelRatio` para ficar nítido em telas com zoom do Windows, converta a posição do mouse com `getBoundingClientRect` (o canvas pode aparecer encolhido) e desenhe uma vez numa imagem guardada aquilo que se repete (sprites).
