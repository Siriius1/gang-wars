# Gang Wars

Jogo de estratégia em tempo real no navegador. Quatro gangues (Verde, Cinza, Roxa e Vermelha) brigam numa plataforma, todas contra todas. Você escolhe uma gangue e comanda os bonecos: seleciona vários arrastando o mouse e manda atacar. As outras três são controladas pelo computador.

Cada gangue tem uma base que cria bonecos sozinha. As gangues diferem no ritmo: a Verde nasce rápido e é frágil, a Vermelha demora e é forte. Vence a última gangue com bonecos vivos.

Projeto de estudo e portfólio de **Leo** ([@Siriius1](https://github.com/Siriius1)). Roda inteiro no navegador, sem servidor e sem serviços pagos.

> Em desenvolvimento. O plano das entregas está em [docs/HANDOFF.md](docs/HANDOFF.md).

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

| Pasta         | O que vai lá                                       |
| ------------- | -------------------------------------------------- |
| `src/sim/`    | Motor: regras, nascimento, movimento, combate e IA |
| `src/ui/`     | Tela: desenho no canvas, mouse e menus             |
| `src/main.ts` | Junta os dois                                      |

**Regra de ouro:** o motor não conhece a tela. `src/sim` não pode importar nada de `src/ui`, nem usar `document`, `window` ou `Math.random`; o ESLint barra isso. Por quê:

- **Testável:** o motor roda nos testes sem navegador.
- **Reproduzível:** toda aleatoriedade vem de um gerador com semente (`src/sim/random.ts`). A mesma semente repete a partida inteira, o que ajuda a achar bugs.
- **Equilíbrio medido, não chutado:** como o motor roda sem tela, dá para colocar as IAs jogando milhares de partidas entre si e ver a taxa de vitória de cada gangue.

## Tecnologias

- **TypeScript** com checagem estrita
- **Vite** para desenvolvimento e build
- **Canvas 2D** para desenhar o jogo
- **Vitest** para os testes
- **ESLint** e **Prettier** para padrão de código
- **GitHub Actions** rodando lint, tipos, formatação, testes e build em todo PR
