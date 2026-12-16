# Design guide

How Capture should look and behave, and why. Read this before changing any UI.
Token values live in `app/globals.css`; this file says what they are for.

## Principles

1. **One primary job per screen.** If a screen does two jobs, split it.
2. **Content first.** Show secondary controls only when they're needed.
3. **Saving requires only a link.** Everything else is optional.
4. **One look per role.** Filled = the primary action. Outlined = a choice.
   Plain text = information. Blue is only for actions and selection.
5. **Hierarchy:** title, then my note, then small quiet metadata.
6. **Usable by touch and keyboard.** Touch targets at least 44x44px on mobile,
   WCAG AA contrast, a visible focus ring, and everything reachable by keyboard.

## Color

Dark theme only for now. Use the token classes, never raw hex values.

| Token | Class | Use for |
|---|---|---|
| bg | `bg-bg` | The page, and fields inside a card |
| surface | `bg-surface` | Cards, menus, dialogs |
| border | `border-border` | Edges of cards and outlined controls |
| text-primary | `text-text-primary` | Titles, notes, anything you read |
| text-secondary | `text-text-secondary` | Metadata and quiet controls |
| accent | `bg-accent text-white` | Fill of the primary action or selection |
| accent-text | `text-accent-text` | Links, blue icons, the focus ring |
| keep | `bg-keep text-white` | Success, and "Read" when it's on |
| purge | `bg-purge text-white` | Fill of an error message |
| purge-text | `text-purge-text` | Delete and error text |
| deep | `bg-deep text-white` | "Deep Dive" when it's selected |

Blue and red have two shades because no single shade is readable both as a
background for white text and as text on a dark background.

Don't fade text with `opacity-*`: `text-secondary` is already close to the AA
limit. Disabled controls are the exception.

## Type

Geist throughout. Four sizes cover almost everything.

| Role | Class |
|---|---|
| Item title | `text-base font-semibold` (16px) |
| Text you type into | `text-base` (16px) |
| Body, notes, buttons | `text-sm` (14px) |
| Metadata, labels, counts | `text-xs` (12px), the smallest size allowed |

`text-lg` and `text-xl` are for page and document titles.

**Fields are always 16px.** iPhones zoom the whole page when you tap a smaller
one. Don't fix that by disabling zoom.

## Layout

| Width | What you see |
|---|---|
| Under 768px | One pane at a time, with a bottom bar and "+" |
| 768px and up | Icon rail, list, open item |
| 1024px and up | Sidebar with folders, list, open item |

- **Each pane scrolls on its own**, and the page itself never scrolls. A pane
  hidden on a phone stays mounted, so the list keeps its place.
- **Every screen uses `Panes` and `PaneHeader`** (`components/app/Panes.tsx`),
  which also place Settings and the loading and error states.
- **Opening an item changes the URL**, so Back returns to the list.
- **Dialogs use `components/app/Dialog.tsx`.** On a phone, Filter is a bottom
  sheet and Save is full screen, so the keyboard can't cover the fields.
- **Filters sit behind one button.** Active ones show as removable chips.
- **An item shows** source and date, title, then my note or an excerpt. Inbox
  items add exactly three buttons: Deep Dive, Surface, Purge. Everything else
  is under "⋯" (`ItemMenu`).
- **Menus use `components/app/Popover.tsx`**, which a scrolling list can't cut
  off. Longer ones pass `sheet` to become a bottom sheet on phones.
- **Removing something offers Undo** instead of asking first. Only a deletion
  that can't be undone asks for confirmation.
- **Every change says what happened.** A failed save puts the old value back and
  says so; text someone typed is never thrown away.

## Documents

- **Reading and editing are the same page.** No Edit button, popup or preview.
- **The save status stays in view** while the text scrolls: Saving…, Saved, or
  Couldn't save with a way to retry. Problems are explained there, in words.
- **Formatting tools appear when needed:** over selected text with a mouse, in
  one row above the keyboard on a touch screen, or by typing "/".
- **Editor buttons must not take focus** (`onMouseDown` + `preventDefault`), or
  the selection is lost and the phone keyboard closes.
- **Document text is 16px** (`.note-editor`): it's something you type into.
- **The folder appears once:** in the breadcrumb, or in the back button on a phone.

## Spacing and shape

- Spacing uses Tailwind's 4px steps (`gap-2` = 8px, `p-4` = 16px).
- `min-h-touch` (44px) is the touch target. Use `pointer-coarse:min-h-touch`
  where a mouse can have something more compact.
- `rounded-control` (8px): buttons, fields, menus, images.
- `rounded-card` (12px): cards and dialogs.
- `rounded-full`: tags.

## Rules that prevent past bugs

- **Let rows grow.** Use `min-h-*`, never a fixed height, for anything with
  text. Rows inside a scrolling flex column also need `shrink-0`, or they get
  squashed and their text overlaps.
- **A field next to a button** needs `min-w-0 flex-1`, and the button needs
  `shrink-0`, or the button is pushed out of its container.
- **Text people paste** (notes, titles, quotes) needs `wrap-anywhere`, or one
  long URL makes the whole page scroll sideways.
- **Hiding a control until hover** must be limited to devices that can hover
  (`[@media(hover:hover)]:opacity-0`) and must reappear on keyboard focus.
- **Depth order is Deep Dive, then Surface.** Use `READING_MODE_ORDER` (`lib/depth.ts`).
- **Focus ring:** comes from `globals.css`. `focus-quiet` turns it off, only for
  a document's own title and body, where the caret shows where you are.
