import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Rng } from "./rng";

// R3: seeded mulberry32. Property P10 (design.md section 8).

const seedArb = fc.integer({ min: 0, max: 0xffffffff });
const draw = (rng: Rng, n: number): number[] => Array.from({ length: n }, () => rng.next());

describe("Rng (properties)", () => {
  it("R3.2: the same seed gives the same sequence", () => {
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 1, max: 200 }), (seed, n) => {
        expect(draw(new Rng(seed), n)).toEqual(draw(new Rng(seed), n));
      }),
    );
  });

  it("R3.1: next() is always in [0, 1)", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        for (const v of draw(new Rng(seed), 100)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }),
    );
  });

  it("R3.3: a restored state continues the sequence exactly", () => {
    fc.assert(
      fc.property(seedArb, fc.nat(100), fc.integer({ min: 1, max: 100 }), (seed, skip, n) => {
        const a = new Rng(seed);
        draw(a, skip);
        const saved = a.getState();
        const expected = draw(a, n);
        const b = new Rng(12345);
        b.setState(saved);
        expect(draw(b, n)).toEqual(expected);
      }),
    );
  });

  it("R3.1: int(min, max) is an integer inside both bounds, in either argument order", () => {
    fc.assert(
      fc.property(
        seedArb,
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        (seed, a, b) => {
          const rng = new Rng(seed);
          const lo = Math.min(a, b);
          const hi = Math.max(a, b);
          for (let i = 0; i < 20; i++) {
            const v = rng.int(a, b);
            expect(Number.isInteger(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(lo);
            expect(v).toBeLessThanOrEqual(hi);
          }
        },
      ),
    );
  });

  it("R3.1: pick() returns an element of the list, or undefined for an empty list", () => {
    fc.assert(
      fc.property(seedArb, fc.array(fc.integer(), { maxLength: 10 }), (seed, items) => {
        const v = new Rng(seed).pick(items);
        if (items.length === 0) expect(v).toBeUndefined();
        else expect(items).toContain(v);
      }),
    );
  });

  it("R3.6: seeds are coerced to uint32; non-finite seeds become 0", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), (seed) => {
        const expected = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
        expect(Rng.coerce(seed)).toBe(expected);
        expect(new Rng(seed).getState()).toBe(expected);
      }),
    );
    expect(Rng.coerce(Number.NaN)).toBe(0);
    expect(Rng.coerce(-1)).toBe(0xffffffff);
  });
});
