// Roda o teste de equilíbrio: npm run balance -- [opções]
//
//   --matches=200          quantas partidas
//   --from=1               primeira semente (as outras seguem: 1, 2, 3...)
//   --difficulty=normal    easy, normal ou hard
//   --max=3600             tempo máximo de cada partida, em segundos de jogo
//   --workers=4            quantos núcleos usar (sem isto, todos)
//   --mix                  todas as combinações de classes, como com amigos
//                          (sem isto, uma de cada, como jogando sozinho)
//   --blackout             o modo às escuras
//   --set classes.dragon.hp=140
//                          troca um número da configuração (pode repetir)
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

/** A configuração do modo, com os números do --set por cima. */
async function configOf(engine, { blackout, overrides }) {
  const load = async (file) =>
    (
      await runnerImport(
        fileURLToPath(new URL(`../src/sim/${file}.ts`, import.meta.url)),
      )
    ).module;
  const base = blackout
    ? (await load("vision")).blackoutConfig()
    : (await load("config")).DEFAULT_CONFIG;
  return engine.withOverrides(base, overrides);
}

if (!isMainThread) {
  const engine = await loadEngine();
  const { seeds, difficulty, maxSeconds, field } = workerData;
  const config = await configOf(engine, workerData);
  parentPort.postMessage(
    engine.runSeeds(seeds, { config, difficulty, maxSeconds, field }),
  );
} else {
  const options = parseArgs(process.argv.slice(2));
  const engine = await loadEngine();
  // Confere os caminhos do --set antes de abrir as threads, para o erro
  // aparecer uma vez só e com mensagem clara.
  try {
    await configOf(engine, options);
  } catch (error) {
    fail(error.message);
  }
  const seeds = Array.from(
    { length: options.matches },
    (_, i) => i + options.from,
  );
  const workers = Math.min(
    options.workers ?? availableParallelism(),
    seeds.length,
  );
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
    blackout: false,
    field: "one",
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--mix") options.field = "mix";
    else if (arg === "--blackout") options.blackout = true;
    else if (arg === "--set") {
      const pair = args[++i] ?? "";
      const [path, raw] = pair.split("=");
      if (!path || raw === undefined)
        fail(`--set espera caminho=valor, veio "${pair}"`);
      options.overrides[path] = number(raw, `--set ${path}`);
    } else if (arg.startsWith("--matches=")) {
      options.matches = positiveInteger(arg.slice(10), "--matches");
    } else if (arg.startsWith("--workers=")) {
      options.workers = positiveInteger(arg.slice(10), "--workers");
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
  console.log(
    `\n${report.matches} partidas · dificuldade ${options.difficulty}` +
      (options.blackout ? " · às escuras" : "") +
      (options.field === "mix" ? " · todas as combinações" : "") +
      (Object.keys(options.overrides).length
        ? ` · ${JSON.stringify(options.overrides)}`
        : ""),
  );
  const line = (name, wins, chances) => {
    const rate = wins / chances;
    const bar = "█".repeat(Math.round(40 * rate));
    const percent = (100 * rate).toFixed(1).padStart(5);
    console.log(
      `${name.padEnd(7)} ${String(wins).padStart(4)}  ${percent}%  ${bar}`,
    );
  };
  // Por lugar: com três Serpentes em campo, a classe tem três chances.
  for (const id of order) line(id, report.wins[id], report.seats[id]);
  console.log("");
  for (const [color, wins] of Object.entries(report.colors))
    line(color, wins, report.matches);
  console.log(
    `empate ${report.draws} · sem vencedor ${report.unfinished} · ` +
      `duração média ${Math.round(report.averageSeconds / 60)} min · ` +
      `${(ms / 1000).toFixed(1)} s\n`,
  );
}
