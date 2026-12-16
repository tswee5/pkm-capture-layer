import { describe, expect, it } from "vitest";
import { shownText } from "../../lib/editor/noteText";

const note = (headline: string, personal_notes: string | null) => ({ headline, personal_notes });

describe("shownText", () => {
  it("hides a first heading that repeats the title", () => {
    expect(shownText(note("1.1 What is AI", "# 1.1 What is AI\n\n## Why\n"))).toEqual({ title: "1.1 What is AI", body: "## Why\n" });
    expect(shownText(note("2.3 Models", "# 2.2 Models\nText"))).toEqual({ title: "2.3 Models", body: "Text" });
    expect(shownText(note("0 Inbox", "# Inbox"))).toEqual({ title: "0 Inbox", body: "" });
  });
  it("keeps a heading that says something else", () => {
    const body = "# Agenda\n\nText";
    expect(shownText(note("Monday meeting", body))).toEqual({ title: "Monday meeting", body });
    expect(shownText(note("Why", "## Why\nText")).body).toBe("## Why\nText");
  });
  it("leaves the title empty when it comes from the first line", () => {
    expect(shownText(note("Buy milk", "Buy milk\nand eggs"))).toEqual({ title: "", body: "Buy milk\nand eggs" });
  });
  it("handles a note with only a title", () => {
    expect(shownText(note("Idea", null))).toEqual({ title: "Idea", body: "" });
  });
});
