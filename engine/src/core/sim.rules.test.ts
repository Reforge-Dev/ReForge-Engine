import { describe, expect, it } from "vitest";
import { createSimulation } from "../index";
import { createRegistry } from "../behaviors/index";
import type { EngineError, InputFrame, JsonObject } from "../types";
import { EMPTY_INPUT } from "../types";
import { Simulation } from "./sim";

// Coverage for the ended state (R2.10), the event cap (R2.11), rule handling (R15), timers,
// targets and selection (R17), tables (R19) and the game events (R20).

type Game = Record<string, unknown>;
type Sim = ReturnType<typeof createSimulation>;

const press = (...keys: string[]): InputFrame => ({ ...EMPTY_INPUT, pressed: keys, down: keys });

function run(sim: Sim, ticks: number, input = EMPTY_INPUT): void {
  for (let i = 0; i < ticks; i++) sim.step(input);
}

function errorsOf(sim: Sim): EngineError[] {
  const out: EngineError[] = [];
  sim.on("error", (e) => out.push(e as EngineError));
  return out;
}

const on = (key: string, then: JsonObject[]): JsonObject => ({ when: { event: "key", key }, then });

function game(rules: JsonObject[], over: Game = {}): Game {
  return {
    meta: { title: "t", startScene: "a" },
    variables: { n: 0 },
    entityTypes: {
      hero: {
        tags: ["hero"],
        components: { collider: { w: 4, h: 4 }, mover: { mode: "topdown", speed: 60 } },
      },
      box: { tags: ["box"], components: {} },
    },
    scenes: [
      {
        id: "a",
        size: [200, 200],
        entities: [
          { type: "hero", id: "h", x: 50, y: 50 },
          { type: "box", id: "b1", x: 10, y: 10, tags: ["marked"] },
          { type: "box", id: "b2", x: 20, y: 10 },
        ],
      },
      { id: "z", size: [50, 50], entities: [{ type: "box", id: "zb", x: 1, y: 1 }] },
    ],
    rules,
    ...over,
  };
}

describe("ended game (R2.10)", () => {
  it("stops tick, timers and movers after win, but still runs key rules", () => {
    const sim = createSimulation(
      game(
        [
          {
            when: { event: "start" },
            then: [{ do: "startTimer", id: "t", seconds: 0.1, repeat: true }],
          },
          { when: { event: "timer", id: "t" }, then: [{ do: "addVar", var: "timers", by: 1 }] },
          { when: { event: "tick" }, then: [{ do: "addVar", var: "ticks", by: 1 }] },
          on("KeyQ", [{ do: "win" }]),
          on("Space", [{ do: "addVar", var: "keys", by: 1 }]),
        ],
        { variables: { timers: 0, ticks: 0, keys: 0 } },
      ),
    );
    run(sim, 30);
    sim.step(press("KeyQ"));
    const frozen = { ...sim.vars };
    const x = sim.world.getById("h")?.x;
    for (let i = 0; i < 60; i++) sim.step(press("Space", "ArrowRight"));
    expect(sim.getState().ended).toBe("win");
    expect(sim.vars["timers"]).toBe(frozen["timers"]);
    expect(sim.vars["ticks"]).toBe(frozen["ticks"]);
    expect(sim.world.getById("h")?.x).toBe(x);
    expect(sim.vars["keys"]).toBe(60);
  });
});

describe("event cap (R2.11)", () => {
  it("cuts a self-triggering rule chain, reports event-loop once and keeps ticking", () => {
    const sim = createSimulation(
      game([
        { when: { event: "start" }, then: [{ do: "emit", name: "ping" }] },
        { when: { event: "custom", name: "ping" }, then: [{ do: "emit", name: "ping" }] },
      ]),
    );
    const errors = errorsOf(sim);
    run(sim, 3);
    expect(errors.map((e) => e.code)).toEqual(["event-loop"]);
    expect(sim.getState().tick).toBe(3);
  });
});

describe("rule handling (R15)", () => {
  it("R15.2: a rule with enabled false is skipped", () => {
    const sim = createSimulation(
      game([
        { when: { event: "start" }, enabled: false, then: [{ do: "addVar", var: "n", by: 1 }] },
        { when: { event: "start" }, enabled: true, then: [{ do: "addVar", var: "n", by: 10 }] },
      ]),
    );
    run(sim, 1);
    expect(sim.vars["n"]).toBe(10);
  });

  it("R15.9: an unknown condition fails its rule and is reported once; unknown events are ignored", () => {
    const sim = createSimulation(
      game([
        {
          when: { event: "tick" },
          if: [{ cond: "noSuchCondition" }],
          then: [{ do: "addVar", var: "n", by: 1 }],
        },
        { when: { event: "noSuchEvent" }, then: [{ do: "addVar", var: "n", by: 1 }] },
      ]),
    );
    const errors = errorsOf(sim);
    run(sim, 5);
    expect(sim.vars["n"]).toBe(0);
    expect(errors.map((e) => e.code)).toEqual(["unknown-condition"]);
  });

  it("R15.10: a throwing action is reported and the next action still runs", () => {
    const registry = createRegistry();
    registry.registerAction({
      name: "explode",
      label: "Throws",
      params: [],
      run: () => {
        throw new Error("boom");
      },
    });
    const sim = new Simulation(
      game([
        {
          when: { event: "start" },
          then: [{ do: "explode" }, { do: "setVar", var: "n", value: 7 }],
        },
      ]) as JsonObject,
      { registry },
    );
    const errors: EngineError[] = [];
    sim.on("error", (e) => errors.push(e as EngineError));
    sim.step();
    expect(errors).toEqual([{ code: "action-failed", message: "boom" }]);
    expect(sim.vars["n"]).toBe(7);
  });

  it("R15.11: varChanged fires when the value changes, not when it is set to the same value", () => {
    const sim = createSimulation(
      game(
        [
          on("Space", [{ do: "setVar", var: "x", value: 5 }]),
          { when: { event: "varChanged", var: "x" }, then: [{ do: "addVar", var: "n", by: 1 }] },
        ],
        { variables: { n: 0, x: 0 } },
      ),
    );
    sim.step(press("Space"));
    sim.step(press("Space"));
    sim.step(press("Space"));
    expect(sim.vars["n"]).toBe(1);
  });
});

describe("timers (R17)", () => {
  const timerRules = (extra: JsonObject[] = []): JsonObject[] => [
    { when: { event: "start" }, then: [{ do: "startTimer", id: "t", seconds: 1 }] },
    {
      when: { event: "timer", id: "t" },
      then: [
        { do: "setVar", var: "firedAt", value: "$tick" },
        { do: "addVar", var: "n", by: 1 },
      ],
    },
    ...extra,
  ];

  it("R17.1: a 1 s timer fires once, 60 ticks after it started", () => {
    const sim = createSimulation(game(timerRules()));
    run(sim, 200);
    expect(sim.vars["firedAt"]).toBe(60);
    expect(sim.vars["n"]).toBe(1);
  });

  it("R17.2: starting a timer with the same id replaces it", () => {
    const sim = createSimulation(
      game(timerRules([on("KeyR", [{ do: "startTimer", id: "t", seconds: 1 }])])),
    );
    run(sim, 30);
    sim.step(press("KeyR")); // tick 30
    run(sim, 200);
    expect(sim.vars["firedAt"]).toBe(90);
    expect(sim.vars["n"]).toBe(1);
  });

  it("R17.4: a repeating timer restarts from its full period", () => {
    const sim = createSimulation(
      game([
        {
          when: { event: "start" },
          then: [{ do: "startTimer", id: "r", seconds: 0.5, repeat: true }],
        },
        { when: { event: "timer", id: "r" }, then: [{ do: "addVar", var: "n", by: 1 }] },
      ]),
    );
    run(sim, 181);
    expect(sim.vars["n"]).toBe(6);
  });

  it("R17.5, R17.6: stopTimer stops it, and a timer on a destroyed entity is dropped", () => {
    const sim = createSimulation(
      game([
        {
          when: { event: "start" },
          then: [
            { do: "startTimer", id: "own", seconds: 1, target: "b1" },
            { do: "startTimer", id: "stopme", seconds: 1 },
          ],
        },
        {
          when: { event: "tick" },
          if: [{ cond: "timerRunning", id: "own", target: "b1" }],
          then: [{ do: "addVar", var: "n", by: 1 }],
        },
        on("KeyS", [{ do: "stopTimer", id: "stopme" }]),
        on("KeyX", [{ do: "destroy", target: "b1" }]),
        {
          when: { event: "timer", id: "own" },
          then: [{ do: "setVar", var: "fired", value: true }],
        },
        {
          when: { event: "timer", id: "stopme" },
          then: [{ do: "setVar", var: "fired", value: true }],
        },
      ]),
    );
    run(sim, 10);
    expect(sim.vars["n"]).toBe(10);
    sim.step(press("KeyS"));
    sim.step(press("KeyX"));
    expect(sim.getState().timers).toEqual([]);
    run(sim, 100);
    expect(sim.vars["fired"] ?? null).toBeNull();
  });
});

describe("targets and selection (R17)", () => {
  it("R17.7: targets resolve by id, type, tag:x and bare tag; self/other/selected need a scope", () => {
    const sim = createSimulation(game([]));
    const ids = (spec: string): string[] => sim.targets(spec, {}).map((e) => e.id);
    expect(ids("b1")).toEqual(["b1"]);
    expect(ids("box")).toEqual(["b1", "b2"]);
    expect(ids("tag:marked")).toEqual(["b1"]);
    expect(ids("marked")).toEqual(["b1"]);
    expect(ids("tag:box")).toEqual(["b1", "b2"]);
    expect(ids("self")).toEqual([]);
    expect(ids("selected")).toEqual([]);
    expect(ids("")).toEqual([]);
  });

  it("R17.8: one entity is selected at a time; destroy and scene change clear it", () => {
    const sim = createSimulation(
      game([
        on("Digit1", [{ do: "selectEntity", target: "b1" }]),
        on("Digit2", [{ do: "selectEntity", target: "b2" }]),
        on("Digit3", [{ do: "destroy", target: "selected" }]),
        on("Digit4", [{ do: "clearSelection" }]),
        on("Digit5", [{ do: "changeScene", scene: "z" }]),
      ]),
    );
    const tagged = (): string[] => sim.world.queryByTag("selected").map((e) => e.id);
    sim.step(press("Digit1"));
    expect(sim.getState().selected).toBe("b1");
    sim.step(press("Digit2"));
    expect(tagged()).toEqual(["b2"]);
    sim.step(press("Digit3"));
    expect(sim.getState().selected).toBeNull();
    expect(sim.world.getById("b2")).toBeUndefined();
    sim.step(press("Digit1"));
    sim.step(press("Digit4"));
    expect(tagged()).toEqual([]);
    sim.step(press("Digit1"));
    sim.step(press("Digit5"));
    expect(sim.getState().selected).toBeNull();
  });

  it("R17.9: forEach runs per match with self = match and other = the outer self, after its if", () => {
    const sim = createSimulation(
      game([
        {
          when: { event: "start" },
          then: [{ do: "startTimer", id: "go", seconds: 0.1, target: "h" }],
        },
        {
          when: { event: "timer", id: "go" },
          then: [
            {
              do: "forEach",
              target: "box",
              if: [{ cond: "hasTag", tag: "marked" }],
              then: [{ do: "setProp", prop: "owner", value: "$other.id" }],
            },
          ],
        },
      ]),
    );
    run(sim, 10);
    expect(sim.world.getById("b1")?.props["owner"]).toBe("h");
    expect(sim.world.getById("b2")?.props["owner"]).toBeUndefined();
  });
});

describe("tables (R19)", () => {
  const tableGame = (action: JsonObject, tables: JsonObject = {}): Game =>
    game([{ when: { event: "start" }, then: [action] }], {
      variables: { count: 0 },
      tables,
    });

  it("R19.3: a missing table is reported once and does nothing", () => {
    const sim = createSimulation(tableGame({ do: "spawnFromTable", table: "none" }));
    const errors = errorsOf(sim);
    run(sim, 3);
    expect(errors.map((e) => e.code)).toEqual(["unknown-table"]);
    expect(sim.world.queryByTag("occupied")).toEqual([]);
  });

  it("R19.5, R19.7: marks a free host, sets status and countVar; no free host means no change", () => {
    const sim = createSimulation(
      game(
        [
          on("Space", [
            {
              do: "spawnFromTable",
              table: "rows",
              status: "busy",
              countVar: "count",
              markTag: "taken",
            },
          ]),
        ],
        { variables: { count: 0 }, tables: { rows: [{ id: "r", hosts: ["b1"] }] } },
      ),
    );
    sim.step(press("Space"));
    const host = sim.world.getById("b1");
    expect(host?.tags.has("taken")).toBe(true);
    expect(host?.props["status"]).toBe("busy");
    expect(host?.props["row"]).toEqual({ id: "r", hosts: ["b1"] });
    expect(sim.vars["count"]).toBe(1);
    sim.step(press("Space")); // b1 is taken, and it is the only host
    expect(sim.vars["count"]).toBe(1);
  });
});

describe("game events (R20)", () => {
  it("R20.2: only the first of win or lose counts", () => {
    const sim = createSimulation(
      game([{ when: { event: "start" }, then: [{ do: "win" }, { do: "lose" }] }]),
    );
    const seen: string[] = [];
    sim.on("win", () => seen.push("win"));
    sim.on("lose", () => seen.push("lose"));
    run(sim, 3);
    expect(seen).toEqual(["win"]);
    expect(sim.getState().ended).toBe("win");
  });

  it("R20.3: sceneChanged carries the id on changeScene and on reset", () => {
    const sim = createSimulation(game([on("Space", [{ do: "changeScene", scene: "z" }])]));
    const seen: unknown[] = [];
    sim.on("sceneChanged", (id) => seen.push(id));
    sim.step(press("Space"));
    sim.reset();
    expect(seen).toEqual(["z", "a"]);
  });

  it("R20.5, R20.6: sound and text carry their payloads; text is also logged to messages", () => {
    const sim = createSimulation(
      game([
        {
          when: { event: "start" },
          then: [
            { do: "playSound", sound: "assets/hit.wav" },
            { do: "showText", text: "n is {n}" },
          ],
        },
      ]),
    );
    const sounds: unknown[] = [];
    const texts: unknown[] = [];
    sim.on("sound", (p) => sounds.push(p));
    sim.on("text", (p) => texts.push(p));
    sim.step();
    expect(sounds).toEqual([{ sound: "assets/hit.wav" }]);
    expect(texts).toEqual([{ text: "n is 0" }]);
    expect(sim.getState().logs["messages"]).toEqual(["n is 0"]);
  });

  it("R20.4: the same error is reported once", () => {
    const sim = createSimulation(game([{ when: { event: "tick" }, then: [{ do: "nope" }] }]));
    const errors = errorsOf(sim);
    run(sim, 20);
    expect(errors).toEqual([{ code: "unknown-action", message: 'There is no action "nope".' }]);
  });

  it("R20.7: a throwing listener is reported and the other listeners still run", () => {
    const sim = createSimulation(game([{ when: { event: "start" }, then: [{ do: "win" }] }]));
    const errors = errorsOf(sim);
    const calls: string[] = [];
    sim.on("win", () => {
      throw new Error("listener broke");
    });
    sim.on("win", () => calls.push("second"));
    sim.step();
    expect(calls).toEqual(["second"]);
    expect(errors).toEqual([{ code: "listener-threw", message: "listener broke" }]);
  });
});
