# Gang Wars

Jogo de estratégia em tempo real no navegador. Quatro gangues (Verde, Cinza, Roxa e Vermelha) brigam num bairro inspirado em Tóquio, todas contra todas. Você escolhe uma gangue e comanda os bonecos: seleciona vários arrastando o mouse e manda atacar. As outras três são controladas pelo computador.

Cada gangue tem uma base que cria bonecos sozinha. As gangues diferem no ritmo: a Verde nasce rápido e é frágil, a Vermelha demora e é forte. Vence a última gangue com bonecos vivos.

O mapa é uma cidade: avenidas, vielas, praças, parques e prédios, cercados pela baía. Os bonecos andam só pelas ruas e acham o caminho sozinhos; cada base fica numa praça pintada com a marca da gangue, e no centro fica o **fliperama**: a gangue que toma conta dele ganha moedas até perder o lugar. A cidade tem dia, noite e chuva.

Cada gangue tem um logo e um esconderijo próprio: a Verde, uma estufa abandonada tomada pelo mato; a Cinza, um galpão de ferro-velho na neve; a Roxa, um clube de luta com neon; a Vermelha, um quartel de bombeiros virado forja. Fogo, fumaça e neon são animados por cima da pintura, cada boneco novo sai pela porta da base, e base derrubada desmorona e vira uma ruína própria, com o letreiro da gangue caído no meio dos escombros.

Os bonecos são esqueletos com peças pintadas, animados em código: andam, correm, montam guarda, dão uma sequência de quatro golpes, caem nocauteados e comemoram a vitória. O último boneco de uma gangue cai num combo em câmera lenta. O que a gangue compra na loja aparece no corpo deles.

Cada boneco derrubado rende moedas (1 por verde, 2 por cinza, 3 por roxo, 4 por vermelho) e derrubar uma base rende 500. As moedas compram melhorias para a gangue inteira na **loja**: luva e soco inglês (dano), jaqueta e colete (vida), tênis (velocidade), recrutamento (nascer mais rápido) e melhorias da base. A loja inteira custa cerca de 1.200 moedas, mais do que uma partida costuma render: é preciso escolher um caminho.

No modo **às escuras**, ninguém vê o mapa, só o que está perto dos próprios bonecos, e isso vale também para o computador.

Dá para **jogar online com amigos**: de 2 a 4 pessoas, todas contra todas, e o computador joga com as gangues que sobrarem. A conexão é direta entre os navegadores, sem servidor: quem cria a sala manda um convite para cada amigo e cola a resposta de cada um.

Nunca jogou? O menu tem um **tutorial** de uns 3 minutos, jogando. As **conquistas** e os recordes ficam guardados no próprio navegador, sem conta. Quem joga bastante libera **visuais** para cada gangue: uma faixa, uma máscara e um elmo lendário, só de aparência.

Projeto de estudo e portfólio de **Leo** ([@Siriius1](https://github.com/Siriius1)). Roda inteiro no navegador, sem servidor e sem serviços pagos.

**[▶ Jogar no navegador](https://siriius1.github.io/gang-wars/)** · não precisa instalar nada.

![As quatro gangues disputando o fliperama no centro da cidade](public/screenshot.jpg)

> Em desenvolvimento. O plano das entregas está em [docs/HANDOFF.md](docs/HANDOFF.md).

## Controles

| Ação               | Como                                         |
| ------------------ | -------------------------------------------- |
| Selecionar bonecos | Arrastar com o botão esquerdo                |
| Somar à seleção    | Shift + arrastar ou clicar                   |
| Selecionar todos   | Ctrl+A                                       |
| Guardar um grupo   | Ctrl + 1 a 9                                 |
| Chamar um grupo    | 1 a 9 (duas vezes leva a câmera até ele)     |
| Andar ou atacar    | Botão direito (também funciona no minimapa)  |
| Atacar andando     | F + clique (briga com quem achar no caminho) |
| Mover a câmera     | WASD, setas ou mouse na borda da tela        |
| Zoom               | Roda do mouse                                |
| Voltar para a base | H                                            |
| Abrir a loja       | B (ou o botão no canto de cima)              |
| Som                | M (ou o botão ao lado do minimapa)           |
| Pausar             | Esc                                          |
| Tela cheia         | Botão ao lado do minimapa (ou F11)           |

Também dá para só **assistir as IAs** jogando entre si, escolher a dificuldade e trocar o idioma (português ou inglês) no menu.

## Como rodar

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

```bash
npm ci        # instala as dependências exatamente como estão no package-lock.json
npm run dev   # abre em http://localhost:5173 e atualiza a cada mudança
```

| Comando             | O que faz                                         |
| ------------------- | ------------------------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento                       |
| `npm test`          | Testes (Vitest)                                   |
| `npm run lint`      | ESLint, incluindo a regra que separa motor e tela |
| `npm run typecheck` | Checagem de tipos do TypeScript                   |
| `npm run build`     | Gera a versão final em `dist/`                    |
| `npm run format`    | Formata o código com o Prettier                   |

## Arquitetura

| Pasta         | O que vai lá                                 |
| ------------- | -------------------------------------------- |
| `src/sim/`    | Motor: regras, cidade, caminho, combate e IA |
| `src/net/`    | Multiplayer: conexão, sala e troca de ordens |
| `src/ui/`     | Tela: desenho no canvas, mouse e menus       |
| `src/main.ts` | Junta os dois                                |

**Regra de ouro:** o motor não conhece a tela. `src/sim` não pode importar nada de `src/ui`, nem usar `document`, `window` ou `Math.random`; o ESLint barra isso. Por quê:

- **Testável:** o motor roda nos testes sem navegador.
- **Reproduzível:** toda aleatoriedade vem de um gerador com semente (`src/sim/random.ts`). A mesma semente repete a partida inteira, o que ajuda a achar bugs.
- **Equilíbrio medido, não chutado:** como o motor roda sem tela, dá para colocar as IAs jogando milhares de partidas entre si e ver a taxa de vitória de cada gangue.

## Equilíbrio

Os números das gangues não foram chutados: o motor roda partidas inteiras sem tela, com as quatro IAs jogando entre si, e um script (`npm run balance`) junta as taxas de vitória. Em 1280 partidas no mapa atual, com a loja e o fliperama (as IAs também compram e disputam o prédio), a Verde venceu 23,1%, a Cinza 23,8%, a Roxa 27,0% e a Vermelha 25,9%, com partidas de 11 a 12 minutos em média. O método e o histórico dos ajustes estão em [docs/HANDOFF.md](docs/HANDOFF.md).

## Publicação

Todo push na `main` passa pelas mesmas checagens do CI e, se tudo passar, o GitHub Actions gera o build e publica no GitHub Pages (`.github/workflows/deploy.yml`). O Vite usa caminhos relativos (`base: "./"`), então o mesmo build funciona em `/gang-wars/` ou em qualquer outro endereço.

## Tecnologias

- **TypeScript** com checagem estrita
- **Vite** para desenvolvimento e build
- **Canvas 2D** para desenhar o jogo
- **Vitest** para os testes
- **ESLint** e **Prettier** para padrão de código
- **GitHub Actions** rodando lint, tipos, formatação, testes e build em todo PR, e publicando no **GitHub Pages**
