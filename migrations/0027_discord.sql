-- The Proto Discord bot (worker/lib/discord.ts, worker/routes/discord.ts, the slash commands in
-- worker/routes/discordInteractions.ts).
--
-- - roles.discord_role_id: the Discord role a portal role maps to, or NULL for none. Sync to
--   Discord gives each holder of the portal role that Discord role. Set from the role's page in the
--   portal (or the MCP tool), never by saving the role itself, and never on a public route.
-- - profiles.github: someone's GitHub username, without the URL. Team only, like Discord: the Team
--   page and Your profile. /github in Discord sets it too.
-- - wins.submitted_by: who sent a win in, when it didn't come from someone in the portal (e.g.
--   "@maya on Discord"). Shown on the draft in the portal, never on the site.

ALTER TABLE roles ADD COLUMN discord_role_id TEXT;
ALTER TABLE profiles ADD COLUMN github TEXT NOT NULL DEFAULT '';
ALTER TABLE wins ADD COLUMN submitted_by TEXT NOT NULL DEFAULT '';
