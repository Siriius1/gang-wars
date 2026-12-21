import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.browser },
  },
  {
    // Scripts de linha de comando rodam no Node, não no navegador.
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // O motor não pode depender da tela: assim ele roda nos testes e no teste
    // de equilíbrio sem navegador, e a interface pode mudar sem quebrar as regras.
    files: ["src/sim/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/ui/**", "../ui/*"],
              message:
                "O motor (src/sim) não pode importar a interface (src/ui).",
            },
          ],
        },
      ],
      // globalThis e self também ficam de fora: com eles daria para chegar em
      // document e window por outro caminho (globalThis.document).
      "no-restricted-globals": [
        "error",
        "document",
        "window",
        "self",
        "globalThis",
      ],
      // import() dinâmico escaparia da regra de imports acima, que só olha os
      // imports estáticos. O motor não precisa carregar nada sob demanda.
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression",
          message: "O motor (src/sim) não usa import() dinâmico.",
        },
      ],
      // Aleatoriedade só pela semente (src/sim/random.ts), para as partidas
      // serem reproduzíveis.
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use createRandom (src/sim/random.ts), que tem semente.",
        },
      ],
    },
  },
);
