import { describe, expect, it } from "vitest";
import { createAi, updateAi } from "../sim/ai";
import { checksum } from "../sim/checksum";
import { DEFAULT_CONFIG, GANG_IDS } from "../sim/config";
import { applyOrder, type GangOrder } from "../sim/orders";
import { createRandom } from "../sim/random";
import type { GangId } from "../sim/types";
import { createWorld, step } from "../sim/world";
import {
  CHECK_EVERY,
  createLockstep,
  DELAY,
  TURN_STEPS,
  type Lockstep,
  type TurnPacket,
} from "./lockstep";
import { parseMessage } from "./protocol";

/** Um computador da partida: o mundo dele, as IAs e o lockstep. */
function createSide(me: GangId, other: GangId, send: (p: TurnPacket) => void) {
  const world = createWorld(11, DEFAULT_CONFIG);
  const humans = [me, other];
  const ais = GANG_IDS.filter((g) => !humans.includes(g)).map((g) =>
    createAi(world, g, "hard"),
  );
  const lock = createLockstep(me, [other], send);
  return {
    world,
    lock,
    /** Tenta andar um passo; false se ficou esperando a rede. */
    step(): boolean {
      const orders = lock.advance(world.tick, () => checksum(world));
      if (!orders) return false;
      for (const { gang, order } of orders) applyOrder(world, gang, order);
      for (const ai of ais) updateAi(world, ai);
      step(world);
      return true;
    },
  };
}

const own = (side: ReturnType<typeof createSide>, gang: GangId): number[] =>
  [...side.world.units.values()]
    .filter((u) => u.gang === gang)
    .map((u) => u.id);

describe("lockstep", () => {
  it("dois lados com rede ruim terminam com o mesmo mundo", () => {
    // Uma rede de mentira: cada mensagem leva de 1 a 25 passos (até 0,4 s),
    // sem trocar a ordem, como no canal de verdade.
    const net = createRandom(5);
    const wires: {
      due: number;
      to: () => Lockstep;
      from: GangId;
      text: string;
    }[] = [];
    let now = 0;
    const wire = (from: GangId, to: () => Lockstep) => {
      let last = 0;
      return (packet: TurnPacket): void => {
        last = Math.max(last, now + net.int(1, 25));
        const text = JSON.stringify({ t: "turn", ...packet });
        wires.push({ due: last, to, from, text });
      };
    };
    const a = createSide(
      "green",
      "red",
      wire("green", () => b.lock),
    );
    const b = createSide(
      "red",
      "green",
      wire("red", () => a.lock),
    );

    const clicks = createRandom(9);
    const click = (side: typeof a, gang: GangId): void => {
      const size = side.world.map.size;
      const at = { x: clicks.next() * size, y: clicks.next() * size };
      const order: GangOrder =
        clicks.next() < 0.2
          ? { kind: "buy", id: "attack" }
          : clicks.next() < 0.3
            ? {
                kind: "attack",
                ids: own(side, gang),
                target: { kind: "base", gang: "purple" },
              }
            : { kind: "attackMove", ids: own(side, gang), ...at };
      side.lock.issue(order);
    };

    let waits = 0;
    const goal = 60 * 60;
    const sums = new Map<number, number>();
    for (; now < goal * 3; now++) {
      for (const w of wires.filter((w) => w.due <= now)) {
        const message = parseMessage(w.text);
        if (message?.t !== "turn") throw new Error("pacote recusado");
        w.to().receive(w.from, message);
      }
      for (let i = wires.length - 1; i >= 0; i--)
        if (wires[i]!.due <= now) wires.splice(i, 1);
      if (now % 40 === 0) click(a, "green");
      if (now % 55 === 0) click(b, "red");
      for (const side of [a, b]) {
        if (side.world.tick >= goal) continue;
        if (!side.step()) waits++;
        const { tick } = side.world;
        if (tick % 600 !== 0) continue;
        const sum = checksum(side.world);
        expect(sums.get(tick) ?? sum).toBe(sum);
        sums.set(tick, sum);
      }
    }
    expect(a.world.tick).toBe(goal);
    expect(b.world.tick).toBe(goal);
    expect(checksum(a.world)).toBe(checksum(b.world));
    expect(a.lock.desynced() || b.lock.desynced()).toBe(false);
    // A rede ruim fez a partida esperar, e as ordens chegaram a valer.
    expect(waits).toBeGreaterThan(0);
    expect(own(a, "red").length).toBeGreaterThan(0);
  }, 30_000);

  it("não começa um turno sem o pacote do outro", () => {
    const sent: TurnPacket[] = [];
    const lock = createLockstep("gray", ["red"], (p) => sent.push(p));
    const sum = () => 1;
    lock.issue({ kind: "buy", id: "speed" });
    for (let tick = 0; tick < DELAY * TURN_STEPS; tick++)
      expect(lock.advance(tick, sum)).toEqual([]);
    const tick = DELAY * TURN_STEPS;
    expect(lock.advance(tick, sum)).toBeNull();
    lock.receive("red", { turn: DELAY, orders: [{ kind: "buy", id: "wall" }] });
    // Na sequência das gangues, e não na de chegada.
    expect(lock.advance(tick, sum)?.map((o) => o.gang)).toEqual([
      "gray",
      "red",
    ]);
    expect(sent.map((p) => p.turn)).toEqual([2, 3, 4]);
  });

  it("percebe quando os mundos ficam diferentes", () => {
    const lock = createLockstep("gray", ["red"], () => undefined);
    lock.advance(0, () => 123);
    lock.receive("red", { turn: DELAY, orders: [], sum: 123 });
    expect(lock.desynced()).toBe(false);
    for (let turn = 1; turn <= CHECK_EVERY; turn++) {
      lock.receive("red", {
        turn: turn + DELAY,
        orders: [],
        ...(turn === CHECK_EVERY && { sum: 9 }),
      });
      lock.advance(turn * TURN_STEPS, () => 123);
    }
    expect(lock.desynced()).toBe(true);
  });

  it("quem saiu não segura a partida", () => {
    const lock = createLockstep("gray", ["red"], () => undefined);
    for (let turn = 0; turn < DELAY; turn++)
      lock.advance(turn * TURN_STEPS, () => 1);
    expect(lock.advance(DELAY * TURN_STEPS, () => 1)).toBeNull();
    lock.drop("red");
    expect(lock.advance(DELAY * TURN_STEPS, () => 1)).toEqual([]);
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
    const pick = { gang: "red", look: "none" };
    const start = { t: "start", seed: 1, difficulty: "hard", blackout: false };
    expect(
      parseMessage(JSON.stringify({ ...start, host: pick, guest: pick })),
    ).toBeNull();
  });
});
