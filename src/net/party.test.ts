// A prova de fogo do multiplayer: computadores completos (sala, turnos, mundo
// e IAs) jogando por uma rede ruim, com gente saindo no meio.

import { describe, expect, it } from "vitest";
import { createAi, updateAi, type Ai } from "../sim/ai";
import { checksum } from "../sim/checksum";
import { DEFAULT_CONFIG, GANG_IDS } from "../sim/config";
import { draft } from "../sim/draft";
import { applyOrder } from "../sim/orders";
import { createRandom } from "../sim/random";
import type { ClassId, GangId, World } from "../sim/types";
import { createWorld, step } from "../sim/world";
import type { Link } from "./link";
import { createLockstep, type Lockstep } from "./lockstep";
import {
  createGuestRoom,
  createHostRoom,
  type Room,
  type RoomEvents,
  type Start,
} from "./room";
import { wire } from "./testWire";

type Side = {
  gang: GangId;
  room: Room;
  link: Link | null;
  world: World;
  lock: Lockstep;
  ais: Ai[];
  /** false depois de fechar o jogo ou voltar para a sala. */
  playing: boolean;
  taken: string[];
};

describe("partida de quatro pessoas", () => {
  it("segue igual para todos, mesmo com gente saindo", () => {
    // Cada mensagem leva de 1 a 14 passos por trecho, sem trocar a ordem.
    const net = createRandom(5);
    const mail: { due: number; send: () => void }[] = [];
    let now = 0;
    const slowWire = (): [Link, Link] => {
      const last = [0, 0];
      return wire((send, from) => {
        last[from] = Math.max(last[from]!, now + net.int(1, 14));
        mail.push({ due: last[from]!, send });
      });
    };
    const deliver = (): void => {
      // Entregar pode gerar mensagens novas, que ficam para depois.
      const ready = mail.filter((m) => m.due <= now);
      for (let i = mail.length - 1; i >= 0; i--)
        if (mail[i]!.due <= now) mail.splice(i, 1);
      for (const m of ready) m.send();
    };

    const sides: Side[] = [];
    const seat = (
      make: (events: RoomEvents) => Room,
      link: Link | null,
    ): void => {
      const side = { link, playing: false, taken: [] } as unknown as Side;
      side.room = make({
        onChange: () => undefined,
        onStart(start: Start) {
          const { gangs: humans, classes } = draft(
            start.seed,
            start.players.map((p) => p.cls),
          );
          side.gang = humans[start.you]!;
          side.world = createWorld(start.seed, DEFAULT_CONFIG, classes);
          side.ais = GANG_IDS.filter((g) => !humans.includes(g)).map((g) =>
            createAi(side.world, g, start.difficulty),
          );
          side.lock = createLockstep(
            side.gang,
            humans.filter((g) => g !== side.gang),
            (packet) => side.room.sendTurn(packet),
          );
          side.playing = true;
        },
        onTurn: (gang, packet) => side.lock.receive(gang, packet),
        onDrop: (gang, turn) => side.lock.drop(gang, turn),
        onAlone: () => side.lock.alone(),
        onClosed: () => undefined,
      });
      sides.push(side);
    };
    const looks = {};
    seat((e) => createHostRoom("a", { cls: "dragon", looks }, e), null);
    const host = sides[0]!.room as ReturnType<typeof createHostRoom>;
    for (const cls of ["wolf", "dragon", "snake"] as const) {
      const [left, right] = slowWire();
      host.join(left);
      seat((e) => createGuestRoom(right, "a", { cls, looks }, e), right);
    }
    for (; !host.canStart() || host.seats().length < 4; now++) deliver();
    host.start({ difficulty: "hard", blackout: false }, 11);

    // Duas pessoas com a mesma classe. Cores diferentes, e todos os
    // computadores com o mesmo mapa de quem é o quê.
    const picks = ["dragon", "wolf", "dragon", "snake"];
    for (const until = now + 60; now < until; now++) deliver();
    expect(new Set(sides.map((s) => s.gang)).size).toBe(4);
    const roles: Record<GangId, ClassId> = { ...sides[0]!.world.classes };
    expect(sides.map((s) => roles[s.gang])).toEqual(picks);
    for (const { world } of sides) expect(world.classes).toEqual(roles);

    const clicks = createRandom(9);
    const click = ({ world, lock, gang }: Side): void => {
      const size = world.map.size;
      const ids = [...world.units.values()]
        .filter((u) => u.gang === gang)
        .map((u) => u.id);
      lock.issue(
        clicks.next() < 0.2
          ? { kind: "buy", id: "attack" }
          : {
              kind: "attackMove",
              ids,
              x: clicks.next() * size,
              y: clicks.next() * size,
            },
      );
    };
    const sums = new Map<number, number>();
    let compared = 0;
    let waits = 0;
    const advance = (side: Side): void => {
      const { world, lock, ais } = side;
      const turn = lock.advance(world.tick, () => checksum(world));
      if (!turn) return void waits++;
      for (const gang of turn.left) {
        side.taken.push(`${gang} ${world.tick}`);
        ais.push(createAi(world, gang, "hard"));
      }
      for (const { gang, order } of turn.orders) applyOrder(world, gang, order);
      for (const ai of ais) updateAi(world, ai);
      step(world);
      if (world.tick % 120 !== 0) return;
      const sum = checksum(world);
      if (sums.has(world.tick)) compared++;
      expect(sums.get(world.tick) ?? sum).toBe(sum);
      sums.set(world.tick, sum);
    };

    const goal = 60 * 40;
    const left = () => sides.filter((s) => s.playing);
    for (; left().some((s) => s.world.tick < goal) && now < goal * 4; now++) {
      deliver();
      // Um convidado fecha o navegador; depois, o dono volta para a sala.
      if (sides[2]!.playing && sides[0]!.world.tick > 60 * 12) {
        sides[2]!.playing = false;
        sides[2]!.link!.close();
      }
      if (sides[0]!.playing && sides[0]!.world.tick > 60 * 25) {
        sides[0]!.playing = false;
        host.leaveMatch();
      }
      for (const [i, side] of left().entries()) {
        if (now % 45 === i * 7) click(side);
        if (side.world.tick < goal) advance(side);
      }
    }

    const [one, two] = [sides[1]!, sides[3]!];
    expect(left()).toEqual([one, two]);
    expect([one.world.tick, two.world.tick]).toEqual([goal, goal]);
    expect(checksum(one.world)).toBe(checksum(two.world));
    // Quem saiu muda de comando, e não de classe.
    for (const { world } of [one, two]) expect(world.classes).toEqual(roles);
    // Os dois entregaram as gangues ao computador nos mesmos passos.
    expect(one.taken).toEqual(two.taken);
    expect(one.taken.map((t) => t.split(" ")[0])).toEqual([
      sides[2]!.gang,
      sides[0]!.gang,
    ]);
    expect(sides.flatMap((s) => [...s.lock.odd()])).toEqual([]);
    expect(waits).toBeGreaterThan(0);
    expect(compared).toBeGreaterThan(30);
  }, 60_000);
});
