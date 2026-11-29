// @vitest-environment happy-dom
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, createSimulation } from "../index";
import type { EngineError } from "../types";

// Coverage for createGame (R1) and the real-time loop (R2.2, R2.4, R2.5).
// requestAnimationFrame and performance.now are replaced so frames are driven by hand.

const STEP = 1000 / 60;

let frames: FrameRequestCallback[] = [];
let clock = 0;

beforeEach(() => {
  frames = [];
  clock = 0;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function canvas(): HTMLCanvasElement {
  const host = document.createElement("div");
  const c = document.createElement("canvas");
  host.appendChild(c);
  document.body.appendChild(host);
  return c;
}

/** Let start()'s asset preload promise settle. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Run the next queued animation frame at time `at` (ms). */
function frameAt(at: number): void {
  const cb = frames.shift();
  if (!cb) throw new Error("no frame was requested");
  clock = at;
  cb(at);
}

const valid = {
  meta: { title: "t", startScene: "a" },
  variables: { n: 0, held: 0 },
  entityTypes: { dot: { components: { shape: { w: 2, h: 2 } } } },
  scenes: [
    { id: "a", size: [100, 100], entities: [{ type: "dot", x: 5, y: 5 }] },
    { id: "b", size: [100, 100], entities: [] },
  ],
  rules: [
    { when: { event: "key", key: "Space" }, then: [{ do: "addVar", var: "n", by: 1 }] },
    {
      when: { event: "key", key: "Space", mode: "down" },
      then: [{ do: "addVar", var: "held", by: 1 }],
    },
  ],
};

describe("createGame (R1)", () => {
  it("R1.12: never throws, for any input, and destroy is always safe", () => {
    fc.assert(
      fc.property(fc.anything(), (json) => {
        const game = createGame(json, canvas());
        game.destroy();
        game.destroy();
      }),
      { numRuns: 100 },
    );
  });

  it("R1.12: an invalid game is inert; start() reports each validation error with its path", () => {
    const game = createGame({ meta: { title: "t" } }, canvas());
    const errors: EngineError[] = [];
    game.on("error", (e) => errors.push(e as EngineError));
    game.start();
    expect(errors.length).toBeGreaterThan(0);
    for (const e of errors) {
      expect(e.code).toBe("invalid-game");
      expect(e.path?.startsWith("/")).toBe(true);
    }
    expect(errors.map((e) => e.path)).toContain("/scenes");
    expect(game.getState().tick).toBe(0);
    expect(frames).toHaveLength(0);
  });

  it("R1.13: createSimulation throws on an invalid game, naming the first path", () => {
    expect(() => createSimulation({ meta: {} })).toThrow(/^Invalid game: \//);
  });

  it("R1.4, R1.7: start twice requests one loop; after destroy every call is ignored", async () => {
    const game = createGame(valid, canvas());
    game.start();
    game.start();
    await settle();
    expect(frames).toHaveLength(1);
    game.destroy();
    frames = [];
    game.start();
    await settle();
    expect(frames).toHaveLength(0);
  });

  it("R1.11: off() during an emit stops a later listener in the same emit", () => {
    const game = createGame(valid, canvas());
    const calls: string[] = [];
    const second = (): void => {
      calls.push("second");
    };
    game.on("sceneChanged", () => {
      calls.push("first");
      game.off("sceneChanged", second);
    });
    game.on("sceneChanged", second);
    game.setScene("b");
    expect(calls).toEqual(["first"]);
  });

  it("R1.6: restart goes back to tick 0 and the start scene", async () => {
    const game = createGame(valid, canvas());
    game.start();
    await settle();
    frameAt(STEP * 10);
    game.setScene("b");
    game.restart();
    expect(game.getState().tick).toBe(0);
    expect(game.getState().scene).toBe("a");
  });
});

describe("real-time loop (R2)", () => {
  it("R2.2: runs one tick per 1/60 s and at most 5 ticks per frame", async () => {
    const game = createGame(valid, canvas());
    game.start();
    await settle();
    frameAt(STEP * 3);
    expect(game.getState().tick).toBe(3);
    frameAt(STEP * 3 + 1000); // a 1 s stall: capped at 5 ticks, the rest is dropped
    expect(game.getState().tick).toBe(8);
    frameAt(STEP * 4 + 1000);
    expect(game.getState().tick).toBe(9);
  });

  it("R2.4: time spent hidden produces no catch-up ticks", async () => {
    const game = createGame(valid, canvas());
    game.start();
    await settle();
    frameAt(STEP);
    expect(game.getState().tick).toBe(1);
    clock = 60_000;
    document.dispatchEvent(new Event("visibilitychange"));
    // 20 ms after becoming visible: 1 tick. Without the reset this frame would run the 5-tick cap.
    frameAt(60_020);
    expect(game.getState().tick).toBe(2);
  });

  it("R2.5: in a multi-tick frame, only the first tick sees pressed; all of them see down", async () => {
    const game = createGame(valid, canvas());
    game.start();
    await settle();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    frameAt(STEP * 3);
    expect(game.getState().tick).toBe(3);
    expect(game.getState().vars["n"]).toBe(1);
    expect(game.getState().vars["held"]).toBe(3);
  });

  it("R20: game.on receives win from the simulation", async () => {
    const game = createGame(
      { ...valid, rules: [{ when: { event: "start" }, then: [{ do: "win" }] }] },
      canvas(),
    );
    const seen: string[] = [];
    game.on("win", () => seen.push("win"));
    game.start();
    await settle();
    frameAt(STEP);
    expect(seen).toEqual(["win"]);
  });
});
