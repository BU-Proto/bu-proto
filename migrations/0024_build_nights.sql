-- Hack night becomes build night: the same weekly night under a name that doesn't assume you
-- code, so a student with an idea, a deck or a design reads it as theirs too. The kind changes
-- in shared/constants.ts; this moves the rows already saved under the old name, and the words
-- in their titles and write-ups. Sent emails keep what they said.
UPDATE events
SET kind = 'Build night', updated_at = datetime('now')
WHERE kind = 'Hack night';

UPDATE events
SET title = REPLACE(REPLACE(title, 'Hack night', 'Build night'), 'hack night', 'build night'),
    text = REPLACE(REPLACE(text, 'Hack night', 'Build night'), 'hack night', 'build night'),
    description = REPLACE(REPLACE(description, 'Hack night', 'Build night'), 'hack night', 'build night'),
    agenda = REPLACE(REPLACE(agenda, 'Hack night', 'Build night'), 'hack night', 'build night'),
    updated_at = datetime('now')
WHERE title LIKE '%hack night%' OR text LIKE '%hack night%' OR description LIKE '%hack night%' OR agenda LIKE '%hack night%';

UPDATE roles
SET summary = REPLACE(REPLACE(summary, 'Hack night', 'Build night'), 'hack night', 'build night'),
    description = REPLACE(REPLACE(description, 'Hack night', 'Build night'), 'hack night', 'build night'),
    updated_at = datetime('now')
WHERE summary LIKE '%hack night%' OR description LIKE '%hack night%';

-- What Claude says Proto is when it drafts an email. Only the seeded wording: an answer someone
-- has since saved in the portal is theirs to keep.
UPDATE facts
SET value = 'A BU-sponsored home base for students who make things, in any major: engineers, designers and business students, first-timers, hackathon regulars and student founders. Build nights, hackathon trips, prep nights and demo nights. Nobody needs to code to belong. Never call it a club.',
    source = 'docs/concept.md',
    updated_at = datetime('now')
WHERE label = 'What Proto is'
  AND value = 'A BU-sponsored home base for students who make things: first-time CS students, hackathon regulars and student founders. Hack nights, hackathon trips, prep nights and demo nights. Never call it a club.';
