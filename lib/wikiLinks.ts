// [[Note title]] links in note Markdown. A remark plugin that turns them into
// links to /folders?title=…, which finds the note by title. It works on parsed
// text, so [[…]] inside code is left alone.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MdNode = any;

const WIKI_LINK = /\[\[([^[\]\n]+)\]\]/g;
export const WIKI_LINK_PREFIX = "/folders?title=";

function splitText(value: string): MdNode[] | null {
  const out: MdNode[] = [];
  let last = 0;
  for (const match of value.matchAll(WIKI_LINK)) {
    const [target, label] = match[1].split("|").map((s) => s.trim());
    const title = target.split("#")[0].trim();
    if (!title) continue;
    if (match.index > last) out.push({ type: "text", value: value.slice(last, match.index) });
    out.push({
      type: "link",
      url: WIKI_LINK_PREFIX + encodeURIComponent(title),
      children: [{ type: "text", value: label || target }],
    });
    last = match.index + match[0].length;
  }
  if (out.length === 0) return null;
  if (last < value.length) out.push({ type: "text", value: value.slice(last) });
  return out;
}

function transform(node: MdNode): void {
  if (!node.children || node.type === "link" || node.type === "linkReference") return;
  node.children = node.children.flatMap((child: MdNode) => {
    if (child.type === "text") return splitText(child.value) ?? [child];
    transform(child);
    return [child];
  });
}

export function remarkWikiLinks() {
  return (tree: MdNode) => transform(tree);
}
