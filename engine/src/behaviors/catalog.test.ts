import { describe, expect, it } from "vitest";
import { registry } from "./index";

// R16.1 to R16.5: the registry holds exactly the catalog the requirements list.
// Adding a behavior means adding it here too, on purpose.

const CATALOG = {
  event: [
    "start",
    "tick",
    "key",
    "click",
    "collide",
    "enterScene",
    "timer",
    "varChanged",
    "died",
    "custom",
  ],
  condition: [
    "varEq",
    "varLt",
    "varGt",
    "compare",
    "hasItem",
    "hasTag",
    "hasSelection",
    "tagNear",
    "random",
    "inScene",
    "entityCount",
    "timerRunning",
  ],
  action: [
    "setVar",
    "addVar",
    "spawn",
    "spawnFromTable",
    "destroy",
    "damage",
    "heal",
    "giveItem",
    "takeItem",
    "move",
    "setProp",
    "addTag",
    "removeTag",
    "selectEntity",
    "clearSelection",
    "forEach",
    "showText",
    "log",
    "openPanel",
    "closePanel",
    "playSound",
    "changeScene",
    "startTimer",
    "stopTimer",
    "emit",
    "win",
    "lose",
  ],
  component: [
    "sprite",
    "shape",
    "collider",
    "mover",
    "health",
    "ai",
    "inventory",
    "node",
    "label",
    "tags",
  ],
  widget: ["text", "bar", "button", "panel", "modal", "list", "log", "table"],
} as const;

describe("behavior catalog (R16)", () => {
  for (const [kind, names] of Object.entries(CATALOG)) {
    it(`registers exactly the ${kind} catalog`, () => {
      const registered = registry.list(kind as keyof typeof CATALOG).map((d) => d.name);
      expect(registered).toEqual([...names].sort());
    });
  }
});
