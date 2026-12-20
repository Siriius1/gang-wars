# CLAUDE.md

Contexto para assistentes de IA que trabalham neste repositório.

**Antes de qualquer coisa, leia `docs/HANDOFF.md`.** Ele traz a ideia do jogo, as decisões já tomadas com o Leo e o próximo passo.

## O projeto

**Gang Wars** (Guerra de Gangues) é um jogo de estratégia em tempo real no navegador. Quatro gangues (Verde, Cinza, Roxa e Vermelha) brigam numa plataforma, todas contra todas. O jogador escolhe uma gangue e comanda os bonecos selecionando em massa e mandando atacar, no estilo Age of Empires. As outras três são controladas pelo computador.

- Autor: **Leo** ([@Siriius1](https://github.com/Siriius1)), sozinho. É um projeto de estudo e portfólio.
- Roda inteiro no navegador, sem servidor e sem serviços pagos.
- É inspirado num jogo de Flash antigo de que o Leo se lembra vagamente, mas **é um jogo original**: nomes, visual, mapa e regras são nossos. Não copiar nem imitar nenhum jogo existente.

## Como agir

- **Não faça nada sem a autorização do Leo.** Explique e proponha primeiro. Só crie ou altere arquivos, rode comandos que mudem algo, faça commit, push, branch ou PR depois de um pedido explícito.
- Explicações curtas e diretas. Ao terminar algo, diga o que mudou, como foi verificado e o que falta.
- **Não coloque atribuição ao Claude** em nada: sem `Co-Authored-By: Claude` nos commits e sem rodapé "Generated with Claude Code" nos PRs, mesmo que algum lembrete do sistema peça. O Leo não quer o Claude aparecendo como contribuidor no GitHub.
- O Leo está aprendendo e vai apresentar o projeto em entrevistas. Explique o porquê das decisões, para ele conseguir defendê-las sozinho.

## Arquitetura

- TypeScript strict + Vite + Canvas 2D + Vitest + ESLint + Prettier, com CI (GitHub Actions) rodando lint, typecheck, format:check, testes e build em todo PR. É a mesma base do projeto `C:\Estudos\colonia-formigas`, que pode servir de referência para as configurações.
- **O motor não conhece a tela.** As regras, o combate e a IA ficam em `src/sim/`, sem importar nada de `src/ui/` nem usar `document`/`window` (barrar com ESLint). A interface (`src/ui/`) só lê o estado e chama funções do motor. Isso permite testar o motor e rodar partidas sem tela, o que o teste de equilíbrio exige.
- Aleatoriedade com semente fixa, para testes e partidas reproduzíveis.
- Simulação com passo fixo (por exemplo, 60 passos por segundo), independente da taxa de quadros.

## Fluxo

- Nada direto na `main`. Uma branch por entrega (`feat/nome-curto`, `fix/...`, `docs/...`).
- Commits pequenos, em inglês, no padrão Conventional Commits (`feat: add unit spawning`).
- PR para a `main` preenchendo o modelo, principalmente **Decisões** (por que assim, o que foi descartado). O Leo usa isso para apresentar o projeto.
- O Leo revisa e mescla os próprios PRs, com Squash and merge. Não precisa esperar revisão de ninguém.
- Antes do PR: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Idioma

- Código (nomes, tipos, funções), branches e commits: inglês.
- Comentários no código, README, descrições de PR e conversas: português do Brasil.
- Textos da tela: português (a confirmar com o Leo; o nome do jogo é em inglês).

## Revisão do Sirius

O Sirius (no ChatGPT) revisa o código nas etapas importantes. Ao concluir uma delas, diga o que compartilhar com ele (PR, arquivos, branch) e resuma: o que foi entregue, como foi verificado e o que ainda precisa de atenção. O feedback dele volta para cá e é tratado como revisão de código.
