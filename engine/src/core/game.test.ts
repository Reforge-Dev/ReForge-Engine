// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "../index";

// Coverage for createGame (R1) and the real-time loop (R2.2, R2.4, R2.5).
// requestAnimationFrame and performance.now are replaced so frames are driven by hand.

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
});
