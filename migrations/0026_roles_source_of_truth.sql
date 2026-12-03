-- One source of truth for every position in Proto. Before this, a role's name lived in eight
-- places (roles, board_members.role, admins.seat, two lists in shared/, the pitches in
-- src/content/seats.ts, hard-coded copy) and nothing tied a person to the seat they held.
--
-- Now:
-- - `roles` is the list of positions. Its tier (president, board, team) says how senior it is and
--   what its holders can change; a board role's areas say which parts of the portal it looks after.
--   The pitch that was in seats.ts moves onto the row, so renaming a role can't lose it.
-- - `role_holders` is who holds each role. Holding one is what gives someone their access
--   (worker/lib/session.ts adminFor), on top of the level the Access page sets by hand.
-- - `profiles` is everyone's own card: the public half (name, photo, headline, links) is what
--   /board shows; the rest (emails, phone, Discord) only the team sees, on the Team page.
--
-- `board_members` and `admins.seat` stay for now so nothing is lost; the site and portal stop
-- reading them. A later migration can drop them once the board page has been checked.

-- ---- Roles ---------------------------------------------------------------------------------

ALTER TABLE roles ADD COLUMN tier TEXT NOT NULL DEFAULT 'team' CHECK (tier IN ('president', 'board', 'team'));
-- Comma-separated, from partnerships, fund, community, scouting. Only counts for the board tier.
ALTER TABLE roles ADD COLUMN areas TEXT NOT NULL DEFAULT '';
ALTER TABLE roles ADD COLUMN headline TEXT NOT NULL DEFAULT '';
-- JSON lists of strings.
ALTER TABLE roles ADD COLUMN own TEXT NOT NULL DEFAULT '[]';
ALTER TABLE roles ADD COLUMN gets TEXT NOT NULL DEFAULT '[]';
ALTER TABLE roles ADD COLUMN first_month TEXT NOT NULL DEFAULT '[]';
ALTER TABLE roles ADD COLUMN fit TEXT NOT NULL DEFAULT '';

-- A role was a board seat when someone typed "Board" as its team. Now the tier says so.
UPDATE roles SET tier = 'board' WHERE lower(trim(team)) = 'board';
UPDATE roles SET team = '' WHERE lower(trim(team)) = 'board';

-- The areas each seat looked after (they were hard-coded in shared/access.ts as AREA_SEATS).
UPDATE roles SET areas = 'partnerships' WHERE lower(trim(title)) = 'head of partnerships';
UPDATE roles SET areas = 'fund' WHERE lower(trim(title)) = 'head of the fund';
UPDATE roles SET areas = 'community' WHERE lower(trim(title)) = 'head of community';
UPDATE roles SET areas = 'scouting' WHERE lower(trim(title)) = 'head of scouting';

-- The pitches from src/content/seats.ts, word for word.
UPDATE roles SET
  headline = 'Bring Boston’s startups, VCs and hackathons to BU.',
  own = '["The sponsor pipeline","Company partners","Partner hackathons"]',
  gets = '["First contact with founders and investors, on behalf of a BU-sponsored org","Your name on every sponsor deck"]',
  first_month = '["A list of 20 targets","5 conversations","1 signed partner or sponsor"]',
  fit = 'you already DM founders for fun.'
WHERE lower(trim(title)) = 'head of partnerships';

UPDATE roles SET
  headline = 'Build the fund that sends BU students to hackathons.',
  own = '["Setting up the travel fund from zero","Eligibility and criteria","The budget, then running it"]',
  gets = '["A student grant program you designed and run","A rare line on a résumé"]',
  first_month = '["The fund’s structure and criteria, written down","Funding sources identified","A launch date"]',
  fit = 'you like spreadsheets and want to say you ran money.'
WHERE lower(trim(title)) = 'head of the fund';

UPDATE roles SET
  headline = 'Be the person every builder group at BU knows.',
  own = '["Build nights and Proto events","Spark!, Innovate@BU, clubs, departments"]',
  gets = '["A direct line to the people who run BU’s innovation programs","Co-host credit on every joint event"]',
  first_month = '["1 build night run end to end","Intro meetings with Spark! and Innovate@BU","1 co-hosted event on the calendar"]',
  fit = 'you already know half the club presidents.'
WHERE lower(trim(title)) = 'head of community';

UPDATE roles SET
  headline = 'Find every builder at BU before anyone else does.',
  own = '["Scouting team of 3 to 5","Bringing builders and founders into Proto","Wins wall and member spotlights","Socials"]',
  gets = '["You built and ran a talent pipeline, the same work VC scouts do","You’re the one who brings founders into the VC sessions"]',
  first_month = '["Recruit 2 scouts","25 builders found and contacted","5 spotlights posted"]',
  fit = 'you always know who’s building what.'
WHERE lower(trim(title)) = 'head of scouting';

-- ---- Who holds each role -------------------------------------------------------------------

CREATE TABLE role_holders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  -- Their portal email. NULL only for someone nobody has linked to an account yet (the board
  -- cards brought over below have no email); a president links them on the role's page.
  email TEXT COLLATE NOCASE,
  -- What shows for an unlinked holder. A linked one shows their profile instead, falling back to these.
  name TEXT NOT NULL DEFAULT '',
  photo TEXT,
  links TEXT NOT NULL DEFAULT '[]',
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX role_holders_role ON role_holders (role_id);
CREATE INDEX role_holders_email ON role_holders (email);
-- One person holds a role once.
CREATE UNIQUE INDEX role_holders_once ON role_holders (role_id, email) WHERE email IS NOT NULL;

-- ---- Profiles ------------------------------------------------------------------------------

CREATE TABLE profiles (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  -- Public: what /board shows for them.
  display_name TEXT NOT NULL DEFAULT '',
  photo TEXT,
  headline TEXT NOT NULL DEFAULT '',
  links TEXT NOT NULL DEFAULT '[]',
  -- Team only: the Team page (the contact sheet). Never on a public route.
  bu_email TEXT NOT NULL DEFAULT '',
  personal_email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  discord TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---- Bringing the board page over ----------------------------------------------------------
-- Every real board card becomes a holder of the role its text names, matched on the title with
-- case and outer spaces ignored. A card whose text matches no role makes that role (it was a
-- seat on the board page, so it's on the board; "President" in it makes it a president role).
-- No guessing beyond the exact title: "Head of Strategy and Fund" stays its own role, next to
-- Head of the Fund, until someone merges them in the portal.

INSERT INTO roles (title, tier, team, summary, description, commitment, apply_by, questions, filled, position, placeholder, published)
SELECT
  trim(b.role),
  CASE WHEN lower(b.role) LIKE '%president%' THEN 'president' ELSE 'board' END,
  '', '', '', '', '', '[]', 1, MIN(b.position), 0, 1
FROM board_members b
WHERE b.placeholder = 0 AND b.published = 1 AND trim(b.role) <> ''
  AND NOT EXISTS (SELECT 1 FROM roles r WHERE lower(trim(r.title)) = lower(trim(b.role)))
GROUP BY lower(trim(b.role));

INSERT INTO role_holders (role_id, email, name, photo, links, position, created_by)
SELECT r.id, NULL, b.name, b.photo, b.links, b.position, 'migration 0026'
FROM board_members b
JOIN roles r ON lower(trim(r.title)) = lower(trim(b.role))
WHERE b.placeholder = 0 AND b.published = 1
ORDER BY b.position, b.id;

-- Link a card to an account when exactly one portal sign-in has that exact name.
UPDATE role_holders
SET email = (
  SELECT lower(s.email) FROM admin_sessions s
  WHERE lower(trim(s.name)) = lower(trim(role_holders.name))
  GROUP BY lower(s.email)
)
WHERE email IS NULL
  AND (
    SELECT COUNT(DISTINCT lower(s.email)) FROM admin_sessions s
    WHERE lower(trim(s.name)) = lower(trim(role_holders.name))
  ) = 1;

-- Whoever has a seat typed on the Access page that names a role holds it too. INSERT OR IGNORE
-- skips anyone already linked to that role above.
INSERT OR IGNORE INTO role_holders (role_id, email, name, position, created_by)
SELECT r.id, lower(a.email), '', 0, 'migration 0026'
FROM admins a
JOIN roles r ON lower(trim(r.title)) = lower(trim(a.seat))
WHERE trim(a.seat) <> '';

-- A linked board card's photo and links seed that person's profile, so /board looks the same.
INSERT OR IGNORE INTO profiles (email, display_name, photo, links, updated_by)
SELECT h.email, h.name, h.photo, h.links, 'migration 0026'
FROM role_holders h
WHERE h.email IS NOT NULL AND h.name <> ''
GROUP BY h.email;

-- A role someone holds isn't taking applications.
UPDATE roles SET filled = 1 WHERE id IN (SELECT role_id FROM role_holders);

-- What this can't do on its own: board cards whose name matches no portal sign-in stay unlinked
-- (email NULL). They show on /board as before, but give nobody access until a president links
-- them to an email on the role's page in the portal (Roles → the role → People in this role).
