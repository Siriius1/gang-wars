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
      "no-restricted-globals": ["error", "document", "window"],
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
