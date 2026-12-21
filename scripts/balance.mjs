// Roda o teste de equilíbrio: npm run balance -- [opções]
//
//   --matches=200          quantas partidas
//   --from=1               primeira semente (as outras seguem: 1, 2, 3...)
//   --difficulty=normal    easy, normal ou hard
//   --max=3600             tempo máximo de cada partida, em segundos de jogo
//   --set gangs.red.hp=140 troca um número da configuração (pode repetir)
//
// As partidas são divididas entre os núcleos do processador (worker threads).
// O Vite carrega o TypeScript do motor direto, sem build (runnerImport).

import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { runnerImport } from "vite";

const ENGINE = fileURLToPath(new URL("../src/sim/balance.ts", import.meta.url));

async function loadEngine() {
  const { module } = await runnerImport(ENGINE);
  return module;
}

if (!isMainThread) {
  const engine = await loadEngine();
  const { seeds, difficulty, maxSeconds, overrides } = workerData;
  const { DEFAULT_CONFIG } = await runnerImport(
    fileURLToPath(new URL("../src/sim/config.ts", import.meta.url)),
  ).then((r) => r.module);
  const config = engine.withOverrides(DEFAULT_CONFIG, overrides);
  parentPort.postMessage(
    engine.runSeeds(seeds, { config, difficulty, maxSeconds }),
  );
} else {
  const options = parseArgs(process.argv.slice(2));
  const engine = await loadEngine();
  // Confere os caminhos do --set antes de abrir as threads, para o erro
  // aparecer uma vez só e com mensagem clara.
  const { DEFAULT_CONFIG } = await runnerImport(
    fileURLToPath(new URL("../src/sim/config.ts", import.meta.url)),
  ).then((r) => r.module);
  try {
    engine.withOverrides(DEFAULT_CONFIG, options.overrides);
  } catch (error) {
    fail(error.message);
  }
  const seeds = Array.from(
    { length: options.matches },
    (_, i) => i + options.from,
  );
  const workers = Math.min(availableParallelism(), seeds.length);
  const started = performance.now();

  // Sementes intercaladas: cada núcleo pega partidas curtas e longas.
  const chunks = Array.from({ length: workers }, (_, w) =>
    seeds.filter((_, i) => i % workers === w),
  );
  const parts = await Promise.all(
    chunks.map(
      (chunk) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: { ...options, seeds: chunk },
          });
          worker.once("message", resolve);
          worker.once("error", reject);
        }),
    ),
  );
  const report = engine.summarize(parts.flat());
  print(report, engine.REPORT_ORDER, options, performance.now() - started);
}

function parseArgs(args) {
  const options = {
    matches: 200,
    from: 1,
    difficulty: "normal",
    maxSeconds: 3600,
    overrides: {},
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--set") {
      const pair = args[++i] ?? "";
      const [path, raw] = pair.split("=");
      if (!path || raw === undefined)
        fail(`--set espera caminho=valor, veio "${pair}"`);
      options.overrides[path] = number(raw, `--set ${path}`);
    } else if (arg.startsWith("--matches=")) {
      options.matches = positiveInteger(arg.slice(10), "--matches");
    } else if (arg.startsWith("--from=")) {
      options.from = positiveInteger(arg.slice(7), "--from");
    } else if (arg.startsWith("--difficulty=")) {
      options.difficulty = arg.slice(13);
      if (!["easy", "normal", "hard"].includes(options.difficulty))
        fail(`--difficulty deve ser easy, normal ou hard`);
    } else if (arg.startsWith("--max=")) {
      options.maxSeconds = number(arg.slice(6), "--max");
      if (options.maxSeconds <= 0) fail("--max deve ser maior que 0");
    } else {
      fail(`opção desconhecida: ${arg}`);
    }
  }
  return options;
}

// Uma medição com argumento errado pareceria válida e enganaria quem lê.
// Melhor parar com uma mensagem clara.
function fail(message) {
  console.error(`Erro: ${message}`);
  process.exit(1);
}

function number(raw, name) {
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(value))
    fail(`${name} deve ser um número, veio "${raw}"`);
  return value;
}

function positiveInteger(raw, name) {
  const value = number(raw, name);
  if (!Number.isInteger(value) || value < 1)
    fail(`${name} deve ser um inteiro maior que 0, veio "${raw}"`);
  return value;
}

function print(report, order, options, ms) {
  const pct = (n) => ((100 * n) / report.matches).toFixed(1).padStart(5);
  console.log(
    `\n${report.matches} partidas · dificuldade ${options.difficulty}` +
      (Object.keys(options.overrides).length
        ? ` · ${JSON.stringify(options.overrides)}`
        : ""),
  );
  for (const gang of order) {
    const n = report.wins[gang];
    const bar = "█".repeat(Math.round((40 * n) / report.matches));
    console.log(
      `${gang.padEnd(7)} ${String(n).padStart(4)}  ${pct(n)}%  ${bar}`,
    );
  }
  console.log(
    `empate ${report.draws} · sem vencedor ${report.unfinished} · ` +
      `duração média ${Math.round(report.averageSeconds / 60)} min · ` +
      `${(ms / 1000).toFixed(1)} s\n`,
  );
}
