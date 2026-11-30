# Engineering and Business Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the parts of PR #24 that make Proto appeal to business students (Engineering and Business groups, business pages, wins of every kind, open joining, inclusive wording) onto main, in main's look, without the rest of PR #24.

**Architecture:** Branch `feat/engineering-business` from `main`. Source is the local branch `feat/boston-builders` (PR #24): read files with `git show feat/boston-builders:<path>` and port them, stripping PR #24's look (tones, pictograms, colour tiles, gold, serif, halftone) and its held-back features. Copy lives in `src/content/*.ts`; pages in `src/pages`; shared schemas in `shared/`; the Cloudflare Worker in `worker/`.

**Tech Stack:** React 19 + react-router data routes, Vite, CSS modules, Cloudflare Workers + D1 (wrangler), zod, Node's built-in test runner (`npm test` runs `src/**/*.test.ts` and `worker/**/*.test.ts` straight from Node, so local imports in tested files need `.ts` extensions).

**Spec:** `docs/superpowers/specs/2026-11-29-engineering-and-business-design.md`

## Global Constraints

- No user-facing "CS" anywhere: the groups are "Engineering" (slug `engineering`, `/engineering`) and "Business" (slug `business`, `/business`). Group nights say "Engineering group, everyone welcome" / "Business group, everyone welcome".
- Never call Proto a "club". Grants are only ever "coming soon" and are a hackathon travel fund only; no "Microgrants".
- No chips or pills, no ALL-CAPS or monospace eyebrow labels (`text-transform: uppercase` is not added anywhere), no middle-dot meta strings in new copy, no left-edge accent stripes, buttons sized to content, no AI-template card grids.
- One palette: main's tokens in `src/index.css` only. No `--tone-*`, `--gold`, `--font-serif`, `Pictogram`, `data-tone` or halftone code is ported.
- Reading copy sits on the ground with rules between items; panels are for forms.
- Public URLs are names only. Existing URLs (`/hackathons`, `/grants`, `/wins`, `/resources/playbook`) keep working unchanged.
- Never ported (held back): `/founders`, `migrations/0023_founders.sql`, `src/admin/pages/Founders*`, invite-only events, `film/`, `public/media/boston-montage*`, `BostonMap`, `Welcome`, `StartedHereWall`, `GroupsBento`, `FoundersTeaser`, `FilmSection`, `Film`, `CircleMark`, `Pictogram`, `docs/concept.md`, `docs/marketing-plan.md`, `docs/hero-montage.md`, PR #24's `src/ascii-field/*` and `src/lib/glyphArt.ts` changes.
- Voice: port only edits that stop a page assuming you code, study CS, are at BU or are a student. Don't port founder-first lines ("a home for Boston's founders").
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass after every task.
- Source edits use the Edit/Write tools (the user's Vite watcher can cache a truncated file); after any scripted edit, `touch` the changed files.

## Review Focus

1. A member who joined before migration 0021 (empty `school`, `field`, `building`) opens in the admin person page and the people list without "undefined" or stray separators. Owner: Task 2.
2. `/wins?kind=<anything else>` (typo, old `?group=cs` link) shows all wins, not an empty page. Owner: Task 5.
3. An existing event of kind `Hack night` still renders on `/events`, the home ledger and `/engineering` after the kind list changes. Owner: Task 3.
4. A group page with no upcoming nights (Business today) shows its empty line, not a blank section. Owner: Task 4.
5. Join with a non-BU email (`ada@gmail.com`) and no school succeeds; fund interest with a non-BU email succeeds; board interest keeps its current rule. Owner: Task 2.

---

### Task 1: Wins of every kind

**Files:**
- Create: `migrations/0022_win_kind.sql` (copy from `feat/boston-builders` verbatim)
- Modify: `shared/constants.ts` (add `WIN_KINDS`, `WinKind`), `shared/api.ts` (`hackathonInput`/win input gets `kind: z.enum(WIN_KINDS).default('Hackathon')`; the wins `RESOURCE_SPECS` entry gets the `kind` select field, label "Kind of win", hint "Hackathon prizes, pitch competitions, launches, first customers or money raised." with no group mention; the `event` label "Hackathon or competition" and placement hint as in PR #24), the worker code that reads/writes win rows and `worker/mcp/tools.ts` win tools, only where PR #24 touched them for `kind`
- Modify: `shared/api.ts`, `shared/access.ts`, `shared/crm.ts` local imports to `.ts` extensions (as PR #24 did) so tests can import `shared/api.ts`
- Test: `worker/lib/winInput.test.ts`

**Interfaces:**
- Produces: `WIN_KINDS = ['Hackathon', 'Pitch competition', 'Launch', 'First customers', 'Funding'] as const`, `type WinKind`, and `Win.kind: WinKind` on the public win type.

- [ ] **Step 1: Write the failing test** `worker/lib/winInput.test.ts`: parsing a win payload without `kind` yields `kind === 'Hackathon'`; with `kind: 'Launch'` keeps it; with `kind: 'Bake sale'` throws.
- [ ] **Step 2: Run** `node --test worker/lib/winInput.test.ts`. Expected: FAIL (`WIN_KINDS` / `kind` missing).
- [ ] **Step 3: Implement** the constants, schema, admin field, migration, worker and MCP changes above. Diff source: `git diff main...feat/boston-builders -- shared/constants.ts shared/api.ts worker/mcp/tools.ts worker/routes` filtered to `kind`.
- [ ] **Step 4: Run** `npm run db:migrate && npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Wins: every kind, not only hackathon prizes"`

### Task 2: Anyone can join

**Files:**
- Create: `migrations/0021_member_fields.sql` (from PR #24 verbatim)
- Modify: `shared/constants.ts` (`FIELDS = ['Business', 'Engineering', 'Computer science', 'Design', 'Science', 'Something else']`; `YEARS` gains `'Not a student'` before `'Other'`), `shared/api.ts` (`joinInput`: `email: anyEmail`, `school: optionalText(120).default('')`, `field: z.enum(FIELDS)`, `building: optionalText(500).default('')`; `fundInterestInput.email: anyEmail`; `Member` gains `school`, `field`, `building`), `worker/routes/public.ts` (join INSERT/UPSERT with the three columns, as PR #24), `worker/lib/peopleData.ts` (columns, index, person detail line), `src/admin/pages/Person.tsx` (show the fields), `src/pages/Join.tsx` + `src/content/join.ts` (school, field, building inputs; copy minus Founders Circle), `src/pages/Grants.tsx` (drop "Use your @bu.edu address"), `worker/lib/confirmations.ts` + `worker/lib/emailTemplate.ts` (only the non-Founders wording)
- Test: `worker/lib/joinInput.test.ts`, extend `worker/lib/people.test.ts`

**Interfaces:**
- Consumes: Task 1's `.ts` import extensions.
- Produces: `FIELDS`, `type Field`, `Member.school/field/building: string`.

- [ ] **Step 1: Write failing tests.** `joinInput.test.ts`: `ada@gmail.com` with no `school` and `field: 'Design'` parses with `school === ''`; missing `field` throws; `fundInterestInput` accepts `ada@gmail.com`; `boardInterestInput` still rejects it. In `people.test.ts`: a member row with `school: '', field: '', year: 'First year', track: ''` gives a detail line of exactly `'First year'` (Review Focus 1).
- [ ] **Step 2: Run** `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the changes above; the detail line keeps `[school, field, year, track].filter(Boolean).join(' · ')` (existing admin format; the no-middle-dot rule is for the public site).
- [ ] **Step 4: Run** `npm run db:migrate && npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Join: any email, and where you study, your field and what you're building"`

### Task 3: Build nights and the event kinds

**Files:**
- Modify: `shared/constants.ts` (`EVENT_KINDS = ['Build night', 'Fireside', 'Social', 'Demo night', 'Workshop', 'Panel', 'Hack night', 'Why hackathons', 'Prep night', 'Pitch night']`), `src/content/events.ts` (`KIND_HUE` entries for the new kinds using existing field hues only; `KIND_GROUP: Partial<Record<EventKind, 'Engineering' | 'Business'>>` = Hack night, Why hackathons, Prep night → Engineering; Pitch night → Business), `src/content/covers.ts`, `src/components/KindTag.tsx`, `src/pages/Events.tsx` (+ PR #24's Firesides section on `/events`, restyled as a ruled list on the ground), `src/content/home.ts` (`RHYTHM`: the weekly row is Build night; firesides added; `TRIP_ROW` hackathon trips kept), admin event pickers that list kinds
- Create: `src/components/Firesides.tsx` + `.module.css` (from PR #24, restyled in main's look)
- Test: `src/content/events.test.ts`

**Interfaces:**
- Produces: `KIND_GROUP` (above) and `groupInvite(group: 'Engineering' | 'Business'): string` in `src/content/site.ts` returning `` `${group} group, everyone welcome` ``.

- [ ] **Step 1: Write the failing test** `src/content/events.test.ts`: every `EVENT_KINDS` entry has a `KIND_HUE`; `KIND_GROUP['Hack night'] === 'Engineering'`; `KIND_GROUP['Pitch night'] === 'Business'`; `KIND_GROUP['Build night'] === undefined`; `groupInvite('Engineering') === 'Engineering group, everyone welcome'`.
- [ ] **Step 2: Run** `node --test src/content/events.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** No data migration: existing `Hack night` rows keep their kind (Review Focus 3).
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`, then on `npm run dev` open `/events` and `/`: an existing Hack night event renders with its tag.
- [ ] **Step 5: Commit** `git commit -m "Events: weekly build nights for everyone, firesides, group nights"`

### Task 4: The Engineering and Business groups

**Files:**
- Create: `src/content/groups.ts` (from PR #24, with `GroupSlug = 'engineering' | 'business'`, the `cs` entry renamed: `name: 'Engineering'`, `tab`/`title: 'The Engineering group'`, lede "For building with code and hardware, from your first project to your tenth hackathon. You don't need to know how to code to come, and Engineering nights are open to everyone, whatever you study."; drop `tone` and `picture` from `GroupPageContent`; the Grants activity reads "A travel fund for hackathon trips. Coming soon."; Wins links go to `/wins?kind=hackathons` and `/wins?kind=startups`; Business's "Find a builder" says "engineers" only), `src/content/groupTabs.ts` (no `tone`; Engineering tabs: Overview `/engineering`, Hackathons, Wins `/wins?kind=hackathons`, Playbook, Grants; Business: Overview, Pitch competitions, Wins `/wins?kind=startups`, Playbook `/business/playbook`), `src/pages/GroupPage.tsx` + `.module.css` (no `Picture`, no tiles: `PageIntro`, activities as a ruled list on the ground, next nights via `KIND_GROUP`, empty line, help line), `src/components/GroupTabs.tsx` + `.module.css` (a plain text-link row, current page underlined; no pill)
- Modify: `src/App.tsx` (routes `engineering` and `business` with the events loader); `src/pages/Hackathons.tsx`, `src/pages/Playbook.tsx`, `src/pages/Grants.tsx`, `src/pages/Wins.tsx` render `<GroupTabs slug="engineering" />` as PR #24 placed them
- Test: `src/content/groups.test.ts`

**Interfaces:**
- Consumes: `KIND_GROUP`, `groupInvite` (Task 3).
- Produces: `GROUPS: Record<GroupSlug, GroupPageContent>`, `GroupPage({ slug })`, `GroupTabs({ slug })`.

- [ ] **Step 1: Write the failing test** `groups.test.ts`: `Object.keys(GROUPS)` equals `['engineering', 'business']`; every `GROUP_TABS` href is either a known route path or starts with `/wins?kind=`; `GROUPS.business.empty` is a non-empty string (Review Focus 4).
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`; on the dev server `/engineering` and `/business` render, Business shows its empty line, the tab rows link correctly.
- [ ] **Step 5: Commit** `git commit -m "Groups: Engineering and Business, each with its page and tabs"`

### Task 5: Wins filtered by kind

**Files:**
- Modify: `src/content/wins.ts` (lede: "What members built and where it went: hackathon prizes, pitch competition wins, launches, first customers and money raised."; `WIN_FILTERS: readonly { label: string; param: 'hackathons' | 'startups' | null; kinds: readonly WinKind[] | null }[]` = All wins / Hackathon prizes (`['Hackathon']`) / Pitches, launches and funding (the other four); `WINS_EMPTY_KIND` per param; no `WIN_GROUP`), `src/pages/Wins.tsx` (filter row from `?kind=`), `src/components/WinTile.tsx` / `WinLog.tsx` only for showing a non-hackathon win's kind
- Create: `src/lib/winFilter.ts` with `filterWins<T extends { kind: WinKind }>(wins: readonly T[], param: string | null): T[]`
- Test: `src/lib/winFilter.test.ts`

**Interfaces:**
- Consumes: `WIN_KINDS` (Task 1). Produces: `filterWins`, `WIN_FILTERS`.

- [ ] **Step 1: Write the failing test:** `filterWins(wins, 'hackathons')` keeps only `Hackathon`; `'startups'` keeps the other four; `null`, `'cs'` and `'nonsense'` return all (Review Focus 2).
- [ ] **Step 2: Run** `node --test src/lib/winFilter.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `filterWins` and the page. Home's orbit, tally and `WonAtBand` are untouched.
- [ ] **Step 4: Run** `npm test && npm run typecheck`; `/wins?kind=startups` on the dev server shows the filter selected.
- [ ] **Step 5: Commit** `git commit -m "Wins: filter by kind of win"`

### Task 6: Pitch competitions and the business playbook

**Files:**
- Create from PR #24, restyled in main's look (Hackathons page and Playbook page are the models): `src/content/competitions.ts`, `src/pages/PitchCompetitions.tsx` + `.module.css`, `src/content/businessGuides.ts`, `src/pages/BusinessPlaybook.tsx` + `.module.css`, and the `BusinessGuide` page PR #24 routes at `business/playbook/:slug`
- Modify: `src/App.tsx` (routes `pitch-competitions`, `business/playbook`, `business/playbook/:slug` with a NotFound for unknown slugs); each page renders `<GroupTabs slug="business" />`
- Test: `src/content/businessGuides.test.ts`

- [ ] **Step 1: Write the failing test:** every guide has a unique slug matching `/^[a-z0-9-]+$/`; every competition has `name` and `href` starting `https://`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep PR #24's guide text; apply the voice rule and CS → Engineering.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`; open each page on the dev server at 1440px and 390px.
- [ ] **Step 5: Commit** `git commit -m "Business: pitch competitions and a playbook"`

### Task 7: Nav, footer and the home page's two ways in

**Files:**
- Modify: `src/content/site.ts` (`NAV_ITEMS` pill: About, Events, Groups → `/engineering` with children Engineering "Code and hardware, hackathons and hack nights" and Business "Pitching, customers and funding", Wins, Resources; Resources children: The playbook, Around Boston `/resources#boston-wide`, Spark!, Innovate@BU; footer Explore gains Engineering and Business and keeps Hackathons and Grants; About's "What we offer" line "Build nights, hackathon trips and firesides"), `src/pages/Home.tsx` + `src/content/home.ts` (main's sections unchanged; one new section after the hero's journey with two ways in, Engineering and Business, each a heading, one line and a link, laid out with `landing.module.css` classes, no cards)
- Test: extend `src/content/groups.test.ts`: every `NAV_ITEMS` `to` and every footer link resolves to a route in `App.tsx`'s list (export the list of public paths from `src/App.tsx` or `src/content/site.ts`, whichever already holds route paths).

- [ ] **Step 1: Write the failing test** (nav/footer links resolve; Engineering and Business are in the Groups children).
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`; check the nav dropdown and `MenuSheet` at 390px.
- [ ] **Step 5: Commit** `git commit -m "Home and nav: two ways in, Engineering and Business"`

### Task 8: The wording pass, Around Boston, and a copy guard

**Files:**
- Modify: every remaining `src/content/*.ts` PR #24 changed (`about.ts`, `board.ts`, `grants.ts`, `hackathons`-related, `join.ts`, `notFound.ts`, `resources.ts`, `resourcesHub.ts`, `roles.ts`, `seats.ts`, `site.ts`), `index.html` meta description and static fallback (PR #24's text), `worker/lib/emailTemplate.ts`/`confirmations.ts` leftovers; `src/pages/Resources.tsx` + `.module.css` gain PR #24's "Around Boston" and other-schools sections, restyled. Layouts of About, Board, NotFound and the hero stay as on main; only their words change.
- Test: `src/content/copyRules.test.ts`

- [ ] **Step 1: Write the failing test** `copyRules.test.ts`: read every file in `src/content/` and `index.html` with `fs`, and assert none matches `/\bCS\b/`, `/\bclub\b/i`, `/microgrant/i`, `/founders circle/i`, or `/@bu\.edu address/`.
- [ ] **Step 2: Run** it. Expected: FAIL on the content not yet ported/renamed.
- [ ] **Step 3: Port** the wording file by file from `git diff main...feat/boston-builders -- <file>`, applying the voice rule and the constraints.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Wording: no page assumes you code, study CS or are at BU"`

### Task 9: Check it all and hand over

- [ ] **Step 1:** `npm run typecheck && npm run lint && npm test && npm run build`, all PASS.
- [ ] **Step 2:** `rg -n "tone-|--gold|font-serif|Pictogram|uppercase" $(git diff --name-only main...HEAD)` returns nothing new.
- [ ] **Step 3:** With the dev server on 5173, capture `/`, `/engineering`, `/business`, `/pitch-competitions`, `/business/playbook`, `/wins?kind=startups`, `/join`, `/events` at 1440px and 390px (Playwright with `executablePath: '/usr/bin/brave'`); review against the constraints.
- [ ] **Step 4:** Show the user the screenshots. Do not push or open a PR until they approve; then the PR body credits PR #24's author and links #24, and its description lists migrations 0021 and 0022.
