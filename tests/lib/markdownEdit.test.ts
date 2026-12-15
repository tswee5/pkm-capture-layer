import { describe, expect, it } from "vitest";
import { applyMarkdown, continueList, type MarkdownAction, type TextEdit } from "../../lib/markdownEdit";

const run = (text: string, edit: TextEdit | null) =>
  edit && text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
const act = (text: string, start: number, end: number, action: MarkdownAction) =>
  run(text, applyMarkdown(text, start, end, action));

describe("applyMarkdown", () => {
  it("wraps and unwraps bold, keeping the selection on the words", () => {
    const edit = applyMarkdown("a word b", 2, 6, "bold");
    const bold = run("a word b", edit)!;
    expect(bold).toBe("a **word** b");
    expect(bold.slice(edit.selectionStart, edit.selectionEnd)).toBe("word");
    expect(act(bold, edit.selectionStart, edit.selectionEnd, "bold")).toBe("a word b");
  });
  it("toggles and swaps line prefixes across the selected lines", () => {
    expect(act("one\ntwo", 0, 7, "numbers")).toBe("1. one\n2. two");
    expect(act("- one\n- two", 0, 11, "bullets")).toBe("one\ntwo");
    expect(act("- one", 5, 5, "checklist")).toBe("- [ ] one");
    expect(act("- [ ] one", 9, 9, "bullets")).toBe("- one");
    expect(act("", 0, 0, "heading")).toBe("## ");
    expect(act("top\nline", 8, 8, "heading")).toBe("top\n## line");
  });
  it("builds links from text or from a selected URL", () => {
    expect(act("see docs", 4, 8, "link")).toBe("see [docs](https://)");
    expect(act("https://a.com", 0, 13, "link")).toBe("[](https://a.com)");
  });
});

describe("continueList", () => {
  it("continues bullets, numbers and checklists", () => {
    expect(run("- a", continueList("- a", 3))).toBe("- a\n- ");
    expect(run("9. a", continueList("9. a", 4))).toBe("9. a\n10. ");
    expect(run("- [x] a", continueList("- [x] a", 7))).toBe("- [x] a\n- [ ] ");
  });
  it("ends the list on an empty item and ignores plain lines", () => {
    expect(run("- a\n- ", continueList("- a\n- ", 6))).toBe("- a\n");
    expect(continueList("plain", 5)).toBeNull();
  });
});
