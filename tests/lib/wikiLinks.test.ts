import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { remarkWikiLinks } from "../../lib/wikiLinks";

const render = (markdown: string) =>
  renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkWikiLinks], children: markdown }));

describe("remarkWikiLinks", () => {
  it("links [[Title]], including punctuation in the title", () => {
    expect(render("see [[3.2 Retrieval (RAG)]] now")).toBe(
      '<p>see <a href="/folders?title=3.2%20Retrieval%20(RAG)">3.2 Retrieval (RAG)</a> now</p>',
    );
  });

  it("links brackets that Drive's editor escaped", () => {
    expect(render("- \\[\\[1.3 Neural networks\\]\\]")).toContain('href="/folders?title=1.3%20Neural%20networks"');
  });

  it("supports [[Title|label]] and [[Title#heading]]", () => {
    expect(render("[[4.2 Memory|memory]]")).toContain('title=4.2%20Memory">memory</a>');
    expect(render("[[4.2 Memory#Sources]]")).toContain('title=4.2%20Memory">');
  });

  it("leaves code, normal links and placeholders that aren't titles alone", () => {
    expect(render("`[[not a link]]`")).toBe("<p><code>[[not a link]]</code></p>");
    expect(render("[x](https://example.com)")).toContain('href="https://example.com"');
    expect(render("[[ ]]")).not.toContain("<a");
  });
});
