import { describe, expect, it } from "vitest";
import {
  CHECK_EVERY,
  createLockstep,
  delayFor,
  MAX_AHEAD,
  TURN_STEPS,
  type TurnPacket,
} from "./lockstep";
import { parseMessage } from "./protocol";

const DELAY = delayFor(2);
const gangs = (turn: { orders: readonly { gang: string }[] } | null) =>
  turn?.orders.map((o) => o.gang);

describe("lockstep", () => {
  it("não começa um turno sem o pacote do outro", () => {
    const sent: TurnPacket[] = [];
    const lock = createLockstep("gray", ["red"], (p) => sent.push(p));
    const sum = () => 1;
    lock.issue({ kind: "buy", id: "speed" });
    for (let tick = 0; tick < DELAY * TURN_STEPS; tick++)
      expect(gangs(lock.advance(tick, sum))).toEqual([]);
    const tick = DELAY * TURN_STEPS;
    expect(lock.advance(tick, sum)).toBeNull();
    expect(lock.waitingFor()).toEqual(["red"]);
    lock.receive("red", { turn: DELAY, orders: [{ kind: "buy", id: "wall" }] });
    // Na sequência das gangues, e não na de chegada.
    expect(gangs(lock.advance(tick, sum))).toEqual(["gray", "red"]);
    expect(sent.map((p) => p.turn)).toEqual([2, 3, 4]);
  });

  it("com mais gente, espera por todos e dá mais tempo à rede", () => {
    const sent: TurnPacket[] = [];
    const lock = createLockstep("gray", ["red", "green"], (p) => sent.push(p));
    const delay = delayFor(3);
    expect(delay).toBeGreaterThan(DELAY);
    for (let turn = 0; turn < delay; turn++)
      expect(lock.advance(turn * TURN_STEPS, () => 1)).not.toBeNull();
    lock.receive("red", { turn: delay, orders: [] });
    expect(lock.advance(delay * TURN_STEPS, () => 1)).toBeNull();
    expect(lock.waitingFor()).toEqual(["green"]);
    lock.receive("green", { turn: delay, orders: [] });
    expect(lock.advance(delay * TURN_STEPS, () => 1)).not.toBeNull();
    expect(sent[0]?.turn).toBe(delay);
  });

  it("percebe quem ficou com o mundo diferente", () => {
    const lock = createLockstep("gray", ["red", "green"], () => undefined);
    const delay = delayFor(3);
    // Um resumo chega antes do meu, e os outros, depois.
    lock.receive("red", { turn: delay, orders: [], sum: 123 });
    lock.advance(0, () => 123);
    lock.receive("green", { turn: delay, orders: [], sum: 123 });
    expect([...lock.odd()]).toEqual([]);
    for (let turn = 1; turn <= CHECK_EVERY; turn++) {
      const last = turn === CHECK_EVERY;
      const packet = { turn: turn + delay, orders: [] };
      lock.receive("red", { ...packet, ...(last && { sum: 123 }) });
      lock.receive("green", { ...packet, ...(last && { sum: 9 }) });
      lock.advance(turn * TURN_STEPS, () => 123);
    }
    expect([...lock.odd()]).toEqual(["green"]);
  });

  it("ignora quem manda turnos muito à frente", () => {
    const lock = createLockstep("gray", ["red"], () => undefined);
    const wall = { kind: "buy", id: "wall" } as const;
    const limit = DELAY - 1 + MAX_AHEAD;
    for (const turn of [limit + 1, 1e6, Number.MAX_SAFE_INTEGER])
      lock.receive("red", { turn, orders: [wall], sum: 9 });
    // Até o limite, tudo chega; o que veio adiantado demais não foi guardado.
    for (let turn = DELAY; turn <= limit; turn++)
      lock.receive("red", { turn, orders: [] });
    for (let turn = 0; turn <= limit; turn++)
      expect(gangs(lock.advance(turn * TURN_STEPS, () => 1))).toEqual([]);
    const next = (limit + 1) * TURN_STEPS;
    expect(lock.advance(next, () => 1)).toBeNull();
    lock.receive("red", { turn: limit + 1, orders: [] });
    expect(gangs(lock.advance(next, () => 1))).toEqual([]);
  });

  it("quem saiu joga até o turno combinado, e aí vira computador", () => {
    const lock = createLockstep("gray", ["red"], () => undefined);
    for (let turn = 0; turn < DELAY; turn++)
      lock.advance(turn * TURN_STEPS, () => 1);
    lock.drop("red", DELAY + 1);
    // O pacote de antes do turno combinado ainda precisa chegar.
    expect(lock.advance(DELAY * TURN_STEPS, () => 1)).toBeNull();
    lock.receive("red", { turn: DELAY, orders: [{ kind: "buy", id: "wall" }] });
    const last = lock.advance(DELAY * TURN_STEPS, () => 1);
    expect(gangs(last)).toEqual(["red"]);
    expect(last?.left).toEqual([]);
    expect(lock.players()).toBe(2);
    const next = lock.advance((DELAY + 1) * TURN_STEPS, () => 1);
    expect(next?.left).toEqual(["red"]);
    expect(lock.players()).toBe(1);
  });

  it("sem conexão com ninguém, segue sozinho na hora e para de mandar", () => {
    const sent: TurnPacket[] = [];
    const lock = createLockstep("gray", ["red", "green"], (p) => sent.push(p));
    const delay = delayFor(3);
    for (let turn = 0; turn < delay; turn++)
      lock.advance(turn * TURN_STEPS, () => 1);
    expect(lock.advance(delay * TURN_STEPS, () => 1)).toBeNull();
    lock.alone();
    const before = sent.length;
    const turn = lock.advance(delay * TURN_STEPS, () => 1);
    expect(turn?.left).toEqual(["green", "red"]);
    expect(sent).toHaveLength(before);
  });
});

describe("mensagens da rede", () => {
  const turn = (order: unknown) =>
    parseMessage(JSON.stringify({ t: "turn", turn: 3, orders: [order] }));

  it("aceita as do jogo", () => {
    expect(turn({ kind: "move", ids: [1, 2], x: 10, y: 20 })).not.toBeNull();
    expect(turn({ kind: "buy", id: "wall" })).not.toBeNull();
    expect(parseMessage('{"t":"left"}')).toEqual({ t: "left" });
  });

  it("recusa o que está estragado ou fora do possível", () => {
    for (const bad of [
      { kind: "move", ids: [1], x: null, y: 2 },
      { kind: "move", ids: ["1"], x: 1, y: 2 },
      { kind: "move", ids: [1.5], x: 1, y: 2 },
      { kind: "move", ids: Array(2000).fill(1), x: 1, y: 2 },
      { kind: "attack", ids: [1], target: { kind: "base", gang: "blue" } },
      { kind: "buy", id: "__proto__" },
      { kind: "win" },
      null,
    ])
      expect(turn(bad)).toBeNull();
    expect(parseMessage("{quebrado")).toBeNull();
    expect(parseMessage("[]")).toBeNull();
    const pick = { cls: "dragon", look: "none" };
    const start = {
      t: "start",
      seed: 1,
      difficulty: "hard",
      blackout: false,
      you: 0,
    };
    const other = { cls: "wolf", look: "none" };
    const parse = (v: object) => parseMessage(JSON.stringify(v));
    expect(parse({ ...start, players: [pick, other] })).not.toBeNull();
    // A classe pode repetir. Uma que não existe, gente de menos e um lugar
    // que não existe, não.
    expect(parse({ ...start, players: [pick, pick] })).not.toBeNull();
    const odd = { cls: "red", look: "none" };
    expect(parse({ ...start, players: [pick, odd] })).toBeNull();
    expect(parse({ ...start, players: [pick] })).toBeNull();
    expect(parse({ ...start, players: [pick, other], you: 2 })).toBeNull();
    const seat = { ...pick, id: 1, away: false, same: true };
    expect(parse({ t: "room", you: 1, seats: [seat] })).not.toBeNull();
    expect(parse({ t: "room", you: 1, seats: Array(5).fill(seat) })).toBeNull();
    expect(parse({ t: "drop", gang: "blue", turn: 3 })).toBeNull();
  });
});
