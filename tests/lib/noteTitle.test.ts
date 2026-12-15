import { describe, expect, it } from "vitest";
import { deriveNoteTitle, explicitNoteTitle, MAX_TITLE_LENGTH } from "../../lib/noteTitle";

describe("deriveNoteTitle", () => {
  it("uses the first non-empty line without Markdown syntax", () => {
    expect(deriveNoteTitle("\n\n## A **bold** idea\nmore")).toBe("A bold idea");
    expect(deriveNoteTitle("- [ ] call [Sam](https://x.com)")).toBe("call Sam");
    expect(deriveNoteTitle("_really_ good")).toBe("really good");
  });
  it("leaves underscores inside words and plain asterisks alone", () => {
    expect(deriveNoteTitle("rename depth_flag_value")).toBe("rename depth_flag_value");
    expect(deriveNoteTitle("2 * 3 * 4")).toBe("2 * 3 * 4");
  });
  it("skips lines with no text, and falls back", () => {
    expect(deriveNoteTitle("---\nhello")).toBe("hello");
    expect(deriveNoteTitle("---")).toBe("Untitled note");
  });
  it("caps long lines", () => {
    expect(deriveNoteTitle("a".repeat(200))).toHaveLength(MAX_TITLE_LENGTH);
  });
});

describe("explicitNoteTitle", () => {
  it("is empty only when the title came from the body", () => {
    expect(explicitNoteTitle({ headline: "Hi", personal_notes: "# Hi\nthere" })).toBe("");
    expect(explicitNoteTitle({ headline: "Mine", personal_notes: "# Hi" })).toBe("Mine");
  });
});
