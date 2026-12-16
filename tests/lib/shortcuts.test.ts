import { describe, expect, it } from "vitest";
import { neighbour, shortcutFor } from "../../lib/shortcuts";

const press = (key: string, extra = {}) => ({ key, target: { tagName: "BODY" }, ...extra });

describe("shortcutFor", () => {
  it("maps keys to actions, caps lock included", () => {
    expect(shortcutFor(press("d"), false)).toBe("deep");
    expect(shortcutFor(press("P"), false)).toBe("purge");
    expect(shortcutFor(press("ArrowDown"), false)).toBe("next");
    expect(shortcutFor(press("x"), false)).toBeNull();
    expect(shortcutFor(press("constructor"), false)).toBeNull();
  });
  it("never fires while typing", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(shortcutFor(press("p", { target: { tagName } }), false)).toBeNull();
    }
    expect(shortcutFor(press("p", { target: { tagName: "DIV", isContentEditable: true } }), false)).toBeNull();
    expect(shortcutFor(press("p", { isComposing: true }), false)).toBeNull();
  });
  it("leaves browser shortcuts and open menus alone", () => {
    expect(shortcutFor(press("p", { metaKey: true }), false)).toBeNull();
    expect(shortcutFor(press("d", { ctrlKey: true }), false)).toBeNull();
    expect(shortcutFor(press("d"), true)).toBeNull();
  });
});

it("neighbour picks the item below, then above", () => {
  expect(neighbour(["a", "b", "c"], "b")).toBe("c");
  expect(neighbour(["a", "b", "c"], "c")).toBe("b");
  expect(neighbour(["a"], "a")).toBeNull();
  expect(neighbour(["a"], "zz")).toBeNull();
});
