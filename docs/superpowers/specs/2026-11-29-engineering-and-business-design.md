# Engineering and Business: a lighter take on PR 24

## Intent

PR #24 (`feat/boston-builders`) set out to make Proto appealing to business students. To get there it
also repainted the site, dropped the code look and cut the wins from the home page, and added
Founders Circle, a Boston film and a map. The result is 168 files and is "a bit much".

The goal of this work: **Proto appeals to business students without losing the engineering
students who build things and like to show off what they've won.** One site with two ways in, not
a repaint.

Who it's for: anyone in Boston who builds, at any school or none. That wording from PR 24 stays,
kept open-ended for now.

## Goals

- Two groups, **Engineering** and **Business**, each with its own page. "CS" is not used anywhere
  user-facing: naming a group after a major tells everyone else it isn't for them.
- Business students find a real way in: the Business group page, pitch competitions, a business
  playbook, and wins that count pitch prizes, launches, first customers and money raised.
- Engineers still see what they came for: main's ASCII field and code look, and the wins (orbit,
  latest wins, tally, schools won at) up front on the home page.
- PR 24's wording pass, so no page assumes you code, study CS, are at BU or are a student.

## Non-goals (held back, not deleted)

These stay in PR 24's branch history, and each can come back later as its own PR:

- The new look: halftone dots in place of the ASCII field, Dropbox-style colour tiles, the tone
  colours, gold, the serif, pictograms.
- Founders Circle: `/founders`, migration 0023, the admin Programs page, invite-only events,
  applicant emails.
- The Boston montage film, `film/`, `public/media/boston-montage*`, `docs/hero-montage.md`.
- The Boston map (`BostonMap`), "Proto is for you if" tiles (`Welcome`), `StartedHereWall`,
  `GroupsBento`, `FoundersTeaser`, `FilmSection`, the new `Firesides` home section.
- `docs/concept.md` and `docs/marketing-plan.md` (they describe the full PR 24 vision).

## Anti-goals

- The site must not read as "now a business club": the engineering identity and the wins stay as
  prominent as on main today.
- Nothing from PR 24's look sneaks back in through ported components.
- No regressions to existing URLs (`/hackathons`, `/grants`, `/wins`, `/resources/playbook` stay
  where they are).

## Constraints

Standing site rules apply to everything ported:

- Never call Proto a "club". Grants are only ever "coming soon" and are a hackathon travel fund only
  (PR 24's "Microgrants for a first version" line must be fixed).
- No chips or pills, no ALL-CAPS or monospace eyebrow labels, no middle-dot meta strings, no
  left-edge accent stripes, buttons sized to content, no AI-template card grids.
- One palette: main's black ground, near-black panels, white ink; the ASCII field is the only
  multicolour element. Reading copy sits on the ground with rules between items; panels are for
  forms.
- Public URLs are names only, no ids.
- Typecheck, lint, tests and build must pass.

## Approaches considered

- **A. Trim PR 24 in place** on the teammate's branch. Keeps their PR, but buries the result under
  thousands of lines of reverts and pushes a big rewrite onto someone else's branch.
- **B. New branch from main, port only what's kept.** *Chosen.* Most of the wording lives in
  `src/content/`, which ports cleanly without the look. The PR shows only what's new.
- **C. Several PRs** (wording, groups, business pages). Tidiest history, more ceremony than needed.

## What gets built (branch `feat/engineering-business` from `main`)

1. **Groups.** Port `src/content/groups.ts`, `GroupPage`, and the `/business` route; add
   `/engineering` in place of `/cs` (slug `engineering`, name "Engineering", "Engineering group,
   everyone welcome"). Rename every user-facing "CS" in ported copy (about 50 mentions across 25
   files in PR 24), including `?group=cs` filters and event `KIND_GROUP`. The group pages are
   restyled in main's look: no tones, no pictograms, activities as a ruled list on the ground.
2. **Group tabs.** Port `GroupTabs` (the bar linking a group's pages: Engineering → Overview,
   Hackathons, Wins, Playbook, Grants; Business → Overview, Pitch competitions, Wins, Playbook), in
   main's look and without pill styling.
3. **Business pages.** Port `/pitch-competitions` (`PitchCompetitions`, `competitions.ts`) and
   `/business/playbook` (`BusinessPlaybook`, `businessGuides.ts`), restyled in main's look.
4. **Wins of every kind.** Port migration 0022 (`wins.kind`, default "Hackathon"), the worker and
   admin changes it needs, and the wins page's group/kind filters.
5. **Members.** Port migration 0021 (school, field, what you're building), the join form fields,
   join and fund forms taking any email (drop the `@bu.edu` rule), and showing the new fields on the
   admin person page.
6. **Wording.** Port PR 24's copy changes in `src/content/*`, `index.html` and worker emails, minus
   anything about the held-back pieces (Founders Circle, film, map, firesides-every-two-weeks home
   section), with CS → Engineering, and checked against the constraints above.
7. **Home.** Main's home page stays as it is (hero, ASCII journey, event ledger, wins orbit, latest
   wins, tally) with PR 24's hero wording, plus one new section offering the two ways in:
   Engineering and Business, in main's look.
8. **Nav.** About, Events, Groups (Engineering, Business), Wins, Resources in the pill; Hackathons
   and Grants move under Engineering's tabs and stay reachable from the Groups menu lines and the
   footer.

## Decisions after review

- **Build nights (the user's call).** The weekly night is "Build night", for engineers and business
  students alike, as in PR 24. Port PR 24's event kinds (Build night, Fireside, Social, Pitch night
  alongside the existing ones). Hack night, Why hackathons and Prep night become Engineering group
  nights; Pitch night is Business's. Existing 'Hack night' rows keep their kind (no data change);
  new weekly nights are created as Build nights.
- **Rhythm (my call).** Firesides join the semester rhythm, but hackathon trips stay in it: they
  are the engineers' headline. Port the Firesides section on `/events`, restyled; not on home.
- **Voice (my call, correctable).** Port only the edits that stop a page assuming you code, study
  CS, are at BU or are a student. Don't port the founder-first voice ("a home for Boston's
  founders"); Proto still sounds like builders. Where a PR 24 content diff mixes both, rewrite it.
- **Wins (my call).** The wins page filters by kind (Hackathon, Pitch competition, Launch, First
  customers, Funding), not by group: an engineering team's launch must not show under Business.
  Drop PR 24's kind→group mapping and `?group=` filters; group tabs link to `/wins` filtered by
  kind (Engineering → Hackathon; Business → the rest). The home orbit, tally and schools-won-at
  stay as on main.
- **Engineering (my call).** CS renamed, covering code and hardware. The member `FIELDS` list keeps
  "Computer science" and "Engineering" separate.
- **Unlisted PR 24 pieces (my call).** Port: the "Not a student" year option; Resources' "Around
  Boston" and other-schools sections (restyled; the nav keeps "The playbook" under Resources and
  adds "Around Boston"). Wording only, layout as on main: the hero (headline only, no lede, buttons
  or "Next up"), About, Board, NotFound.

## Left to the builder

- How to port: checking out files from `feat/boston-builders` and stripping, or re-applying hunks by
  hand. Whatever keeps the look out.
- Layout and copy of the home's two-ways-in section, inside the constraints.
- Which worker/admin edits in PR 24 belong to 0021/0022 vs Founders Circle; port only the former.
- Tests for the ported worker changes, following PR 24's where they exist.

## Open (the user's call, after the build)

- Whether to comment on PR 24 pointing at the new PR; nothing is posted to GitHub without asking.
- Credit for the teammate who wrote PR 24 (a co-author line on the port commits is the default).
