import { defineConfig } from "vitest/config";

export default defineConfig({
  // Caminhos relativos: o site funciona em qualquer subpasta (no GitHub Pages
  // ele fica em /gang-wars/) sem amarrar o nome do repositório na configuração.
  base: "./",
  test: {
    include: ["src/**/*.test.ts"],
    // O padrão, 5 s, falha sem motivo em computador mais lento ou ocupado.
    testTimeout: 15_000,
  },
});
