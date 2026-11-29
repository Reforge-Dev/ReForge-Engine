import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Entity, Json } from "../types";
import { interpolate, matchesSpec, resolveValue } from "./expr";
import type { ExprEnv } from "./expr";

// R15.5 to R15.8 ($ references and text interpolation) and R17.7 (target matching).

function entity(over: Partial<Entity> = {}): Entity {
  return {
    id: "e1",
    type: "crate",
    tags: new Set(["b-tag", "a-tag"]),
    x: 3,
    y: 4,
    props: { name: "Box", row: { rate: 2 } },
    components: { health: { hp: 5 }, name: { shadowed: true } },
    ...over,
  };
}

const env = (vars: Record<string, Json> = {}, selected?: Entity): ExprEnv => ({
  vars,
  tick: 42,
  sceneId: "lobby",
  selected,
});

const HEADS = ["var", "self", "other", "selected", "timer", "tick", "scene"];

describe("resolveValue (properties)", () => {
  it("R15.5: values that are not $ references are returned unchanged", () => {
    const notRef = fc
      .jsonValue({ maxDepth: 2 })
      .filter((v) => !(typeof v === "string" && v.length >= 2 && v.startsWith("$")));
    fc.assert(
      fc.property(notRef, (v) => {
        expect(resolveValue(v as Json, env(), {})).toBe(v);
      }),
    );
  });

  it("R15.5: a $ string with an unknown head is returned unchanged", () => {
    const unknown = fc
      .stringMatching(/^[a-z]{1,8}(\.[a-z]{1,5})?$/)
      .filter((s) => !HEADS.includes(s.split(".")[0] ?? ""));
    fc.assert(
      fc.property(unknown, (s) => {
        expect(resolveValue(`$${s}`, env(), {})).toBe(`$${s}`);
      }),
    );
  });

  it("R15.5: $var.name returns the variable (with dotted paths) and null when missing", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z][a-z0-9]{0,6}$/),
        fc.jsonValue({ maxDepth: 1 }),
        (name, value) => {
          const vars = { [name]: value as Json, nested: { deep: { v: 7 } } };
          expect(resolveValue(`$var.${name}`, env(vars), {})).toEqual(value);
          expect(resolveValue("$var.nested.deep.v", env(vars), {})).toBe(7);
          expect(resolveValue(`$var.${name}x.none`, env(vars), {})).toBeNull();
        },
      ),
    );
  });

  it("R15.6: entity fields resolve id, type, x, y, tags first, then props, then components", () => {
    const self = entity();
    const at = (ref: string): Json => resolveValue(ref, env(), { self });
    expect(at("$self.id")).toBe("e1");
    expect(at("$self.type")).toBe("crate");
    expect(at("$self.x")).toBe(3);
    expect(at("$self.tags")).toEqual(["a-tag", "b-tag"]);
    expect(at("$self.name")).toBe("Box"); // props win over a component with the same name
    expect(at("$self.row.rate")).toBe(2);
    expect(at("$self.health.hp")).toBe(5);
    expect(at("$self.missing")).toBeNull();
  });

  it("R15.5: $other, $selected and $timer read their own scope, and are null when absent", () => {
    const other = entity({ id: "o1" });
    const sel = entity({ id: "s1" });
    expect(resolveValue("$other.id", env(), { other })).toBe("o1");
    expect(resolveValue("$other.id", env(), {})).toBeNull();
    expect(resolveValue("$selected.id", env({}, sel), {})).toBe("s1");
    expect(resolveValue("$selected.id", env(), {})).toBeNull();
    expect(resolveValue("$timer.answer", env(), { timer: { answer: "patch" } })).toBe("patch");
    expect(resolveValue("$tick", env(), {})).toBe(42);
    expect(resolveValue("$scene", env(), {})).toBe("lobby");
  });
});

describe("interpolate (properties)", () => {
  it("R15.8: text without braces is unchanged", () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !s.includes("{")),
        (text) => {
          expect(interpolate(text, env({ a: 1 }), {})).toBe(text);
        },
      ),
    );
  });

  it("R15.8: {name} is replaced by the variable; unknown placeholders stay as written", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (n) => {
        expect(interpolate("hp {hp} of {max}", env({ hp: n }), {})).toBe(`hp ${n} of {max}`);
      }),
    );
    expect(interpolate("{x}", env({ x: 1 / 3 }), {})).toBe("0.33");
    expect(interpolate("{self.name} at {other.id}", env(), { self: entity() })).toBe(
      "Box at {other.id}",
    );
  });
});

describe("matchesSpec (properties)", () => {
  it("R17.7: matches by id, type, bare tag or tag:x, and nothing else", () => {
    const word = fc.stringMatching(/^[a-z]{1,6}$/);
    fc.assert(
      fc.property(word, word, word, word, (id, type, tag, probe) => {
        const e = entity({ id, type, tags: new Set([tag]) });
        expect(matchesSpec(e, id)).toBe(true);
        expect(matchesSpec(e, type)).toBe(true);
        expect(matchesSpec(e, tag)).toBe(true);
        expect(matchesSpec(e, `tag:${tag}`)).toBe(true);
        expect(matchesSpec(e, probe)).toBe(probe === id || probe === type || probe === tag);
        // tag:x only looks at tags, never at the id or type.
        expect(matchesSpec(e, `tag:${probe}`)).toBe(probe === tag);
      }),
    );
  });
});
