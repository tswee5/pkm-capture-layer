import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../..");
const css = readFileSync(join(root, "app/globals.css"), "utf8");

function tokens(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`${selector} {`)).split("}")[0];
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
}
const dark = { ...tokens(":root"), ...tokens(".dark") };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [light, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (darker + 0.05);
}

describe("dark theme contrast (WCAG AA, 4.5:1)", () => {
  it.each(["text-primary", "text-secondary", "accent-text", "purge-text"])("%s is readable on bg and surface", (name) => {
    expect(contrast(dark[name], dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark[name], dark.surface)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["accent", "accent-hover", "keep", "purge", "deep"])("white text is readable on %s", (name) => {
    expect(contrast("#ffffff", dark[name])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("form fields", () => {
  it("never use text under 16px, which makes iOS zoom the page", () => {
    const files = ["app", "components"].flatMap((dir) =>
      (readdirSync(join(root, dir), { recursive: true }) as string[])
        .filter((f) => f.endsWith(".tsx"))
        .map((f) => join(dir, f)),
    );
    expect(files.length).toBeGreaterThan(0);
    const small = files.flatMap((file) =>
      // Text fields all carry outline-none; checkboxes and buttons don't.
      [...readFileSync(join(root, file), "utf8").matchAll(/className="([^"]*\boutline-none\b[^"]*)"/g)]
        .filter((m) => /(^|\s)text-(xs|sm)(\s|$)/.test(m[1]))
        .map((m) => `${file}: ${m[1]}`),
    );
    expect(small).toEqual([]);
  });
});
