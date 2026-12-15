# AI framework notes ↔ Capture Layer: design history

**Decided 2026-12-15: option A without the Drive backup, using the note editor
from D.** The notes are imported once into the app's `AI` folder (see "Folders
and nested tags" in CLAUDE.md) and edited here. No sync in either direction.
The recurring reading-list job (goal 2) is still unbuilt. The rest of this
file is the earlier discussion.

**Update 2026-12-14:** the sync is still undecided, but the app now has
standalone Markdown notes in the feed (`lib/notes.ts`, see CLAUDE.md), and
Claude can read and write them through the MCP connector. That covers
"jot a thought at work" and gives options C and D an editor to build on.

Status: **undecided, sync not built.** Written 2026-12-08 at the end of a
scoping conversation so a later session (including a Claude Code cloud
session) can pick this up without the original chat. Read this whole file
before proposing anything; the user's preferences below were stated
explicitly.

## The goal (user's words, paraphrased)
The user is building AI subject-matter expertise through a structured
"mental model" of AI, kept as Markdown concept notes in Google Drive. They
write the notes in their own words. AI should do some of the *organizing*,
not the learning.

1. **See and add to the mental model from the work computer.** The work
   computer blocks Google services but can reach this app
   (`pkm-capture-layer.vercel.app`). When they learn something at work, they
   want to put it into the framework from there.
2. **Recurring reading-list job.** Periodically look at what they've saved
   in the capture layer, pick out AI-relevant items, and add them to the
   framework's reading list/Inbox with a suggested place in the framework
   (e.g. "→ 4.2 Memory"). The user then reads them and writes up notes
   themselves. Do **not** automate the write-ups.

## What's in Drive today
Folder `AI` in My Drive (folder id `1CJg5mWr1_syZ7olPhOHt52l5wegqqUtg`,
created 2026-12-08). All files are plain `.md` (mimeType `text/markdown`)
with Obsidian-style `[[wikilinks]]`.

- `0 How this works.md`: the framework itself. A five-layer stack, and you
  file new content by asking "which layer does this change?". Also covers
  the "three levers" of layer 3 (context, fine-tuning, evals), the rules (one
  note per concept, numbered, links do the organizing, headlines go to the
  Inbox first and get cleared weekly) and the note template:
  `What it is (my words) / Why it matters / Questions to answer / Connects to / Sources`.
- `0 Inbox.md`: unfiled items. Already has a "From the reading list
  (added 8 Dec 2026)" section of about 24 links that came from the capture
  layer. That's what the recurring job should produce automatically.
- `1 Foundations/`: 1.1 What is AI, 1.2 How machine learning works,
  1.3 Neural networks, 1.4 Tokens and embeddings, 1.5 Attention and transformers
- `2 Models/`: 2.1 How LLMs are made, 2.2 Post-training and reinforcement
  learning, 2.3 Multimodal and generative beyond text
- `3 Building with models/`: 3.1 Prompting and context, 3.2 Retrieval (RAG),
  3.3 Fine-tuning, 3.4 Evals
- `4 Agents and systems/`: 4.1 Agent loop and tool use, 4.2 Memory,
  4.3 MCP and agent protocols, 4.4 Multi-agent orchestration
- `5 Industry/`: 5.1 Compute and costs, 5.2 The labs and the market

Most notes are still the empty template with "Questions to answer" filled
in. `1.1 What is AI.md` has real user writing.

**Observed problem:** in `1.1 What is AI.md` the wikilinks are now escaped
(`\[\[1.2 How machine learning works\]\]`), which breaks them. This is
almost certainly from editing the `.md` through Drive's web editor or
Google Docs. Drive is good at storing files but bad at editing Markdown.

An older, unrelated folder `AI SME Chasing` holds one Google Doc,
"Learning About AI". It isn't part of this system.

## Constraints the user stated
- **On the personal computer they want to keep working in Google Drive.**
  They're skeptical a capture-layer editor could match it and don't want
  to build one just for that. They're open to experimenting with one,
  though.
- **They don't want to grant this app full Google Drive access.** (Also,
  the app's Google OAuth client is in "Testing" status, so any Drive-scope
  refresh token expires every 7 days. See Tech debt in CLAUDE.md.)
- They want to avoid a big build.

## Options discussed

### A. Capture layer is the home for notes; Drive gets a backup copy (proposed first)
A `notes` table, a full Framework page with a tree and an editor, MCP note
tools, a one-time import from Drive, and an optional one-way export back
to Drive. It's clean, with one copy of each note, but the user pushed back
because it moves their writing out of Drive.

### B. Two-way sync between Drive and the app, done in code
Rejected. It needs full Drive access, which is a restricted scope with
7-day token expiry while in Testing, plus conflict handling. This is the
big-build path.

### C. Drive stays where they write, work side only adds, Claude does the sync (recommended last)
- **Personal computer:** keep writing in Drive. Optionally use Obsidian on
  the `AI` folder through Google Drive for desktop: same files in Drive,
  a real Markdown editor, and the graph view the "How this works" note
  mentions. It would also stop the link escaping above.
- **Work computer (this app):** a read-only Framework page showing all
  notes as rendered Markdown with clickable `[[links]]`. It also has an
  "Add a thought" box per note and for the Inbox. Entries are saved as
  *pending* rows (note path, text, timestamp). Full notes are never edited
  here, so the two sides can't have conflicting edits.
- **Sync by a scheduled Claude job** using the Drive connector plus this
  app's MCP connector (no Drive access granted to the app itself):
  1. Drive → app: re-copy any note whose Drive `modifiedTime` is newer
     than the stored copy.
  2. App → Drive: add each pending entry to the end of its note under a
     dated "From work" line, then mark it synced.
  3. Reading list: pick AI-relevant capture-layer items not yet sent, add
     them to `0 Inbox.md` with a suggested note, and mark them sent.
- Caveats:
  - Claude's Drive connector can usually only modify files created through
    it. The current 21 files all report `canEdit: true`. Notes the user
    later creates by hand in Drive may be refused; send those entries to
    `0 Inbox.md` instead.
  - Claude doing the copying isn't guaranteed to be exact. Low risk at this
    size with the modified-time check, and the step can be swapped for
    real code later without redesigning anything.
  - Where it runs: a cloud routine runs with the laptop off, but it depends
    on the remote MCP OAuth connector (`/api/mcp`) working inside a
    scheduled run, which isn't proven yet. A local scheduled task is the
    fallback but only runs while the Mac and the Claude app are on.
- Build list for C: a `notes` table (path, title, layer, body, drive file
  id, drive modified time), a `note_appends` table (pending/synced), the
  read-only Framework page with "Add a thought" boxes, new tools in
  `lib/mcpTools.ts` (e.g. `list_notes`, `get_note`, `upsert_note_mirror`,
  `list_pending_appends`, `mark_appends_synced`), something to mark capture
  items "sent to reading list", and the scheduled job prompt. Smaller than
  A because there's no editor.

### D. Build a decent Markdown editor in the app after all (user is open to trying it)
Realistic in about a day (edit and preview, clickable links). It's only
needed if the user wants to rewrite whole notes at work. If chosen, it
pairs naturally with A (one source of truth, Drive as backup) and can be
added later on top of C.

## Where it was left
The user hadn't decided between C and trying D/A. Next step: ask which one,
then build. Whatever is built must follow this repo's existing rules:
captures only go through `captureItem`, MCP tools are defined once in
`lib/mcpTools.ts`, nothing is ever deleted automatically, and migrations
are applied through the Supabase MCP / Management API (never `db push`).
