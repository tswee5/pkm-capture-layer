import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

// Renders note Markdown (raw HTML is not rendered). Styles: .note-body in
// app/globals.css. remark-breaks keeps single line breaks as typed.
export function NoteBody({ markdown }: { markdown: string }) {
  return (
    <div className="note-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          a: ({ href, children }) => (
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
