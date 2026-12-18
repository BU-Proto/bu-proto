import { Hono, type Context } from 'hono'
import {
  BOT_PERMISSIONS,
  BOT_PERMISSIONS_VALUE,
  discordMessageInput,
  discordMessagesQuery,
  discordRoleInput,
  discordRoleLinkInput,
  inviteUrl,
  SNOWFLAKE,
  type DiscordRoleLink,
  type DiscordStatus,
} from '../../shared/api'
import { discordClient, discordSettings, notConnectedReason } from '../lib/discord'
import { syncRolesToDiscord } from '../lib/discordSync'
import { ApiError, idParam, parseInput, readBody } from '../lib/http'
import type { AppEnv } from '../types'

// The Proto Discord bot, from the portal (and so from MCP, which calls these same routes). Every
// call goes to Discord's REST API with the bot token (lib/discord.ts); nothing runs between calls.
//
//   GET    /api/admin/discord/status                          whether the bot is set up, and the invite link
//   GET    /api/admin/discord/channels                        text channels
//   GET    /api/admin/discord/channels/:id/messages           recent messages (limit, before)
//   POST   /api/admin/discord/channels/:id/messages           post plain text, pinging nobody (board and up)
//   GET    /api/admin/discord/members                         everyone in the server
//   GET    /api/admin/discord/roles, POST                     the server's roles; make one (admin)
//   PUT/DELETE /api/admin/discord/members/:userId/roles/:roleId   give or take a role (admin)
//   GET    /api/admin/discord/role-links, PUT /:roleId        which Discord role each portal role maps to (admin)
//   POST   /api/admin/discord/sync                            give every mapped role's holders its Discord role (admin)
//   POST   /api/admin/discord/commands                        register /win and /github in the server (admin)
//
// Who can do what is lib/access.ts (WRITE_GATES); reads are open to anyone signed in, like the rest
// of the portal. Without the token or the server id, everything but status answers 503.

const app = new Hono<AppEnv>()

function snowflakeParam(c: Context<AppEnv>, name: string): string {
  const value = c.req.param(name) ?? ''
  if (!SNOWFLAKE.test(value)) throw new ApiError(404, 'Not found.')
  return value
}

/** For the server's audit log: who in the portal did it. */
const byWhom = (c: Context<AppEnv>, what: string) => `${what} from the Proto portal, by ${c.var.admin.email}`

app.get('/api/admin/discord/status', async (c) => {
  const settings = discordSettings(c.env)
  const status: DiscordStatus = {
    connected: false,
    guildName: null,
    reason: notConnectedReason(settings, { pointer: false }),
    configured: { botToken: !!settings.token, guildId: !!settings.guildId, appId: !!settings.appId, publicKey: !!settings.publicKey },
    inviteUrl: settings.appId ? inviteUrl(settings.appId, settings.guildId || undefined) : null,
    permissions: { value: BOT_PERMISSIONS_VALUE, names: BOT_PERMISSIONS.map((permission) => permission.label) },
  }
  if (status.reason) return c.json(status)
  try {
    const guild = await discordClient(c.env).guild()
    return c.json({ ...status, connected: true, guildName: guild.name })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Couldn’t reach Discord.'
    // A 404 here means the bot isn't in that server (or the id is wrong).
    const reason = error instanceof ApiError && error.status === 404 ? 'The bot isn’t in the server DISCORD_GUILD_ID names. Invite it with the link below, or check the id.' : message
    return c.json({ ...status, reason })
  }
})

app.get('/api/admin/discord/channels', async (c) => c.json({ items: await discordClient(c.env).channels() }))

app.get('/api/admin/discord/channels/:id/messages', async (c) => {
  const client = discordClient(c.env)
  const query = parseInput(discordMessagesQuery, { limit: c.req.query('limit') ?? undefined, before: c.req.query('before') || undefined })
  return c.json({ items: await client.messages(snowflakeParam(c, 'id'), query) })
})

app.post('/api/admin/discord/channels/:id/messages', async (c) => {
  const client = discordClient(c.env)
  const { content } = await readBody(c, discordMessageInput)
  return c.json({ item: await client.send(snowflakeParam(c, 'id'), content) }, 201)
})

app.get('/api/admin/discord/members', async (c) => c.json({ items: await discordClient(c.env).members() }))

app.get('/api/admin/discord/roles', async (c) => c.json({ items: await discordClient(c.env).roles() }))

app.post('/api/admin/discord/roles', async (c) => {
  const client = discordClient(c.env)
  const input = await readBody(c, discordRoleInput)
  return c.json({ item: await client.createRole(input, byWhom(c, 'Made')) }, 201)
})

app.put('/api/admin/discord/members/:userId/roles/:roleId', async (c) => {
  const client = discordClient(c.env)
  await client.addRole(snowflakeParam(c, 'userId'), snowflakeParam(c, 'roleId'), byWhom(c, 'Given'))
  return c.body(null, 204)
})

app.delete('/api/admin/discord/members/:userId/roles/:roleId', async (c) => {
  const client = discordClient(c.env)
  await client.removeRole(snowflakeParam(c, 'userId'), snowflakeParam(c, 'roleId'), byWhom(c, 'Taken off'))
  return c.body(null, 204)
})

// ---- Portal roles ↔ Discord roles --------------------------------------------------------------
// Kept on the roles row (migrations/0027) but set here, not in the role's editor, so saving a role
// never touches it and the public site never sees it.

app.get('/api/admin/discord/role-links', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, discord_role_id FROM roles ORDER BY id').all<{ id: number; discord_role_id: string | null }>()
  const items: DiscordRoleLink[] = results.map((row) => ({ roleId: row.id, discordRoleId: row.discord_role_id || null }))
  return c.json({ items })
})

app.put('/api/admin/discord/role-links/:id', async (c) => {
  const roleId = idParam(c)
  const { discordRoleId } = await readBody(c, discordRoleLinkInput)
  // Picking a role (not clearing one) is checked against the server, when it can be.
  if (discordRoleId && !notConnectedReason(discordSettings(c.env))) {
    const known = await discordClient(c.env).roles()
    if (!known.some((role) => role.id === discordRoleId)) throw new ApiError(400, 'That role isn’t in the Proto server.', { discordRoleId: 'Not in the server' })
  }
  const row = await c.env.DB.prepare(`UPDATE roles SET discord_role_id = ?, updated_at = datetime('now') WHERE id = ? RETURNING id, discord_role_id`)
    .bind(discordRoleId, roleId)
    .first<{ id: number; discord_role_id: string | null }>()
  if (!row) throw new ApiError(404, 'No such role.')
  const item: DiscordRoleLink = { roleId: row.id, discordRoleId: row.discord_role_id || null }
  return c.json({ item })
})

app.post('/api/admin/discord/sync', async (c) => {
  const client = discordClient(c.env)
  return c.json(await syncRolesToDiscord(c.env.DB, client, c.var.admin.email))
})

app.post('/api/admin/discord/commands', async (c) => c.json({ registered: await discordClient(c.env).registerCommands() }))

export default app
