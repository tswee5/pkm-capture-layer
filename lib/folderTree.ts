// Pure helpers for folders and nested tags. No DB or Next imports, so client
// components, API routes and mcp-server can all use them.

export interface TreeNode {
  id: string;
  name: string;
  parent_id: string | null;
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
// "1.2" before "1.10", like a file browser.
export const compareNames = (a: string, b: string) => collator.compare(a, b);

export function childrenOf<T extends TreeNode>(nodes: T[], parentId: string | null): T[] {
  return nodes.filter((n) => (n.parent_id ?? null) === parentId).sort((a, b) => compareNames(a.name, b.name));
}

// Root first, ending with the node itself. [] if the id is unknown.
export function pathTo<T extends TreeNode>(nodes: T[], id: string | null | undefined): T[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path: T[] = [];
  let node = id ? byId.get(id) : undefined;
  while (node && !path.includes(node)) {
    path.unshift(node);
    node = node.parent_id ? byId.get(node.parent_id) : undefined;
  }
  return path;
}

export const pathLabel = (nodes: TreeNode[], id: string | null | undefined) =>
  pathTo(nodes, id).map((n) => n.name).join(" / ") || "General";

// The id itself plus everything nested under it.
export function withDescendants(nodes: TreeNode[], id: string): Set<string> {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of nodes) {
      if (n.parent_id && ids.has(n.parent_id) && !ids.has(n.id)) {
        ids.add(n.id);
        grew = true;
      }
    }
  }
  return ids;
}

// Depth-first order with depth, for indented lists.
export function flattenTree<T extends TreeNode>(nodes: T[]): { node: T; depth: number }[] {
  const known = new Set(nodes.map((n) => n.id));
  const out: { node: T; depth: number }[] = [];
  const visit = (list: T[], depth: number) => {
    for (const node of list) {
      out.push({ node, depth });
      visit(childrenOf(nodes, node.id), depth + 1);
    }
  };
  visit(
    nodes
      .filter((n) => !n.parent_id || !known.has(n.parent_id))
      .sort((a, b) => compareNames(a.name, b.name)),
    0,
  );
  return out;
}
