import { defineConfig } from "vitest/config";

export default defineConfig({
  // Caminhos relativos: o site funciona em qualquer subpasta (no GitHub Pages
  // ele fica em /gang-wars/) sem amarrar o nome do repositório na configuração.
  base: "./",
  test: {
    include: ["src/**/*.test.ts"],
  },
});
