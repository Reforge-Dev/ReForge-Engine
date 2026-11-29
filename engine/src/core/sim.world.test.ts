import { describe, expect, it } from "vitest";
import { createSimulation } from "../index";
import type { EngineError, InputFrame, JsonObject } from "../types";
import { EMPTY_INPUT } from "../types";

// Coverage for scenes (R5), key names (R6.2), collisions (R9.5), AI (R9.11), health (R9.12),
// inventory (R9.13), log length (R18.11) and getState isolation (R1.8).

type Game = Record<string, unknown>;

const press = (...keys: string[]): InputFrame => ({ ...EMPTY_INPUT, pressed: keys, down: keys });
const hold = (...keys: string[]): InputFrame => ({ ...EMPTY_INPUT, down: keys });

function run(sim: ReturnType<typeof createSimulation>, ticks: number, input = EMPTY_INPUT): void {
  for (let i = 0; i < ticks; i++) sim.step(input);
}

function errorsOf(sim: ReturnType<typeof createSimulation>): EngineError[] {
  const out: EngineError[] = [];
  sim.on("error", (e) => out.push(e as EngineError));
  return out;
}

function game(over: Game = {}): Game {
  return {
    meta: { title: "t", startScene: "a" },
    variables: { n: 0 },
    entityTypes: {
      hero: {
        tags: ["hero"],
        props: { name: "default", rank: 1 },
        components: {
          shape: { w: 4, h: 4, color: "#111111" },
          collider: { w: 10, h: 10, offset: [1, 1] },
        },
      },
      coin: { tags: ["coin"], components: { collider: { w: 10, h: 10 } } },
      wanderer: { components: { mover: {} } },
    },
    scenes: [
      { id: "a", size: [200, 200], entities: [{ type: "hero", x: 10, y: 10 }] },
      { id: "b", size: [100, 100], entities: [] },
    ],
    rules: [],
    ...over,
  };
}

describe("scenes", () => {
  it("R5.6: an unknown scene reports unknown-scene and keeps the current scene", () => {
    const sim = createSimulation(game());
    const errors = errorsOf(sim);
    const before = sim.getState().entities;
    expect(sim.loadScene("nope")).toBe(false);
    expect(sim.sceneId).toBe("a");
    expect(sim.getState().entities).toEqual(before);
    expect(errors.map((e) => e.code)).toEqual(["unknown-scene"]);
  });

  it("R5.7: spawning an unknown entity type is skipped and reported with a path", () => {
    const sim = createSimulation(
      game({ rules: [{ when: { event: "start" }, then: [{ do: "spawn", type: "nothing" }] }] }),
    );
    const errors = errorsOf(sim);
    run(sim, 1);
    expect(sim.world.count()).toBe(1);
    expect(errors).toEqual([
      {
        code: "unknown-entity-type",
        message: 'There is no entity type "nothing".',
        path: "/spawn/nothing",
      },
    ]);
  });

  it("R5.8: an empty scene loads and keeps running", () => {
    const sim = createSimulation(game({ meta: { title: "t", startScene: "b" } }));
    run(sim, 10);
    expect(sim.world.count()).toBe(0);
    expect(sim.getState().tick).toBe(10);
  });

  it("R5.2: instances deep-merge components over the type, replace arrays, union tags, fill defaults", () => {
    const sim = createSimulation(
      game({
        scenes: [
          {
            id: "a",
            size: [100, 100],
            entities: [
              {
                type: "hero",
                x: 1,
                y: 2,
                tags: ["extra"],
                components: { shape: { color: "#222222" }, collider: { offset: [5, 5] } },
              },
              { type: "wanderer", x: 0, y: 0 },
            ],
          },
        ],
      }),
    );
    const [hero, wanderer] = sim.world.all();
    expect(hero?.components["shape"]).toMatchObject({ w: 4, h: 4, color: "#222222", kind: "rect" });
    expect(hero?.components["collider"]?.["offset"]).toEqual([5, 5]);
    expect([...(hero?.tags ?? [])].sort()).toEqual(["extra", "hero"]);
    // mover: {} on the type gets the registry defaults.
    expect(wanderer?.components["mover"]).toMatchObject({ mode: "topdown", speed: 90 });
  });

  it("R5.3: every entity owns its component objects, and the game JSON is not changed", () => {
    const json = game({
      scenes: [
        {
          id: "a",
          size: [100, 100],
          entities: [
            { type: "hero", x: 1, y: 1 },
            { type: "hero", x: 2, y: 2 },
          ],
        },
      ],
    });
    const before = JSON.stringify(json);
    const sim = createSimulation(json);
    const [first, second] = sim.world.all();
    (first?.components["shape"] as JsonObject)["w"] = 99;
    expect(second?.components["shape"]?.["w"]).toBe(4);
    expect(JSON.stringify(json)).toBe(before);
  });

  it("R5.4: extra instance keys become props over the type's props", () => {
    const sim = createSimulation(
      game({
        scenes: [
          {
            id: "a",
            size: [100, 100],
            entities: [{ type: "hero", x: 1, y: 1, name: "Ada", kind: "boss", links: ["x"] }],
          },
        ],
      }),
    );
    expect(sim.world.all()[0]?.props).toEqual({ name: "Ada", rank: 1, kind: "boss", links: ["x"] });
  });

  it("R5.10, R5.1: global timers survive a scene change; timers on entities are dropped", () => {
    const sim = createSimulation(
      game({
        rules: [
          {
            when: { event: "start" },
            then: [
              { do: "startTimer", id: "global", seconds: 10 },
              { do: "startTimer", id: "owned", seconds: 10, target: "hero" },
              { do: "changeScene", scene: "b" },
            ],
          },
        ],
      }),
    );
    run(sim, 1);
    expect(sim.getState().timers.map((t) => t.id)).toEqual(["global"]);
  });
});

describe("keys", () => {
  it("R6.2: key names match regardless of case and the Key prefix", () => {
    const sim = createSimulation(
      game({
        rules: [
          { when: { event: "key", key: "space" }, then: [{ do: "addVar", var: "n", by: 1 }] },
          { when: { event: "key", key: "e" }, then: [{ do: "addVar", var: "n", by: 10 }] },
          {
            when: { event: "key", key: "ArrowUp", mode: "down" },
            then: [{ do: "addVar", var: "n", by: 100 }],
          },
        ],
      }),
    );
    sim.step(press("Space"));
    sim.step(press("KeyE"));
    run(sim, 3, hold("ArrowUp"));
    expect(sim.vars["n"]).toBe(311);
  });
});

describe("collisions", () => {
  it("R9.5: collide fires once per touch and again after the pair separates", () => {
    const sim = createSimulation(
      game({
        scenes: [
          {
            id: "a",
            size: [200, 200],
            entities: [
              { type: "hero", x: 10, y: 10 },
              { type: "coin", x: 100, y: 10 },
            ],
          },
        ],
        rules: [
          {
            when: { event: "collide", a: "hero", b: "coin" },
            then: [{ do: "addVar", var: "n", by: 1 }],
          },
          { when: { event: "key", key: "KeyD" }, then: [{ do: "move", target: "hero", x: 100 }] },
          { when: { event: "key", key: "KeyA" }, then: [{ do: "move", target: "hero", x: 10 }] },
        ],
      }),
    );
    sim.step(press("KeyD")); // moves during rules, after this tick's collision pass
    run(sim, 5);
    expect(sim.vars["n"]).toBe(1);
    sim.step(press("KeyA"));
    run(sim, 2);
    sim.step(press("KeyD"));
    run(sim, 3);
    expect(sim.vars["n"]).toBe(2);
  });
});

describe("ai", () => {
  const aiGame = (ai: JsonObject, at = 100): Game =>
    game({
      entityTypes: {
        hero: { tags: ["hero"], components: {} },
        bot: { components: { ai } },
      },
      scenes: [
        {
          id: "a",
          size: [400, 100],
          entities: [
            { type: "hero", x: 10, y: 50 },
            { type: "bot", x: at, y: 50 },
          ],
        },
      ],
    });
  const botX = (sim: ReturnType<typeof createSimulation>): number => sim.world.all()[1]?.x ?? NaN;

  it("R9.11: chase moves toward the target at speed px/s, flee moves away", () => {
    const chase = createSimulation(aiGame({ mode: "chase", speed: 30, target: "hero" }));
    run(chase, 60);
    expect(botX(chase)).toBeCloseTo(70, 6);
    const flee = createSimulation(aiGame({ mode: "flee", speed: 30, target: "hero" }));
    run(flee, 60);
    expect(botX(flee)).toBeCloseTo(130, 6);
  });

  it("R9.11: chase ignores targets beyond range", () => {
    const sim = createSimulation(aiGame({ mode: "chase", speed: 30, target: "hero", range: 50 }));
    run(sim, 60);
    expect(botX(sim)).toBe(100);
  });

  it("R9.11: patrol walks to each point in turn", () => {
    const sim = createSimulation(
      aiGame({
        mode: "patrol",
        speed: 60,
        points: [
          [130, 50],
          [100, 50],
        ],
      }),
    );
    run(sim, 30);
    expect(botX(sim)).toBeCloseTo(130, 6);
    run(sim, 30);
    expect(botX(sim)).toBeCloseTo(100, 6);
  });
});

describe("health and inventory", () => {
  const hpGame = (): Game =>
    game({
      variables: { deaths: 0 },
      entityTypes: { hero: { tags: ["hero"], components: { health: { max: 3 } } } },
      rules: [
        {
          when: { event: "key", key: "KeyH" },
          then: [{ do: "damage", target: "hero", amount: 1 }],
        },
        { when: { event: "key", key: "KeyJ" }, then: [{ do: "heal", target: "hero", amount: 10 }] },
        { when: { event: "died", target: "hero" }, then: [{ do: "addVar", var: "deaths", by: 1 }] },
      ],
    });
  const hp = (sim: ReturnType<typeof createSimulation>): unknown =>
    sim.world.all()[0]?.components["health"]?.["hp"];

  it("R9.12: damage stops at 0, died fires once on reaching 0, heal is capped at max", () => {
    const sim = createSimulation(hpGame());
    for (let i = 0; i < 5; i++) sim.step(press("KeyH"));
    expect(hp(sim)).toBe(0);
    expect(sim.vars["deaths"]).toBe(1);
    sim.step(press("KeyJ"));
    expect(hp(sim)).toBe(3);
    for (let i = 0; i < 3; i++) sim.step(press("KeyH"));
    expect(sim.vars["deaths"]).toBe(2);
  });

  it("R9.13: giveItem, takeItem (never below 0) and hasItem", () => {
    const sim = createSimulation(
      game({
        variables: { has: false },
        rules: [
          {
            when: { event: "key", key: "KeyG" },
            then: [{ do: "giveItem", target: "hero", item: "gem", count: 2 }],
          },
          {
            when: { event: "key", key: "KeyT" },
            then: [{ do: "takeItem", target: "hero", item: "gem", count: 5 }],
          },
          { when: { event: "tick" }, then: [{ do: "setVar", var: "has", value: false }] },
          {
            when: { event: "tick" },
            if: [{ cond: "hasItem", target: "hero", item: "gem", count: 2 }],
            then: [{ do: "setVar", var: "has", value: true }],
          },
        ],
      }),
    );
    sim.step(press("KeyG"));
    sim.step(EMPTY_INPUT);
    expect(sim.vars["has"]).toBe(true);
    sim.step(press("KeyT"));
    sim.step(EMPTY_INPUT);
    expect(sim.vars["has"]).toBe(false);
    expect(sim.world.all()[0]?.components["inventory"]?.["items"]).toEqual({ gem: 0 });
  });
});

describe("logs and state", () => {
  it("R18.11: a log keeps its newest 200 lines", () => {
    const sim = createSimulation(
      game({
        rules: [
          {
            when: { event: "tick" },
            then: [
              { do: "addVar", var: "n", by: 1 },
              { do: "log", text: "line {n}" },
            ],
          },
        ],
      }),
    );
    run(sim, 250);
    const lines = sim.getState().logs["log"] ?? [];
    expect(lines).toHaveLength(200);
    expect(lines[0]).toBe("line 51");
    expect(lines.at(-1)).toBe("line 250");
  });

  it("R1.8: mutating a getState() snapshot does not change the game", () => {
    const sim = createSimulation(game());
    run(sim, 2);
    const snapshot = sim.getState();
    const copy = JSON.parse(JSON.stringify(snapshot)) as unknown;
    snapshot.vars["n"] = 99;
    const first = snapshot.entities[0];
    if (first) {
      first.x = 999;
      first.tags.push("hacked");
      (first.components["shape"] as JsonObject)["w"] = 0;
    }
    snapshot.open.push("x");
    expect(sim.getState()).toEqual(copy);
  });
});
