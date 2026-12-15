import { describe, expect, it } from "vitest";
import { childrenOf, flattenTree, pathLabel, pathTo, withDescendants } from "../../lib/folderTree";

const nodes = [
  { id: "ai", name: "AI", parent_id: "learning" },
  { id: "learning", name: "Learning", parent_id: null },
  { id: "n10", name: "10 Later", parent_id: "ai" },
  { id: "n2", name: "2 Models", parent_id: "ai" },
  { id: "n1", name: "1 Foundations", parent_id: "ai" },
  { id: "cooking", name: "cooking", parent_id: null },
];

describe("folderTree", () => {
  it("sorts siblings naturally and case-insensitively", () => {
    expect(childrenOf(nodes, "ai").map((n) => n.name)).toEqual(["1 Foundations", "2 Models", "10 Later"]);
    expect(childrenOf(nodes, null).map((n) => n.name)).toEqual(["cooking", "Learning"]);
  });

  it("builds paths from the root, with General for no folder", () => {
    expect(pathTo(nodes, "n1").map((n) => n.id)).toEqual(["learning", "ai", "n1"]);
    expect(pathLabel(nodes, "n1")).toBe("Learning / AI / 1 Foundations");
    expect(pathLabel(nodes, null)).toBe("General");
    expect(pathTo(nodes, "gone")).toEqual([]);
  });

  it("collects a node and everything under it", () => {
    expect(withDescendants(nodes, "learning")).toEqual(new Set(["learning", "ai", "n1", "n2", "n10"]));
    expect(withDescendants(nodes, "cooking")).toEqual(new Set(["cooking"]));
  });

  it("flattens depth-first", () => {
    expect(flattenTree(nodes).map(({ node, depth }) => `${depth}:${node.id}`)).toEqual([
      "0:cooking", "0:learning", "1:ai", "2:n1", "2:n2", "2:n10",
    ]);
  });

  it("still lists a node whose parent isn't loaded", () => {
    expect(flattenTree([{ id: "x", name: "X", parent_id: "missing" }])).toHaveLength(1);
  });
});
