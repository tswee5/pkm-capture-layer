import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { remarkWikiLinks, WIKI_LINK_PREFIX } from "@/lib/wikiLinks";

// Renders note Markdown (raw HTML is not rendered). Styles: .note-body in
// app/globals.css. remark-breaks keeps single line breaks as typed;
// [[Note title]] links to that note.
export function NoteBody({ markdown }: { markdown: string }) {
  return (
    <div className="note-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkWikiLinks]}
        components={{
          a: ({ href, children }) =>
            href?.startsWith(WIKI_LINK_PREFIX) ? (
              <Link href={href} prefetch={false}>
                {children}
              </Link>
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
