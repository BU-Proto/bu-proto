# Proto design system

Taken from the landing page (`src/pages/Home.tsx`), which is the reference: when this file and the
landing disagree, the landing is right and this file needs fixing. It covers every public page. The
admin portal (`src/admin`) has its own styles and isn't part of it.

The tokens live in `src/index.css`, the shared pieces in `src/components/ui.module.css` and
`src/components/PageIntro.tsx`.

## The look in one paragraph

A night-blue ground, white type, and one dithered print in fixed inks. Big plain headlines in the
print's face, lined up under the logo. Real photographs, whole and unfiltered. Sections are told
apart by space and a hairline, so there are few boxes. Colour is rare and always means something.

## Type

Two faces. `--font-print` (Helvetica Neue) sets titles, headings and the names of things.
`--font-ui` (Inter) sets everything that is read or pressed.

| Role | Token | Face | Weight | Tracking | Line height |
|---|---|---|---|---|---|
| Page title, section title | `--title-size` | print | 400 | -0.015em | 1 |
| Heading inside a section, a smaller section's title | `--heading-size` | print | 400 | -0.015em | 1.05 |
| Name of a thing in a list (a win, a hackathon, a role) | `--name-size` | print | 400 | -0.015em | 1.1 |
| Lede, and a section's own link | `--lede-size` | ui | 400 | 0 | 1.45 |
| Body | `--text-size` | ui | 400 | 0 | 1.5 |
| Dates, places, labels, captions | `--small-size` | ui | 400 | 0 | 1.45 |

- Print type is always weight 400. Nothing is set at 200 or 300, and size does the work that bold
  would. Inter takes 500 for buttons, links and a label that has to stand out in a line.
- A long read (guides, legal pages, an event's write-up) sets its body at 17px and 1.65, at most 68
  characters wide, with `--heading-size` or `--name-size` headings in the print face.
- One title at `--title-size` per screen. If a page has several sections, the page's title takes it and
  the sections take `--heading-size`, unless each section fills a screen of its own as on the landing.
- No mono type, except for code and formulas. No file paths as labels (`~/proto/events`), no
  `01 02 03` numbering unless the order is the point, no all-caps labels, no small label sitting over
  a heading that already says it.

## Layout

- A page about one thing keeps the arrangement it has always had: guides and wins open on a cover
  (`components/CoverOpener.tsx`) with the side column beside the write-up; a role has its ruled rows
  and its application on a sheet. Restyle these, don't rearrange them. The same goes for the hackathon
  cards, the playbooks' contents and the Resources pages.
- The page runs the width of the screen with `--edge` at each side, the same margin the top bar
  takes, so a page's title starts exactly under the logo. `ui.page` does this.
- A page about one thing (a guide in either playbook, a win, an event, a BU program), and the
  lists of wins and of events, keep to a column in the middle of a wide screen instead: `--column` (1180px, main's page width), never
  nearer the sides than `--edge`. `ui.column` on the page does this, and `CoverPage column` for a
  page that opens on a cover. A cover or a strip of photos still runs the width of the screen, and
  what it holds starts on the column (`--inset`).
- Text never runs the full width: ledes stop at 54 characters, body at 68. Spread a wide section left
  and right (title left, text or action against the right margin) and don't leave one side empty.
- Between sections: `--section-y`. Under a section's heading: `--head-gap`. A heading and its "All …"
  link share one line, the link against the right margin (`ui.sectionHead`).
- Anything that sticks or lands at the top of the screen clears the top bar: `--bar-clear` and some air.
- Phones: one column, `--edge` at the sides, no sideways scrolling at 360px.

## Surfaces and shape

- Content stands straight on the ground. A list is rows with a 1px `--rule` between them, not cards.
- A panel (`ui.panel`) is for something you fill in or that has to stand apart from the field, such as
  a form. Never a panel inside a panel, and no new grids of identical cards.
- Pictures in a wall or running to the edge have square corners. One picture set beside text takes
  `--radius-media`. Panels and inputs' boxes take `--radius`, small things `--radius-sm`, and buttons
  are full pills. No other corner sizes.
- No gradients as decoration, no glows behind text, no glass. Frosted glass belongs to the top bar.

## Colour

- Ground `--harbor`, text `--ink`, second-level text `--ink-soft`. `--ink-dim` is for large or
  unimportant text only, never for something a visitor has to read at `--small-size`.
- Hues say what a thing is, the same everywhere: `sky` weekly (build night, Start), `iris` monthly
  (firesides, trips, Build), `rose` the big ones (demo night, wins, Launch). Set `data-hue`, read `--hue`.
- `--act` (iris) is for acting: a pressed button, the rule under a link, a focus ring. `--sun` is for
  what's yours: the idea or answer you type, the cursor. `--amber` is "not yet".
  `--coral` is an error. Nothing else is coloured.

## Pictures

- Real photos and real screenshots, whole and unfiltered, in their own shape where possible. A
  picture that fails to load is replaced by the thing's name in print type on a flat ink (`--sun-deep`
  or `--navy`), never by a broken image or a grey box. `components/Picture.tsx` does all of this.
- The dithered field is the site's one illustration: at the top of a page, or as a scene of its own.
  Never put it over photos or behind small text.
- A list of things with pictures shows them once. Don't follow one wall of images with another; the
  next list is names, with one picture that changes.

## Controls

- One main button per screen: `ui.primary`, a white pill, at least 44px tall. Second actions are
  `ui.textLink` (underlined) and only rarely `ui.secondary`.
- The whole row or picture is the link, and its name is what it reads as.
- Form fields are a label, a line and a large answer, like the landing's question. No boxes inside boxes.
- Every control has a hover, a `:focus-visible` outline in `--frost`, and a 44px target on phones.

## Motion

- A section rises into place once (`data-reveal="rise"` inside `useReveal`), in under a second.
  Nothing loops, bounces or drops in, and nothing moves that the visitor didn't scroll to or point at,
  apart from the field.
- Changes follow the scroll or the pointer and are slow and smooth (0.35 to 0.9s, `--ease-out`).
- Under `prefers-reduced-motion` everything shows finished and still.

## Words

Plain, specific and spoken. Real days, places and names in place of adjectives. Never "club", "CS",
"microgrant" or "hack night", and no em dashes. Don't claim anything official with BU.

## Checklist for a page

1. The title starts under the logo, in the print face at 400.
2. Only the six type roles above are used; nothing at weight 200 or 300.
3. No cards, panels or boxes that a hairline or space could replace.
4. Every colour means what the colour section says.
5. Photos are plain, and the page still works when one is missing.
6. Both sides of a wide screen are used; nothing scrolls sideways at 360px.
7. One main button per screen, 44px targets, visible focus, readable contrast (4.5:1 for small text).
8. Nothing moves under reduced motion.
