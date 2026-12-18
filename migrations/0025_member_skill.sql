-- What each member brings to a team (SKILLS in shared/constants.ts): code, design, business and
-- ops, an idea, or just curious. Asked on the join form so a student who doesn't code sees a
-- place for themselves, and so team matching can pair an idea with someone who can build it.
-- '' for everyone who joined before the question.
ALTER TABLE members ADD COLUMN skill TEXT NOT NULL DEFAULT '';
