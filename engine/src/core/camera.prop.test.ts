import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSimulation } from "../index";

// R7.5 and R7.6: camera follow. The view stays inside the scene and keeps the target in view.

function game(size: [number, number], at: [number, number], camera?: unknown) {
  return {
    meta: { title: "t", startScene: "s", ...(camera === undefined ? {} : { camera }) },
    entityTypes: { dot: { tags: ["hero"], components: { shape: { w: 2, h: 2 } } } },
    scenes: [{ id: "s", size, entities: [{ type: "dot", x: at[0], y: at[1] }] }],
  };
}

const sceneArb = fc
  .tuple(fc.integer({ min: 1, max: 1000 }), fc.integer({ min: 1, max: 1000 }))
  .chain(([w, h]) =>
    fc.record({
      size: fc.constant<[number, number]>([w, h]),
      at: fc.tuple(fc.integer({ min: 0, max: w }), fc.integer({ min: 0, max: h })),
      view: fc.tuple(fc.integer({ min: 1, max: 800 }), fc.integer({ min: 1, max: 800 })),
    }),
  );

describe("camera follow (properties)", () => {
  it("R7.5: the view is inside the scene, capped at its size, and contains the target", () => {
    fc.assert(
      fc.property(sceneArb, ({ size, at, view }) => {
        const sim = createSimulation(game(size, at, { follow: "hero", view }));
        const v = sim.renderState().view;
        expect(v.w).toBe(Math.min(size[0], view[0]));
        expect(v.h).toBe(Math.min(size[1], view[1]));
        expect(v.x).toBeGreaterThanOrEqual(0);
        expect(v.y).toBeGreaterThanOrEqual(0);
        expect(v.x + v.w).toBeLessThanOrEqual(size[0] + 1e-9);
        expect(v.y + v.h).toBeLessThanOrEqual(size[1] + 1e-9);
        expect(at[0]).toBeGreaterThanOrEqual(v.x - 1e-9);
        expect(at[0]).toBeLessThanOrEqual(v.x + v.w + 1e-9);
        expect(at[1]).toBeGreaterThanOrEqual(v.y - 1e-9);
        expect(at[1]).toBeLessThanOrEqual(v.y + v.h + 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it("R7.5: the view is centered on the target whenever the scene allows it", () => {
    const sim = createSimulation(
      game([1000, 1000], [500, 400], { follow: "hero", view: [200, 100] }),
    );
    expect(sim.renderState().view).toEqual({ x: 400, y: 350, w: 200, h: 100 });
  });

  it("R7.6: with no camera, or no entity with the tag, the view is the whole scene", () => {
    fc.assert(
      fc.property(sceneArb, fc.boolean(), ({ size, at, view }, withCamera) => {
        const camera = withCamera ? { follow: "nobody", view } : undefined;
        const v = createSimulation(game(size, at, camera)).renderState().view;
        expect(v).toEqual({ x: 0, y: 0, w: size[0], h: size[1] });
      }),
    );
  });
});
