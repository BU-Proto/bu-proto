import {
  dangerousIn,
  type DiscordChannel,
  type DiscordMember,
  type DiscordMessage,
  type DiscordRole,
  SLASH_COMMANDS,
} from '../../shared/discord.ts'
import { ApiError } from './http.ts'

// A small client for Discord's REST API, for the Proto bot. There's no gateway connection and no
// process of its own: the Worker calls Discord when someone asks (the portal, an MCP tool), with
// the bot token, and everything stays inside the one server DISCORD_GUILD_ID names. A channel,
// member or role from another server the bot might be in is "not found".
//
// The token goes in the Authorization header and nowhere else: never in a log, an error or a
// response. Errors say what Discord refused in words, from Discord's own message.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

const API = 'https://discord.com/api/v10'
/** Discord asks bots to say who they are this way. */
const USER_AGENT = 'DiscordBot (https://proto.boston, 1.0)'
/** The longest a 429 is waited out inside a request. Longer than this, the caller hears about it. */
const MAX_WAIT_MS = 10_000
/** Members come 1,000 a page; ten pages is more than Proto's server will have for a long while. */
const MEMBER_PAGES = 10

/** Channel types: 0 text, 5 announcement, 4 category, 10–12 threads. */
const LISTED_CHANNELS = new Set([0, 5])
const MESSAGE_CHANNELS = new Set([0, 5, 10, 11, 12])
const CATEGORY = 4

export interface DiscordSettings {
  token: string
  guildId: string
  appId: string
  publicKey: string
}

const setting = (env: Env, name: string) => String((env as unknown as Record<string, unknown>)[name] ?? '').trim()

/** The bot's settings, trimmed; a missing one is ''. */
export function discordSettings(env: Env): DiscordSettings {
  return {
    token: setting(env, 'DISCORD_BOT_TOKEN'),
    guildId: setting(env, 'DISCORD_GUILD_ID'),
    appId: setting(env, 'DISCORD_APP_ID'),
    publicKey: setting(env, 'DISCORD_PUBLIC_KEY'),
  }
}

/** Why the bot can't be used yet, or null when the token and the server are both set. */
export function notConnectedReason(settings: Pick<DiscordSettings, 'token' | 'guildId'>, { pointer = true } = {}): string | null {
  const missing = [!settings.token && 'DISCORD_BOT_TOKEN', !settings.guildId && 'DISCORD_GUILD_ID'].filter(Boolean)
  if (!missing.length) return null
  // `pointer: false` for the setup page itself, which shouldn't send people to itself.
  return `Discord isn’t connected yet: ${missing.join(' and ')} ${missing.length > 1 ? 'aren’t' : 'isn’t'} set.${pointer ? ' The steps are under Access, then Discord.' : ''}`
}

// ---- Discord's JSON, as far as we read it ------------------------------------------------------

interface RawUser {
  id: string
  username: string
  global_name?: string | null
  bot?: boolean
}

interface RawChannel {
  id: string
  type: number
  name?: string
  topic?: string | null
  parent_id?: string | null
  position?: number
  guild_id?: string
}

interface RawMessage {
  id: string
  channel_id: string
  author: RawUser
  content: string
  timestamp: string
  attachments?: { url: string }[]
}

interface RawMember {
  user: RawUser
  nick?: string | null
  roles: string[]
}

interface RawRole {
  id: string
  name: string
  color: number
  position: number
  managed: boolean
  permissions: string
}

// ---- Mapping -----------------------------------------------------------------------------------

/** Text and announcement channels, by category then position, each with its category's name. */
export function toChannels(raw: readonly RawChannel[]): DiscordChannel[] {
  const categories = new Map(raw.filter((channel) => channel.type === CATEGORY).map((channel) => [channel.id, channel]))
  const order = (channel: RawChannel) => {
    const parent = channel.parent_id ? categories.get(channel.parent_id) : undefined
    // Channels outside any category come first in Discord's own sidebar.
    return [parent ? (parent.position ?? 0) + 1 : 0, channel.position ?? 0]
  }
  return raw
    .filter((channel) => LISTED_CHANNELS.has(channel.type))
    .sort((a, b) => {
      const [ca, pa] = order(a)
      const [cb, pb] = order(b)
      return ca - cb || pa - pb
    })
    .map((channel) => ({
      id: channel.id,
      name: channel.name ?? '',
      category: (channel.parent_id && categories.get(channel.parent_id)?.name) || null,
      topic: channel.topic || null,
    }))
}

export function toMessage(raw: RawMessage): DiscordMessage {
  return {
    id: raw.id,
    channelId: raw.channel_id,
    author: {
      id: raw.author.id,
      username: raw.author.username,
      displayName: raw.author.global_name || raw.author.username,
      bot: raw.author.bot === true,
    },
    content: raw.content,
    timestamp: raw.timestamp,
    attachments: (raw.attachments ?? []).map((attachment) => attachment.url),
  }
}

export function toMember(raw: RawMember): DiscordMember {
  return {
    id: raw.user.id,
    username: raw.user.username,
    displayName: raw.nick || raw.user.global_name || raw.user.username,
    globalName: raw.user.global_name ?? null,
    nick: raw.nick ?? null,
    roleIds: raw.roles,
    bot: raw.user.bot === true,
  }
}

/** Every role but @everyone (its id is the server's), highest first, as Discord's settings list them. */
export function toRoles(raw: readonly RawRole[], guildId: string): DiscordRole[] {
  return raw
    .filter((role) => role.id !== guildId)
    .sort((a, b) => b.position - a.position)
    .map((role) => ({
      id: role.id,
      name: role.name,
      color: role.color,
      position: role.position,
      managed: role.managed,
      dangerous: dangerousIn(role.permissions),
    }))
}

/** Why the portal won't hand out this role, or null when it may. */
export function refuseToGive(role: DiscordRole | undefined): string | null {
  if (!role) return 'There’s no such role in the Proto server (deleted in Discord?).'
  if (role.managed) return `${role.name} belongs to an integration (a bot or boosts), so nobody can be given it.`
  if (role.dangerous.length) {
    return `${role.name} has server-admin permissions (${role.dangerous.join(', ')}), so the portal won’t hand it out. Give it in Discord itself.`
  }
  return null
}

// ---- Errors ------------------------------------------------------------------------------------

/** Discord's error in words. Its own message is safe to show; the request (and so the token) isn't in it. */
function discordError(status: number, data: unknown): ApiError {
  const said = typeof data === 'object' && data !== null && typeof (data as { message?: unknown }).message === 'string' ? (data as { message: string }).message : ''
  if (status === 401) return new ApiError(502, 'Discord turned the bot token down. Check DISCORD_BOT_TOKEN (Access, then Discord).')
  if (status === 403) {
    return new ApiError(
      502,
      `Discord says the bot isn’t allowed to do that${said ? ` (${said})` : ''}. Check the bot’s permissions in the server, and that its role sits above any role it hands out.`,
    )
  }
  if (status === 404) return new ApiError(404, `Discord couldn’t find that${said ? ` (${said})` : ''}. It may have been deleted.`)
  if (status === 400) return new ApiError(400, `Discord turned that down${said ? `: ${said}` : ''}.`)
  return new ApiError(502, `Discord had a problem (HTTP ${status}). Try again in a minute.`)
}

// ---- The client --------------------------------------------------------------------------------

export interface ClientOptions {
  /** For tests: stands in for the global fetch. */
  fetch?: typeof fetch
  /** For tests: how a 429 is waited out. */
  wait?: (ms: number) => Promise<void>
}

export interface DiscordClient {
  guildId: string
  guild(): Promise<{ id: string; name: string }>
  channels(): Promise<DiscordChannel[]>
  messages(channelId: string, options: { limit: number; before?: string }): Promise<DiscordMessage[]>
  send(channelId: string, content: string): Promise<DiscordMessage>
  members(): Promise<DiscordMember[]>
  roles(): Promise<DiscordRole[]>
  createRole(input: { name: string; color?: string }, reason: string): Promise<DiscordRole>
  /** Give a member a role. `roles` saves a request when the caller has the list already. */
  addRole(userId: string, roleId: string, reason: string, roles?: readonly DiscordRole[]): Promise<void>
  removeRole(userId: string, roleId: string, reason: string): Promise<void>
  /** Register /win and /github (SLASH_COMMANDS) in the Proto server, replacing its whole set. */
  registerCommands(): Promise<string[]>
}

const defaultWait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A client for the Proto server, or a 503 saying what isn't set up yet. */
export function discordClient(env: Env, options: ClientOptions = {}): DiscordClient {
  const settings = discordSettings(env)
  const reason = notConnectedReason(settings)
  if (reason) throw new ApiError(503, reason)
  const { token, guildId, appId } = settings
  const doFetch = options.fetch ?? fetch
  const wait = options.wait ?? defaultWait

  async function request<T>(method: string, path: string, init: { body?: unknown; reason?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bot ${token}`, 'User-Agent': USER_AGENT }
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'
    // Shows in the server's audit log, so the owners can see who in the portal did it.
    if (init.reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(init.reason.slice(0, 400))
    const body = init.body === undefined ? undefined : JSON.stringify(init.body)

    // A 429 is waited out once, for as long as Discord says (if that's short); a second one fails.
    for (let attempt = 0; ; attempt++) {
      let response: Response
      try {
        response = await doFetch(`${API}${path}`, { method, headers, body })
      } catch {
        throw new ApiError(502, 'Couldn’t reach Discord. Try again in a minute.')
      }
      if (response.status === 429) {
        const data = (await response.json().catch(() => ({}))) as { retry_after?: unknown }
        const seconds = Number(data.retry_after ?? response.headers.get('Retry-After') ?? 1)
        const ms = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) : 1000
        if (attempt === 0 && ms <= MAX_WAIT_MS) {
          await wait(ms)
          continue
        }
        throw new ApiError(429, `Discord is rate limiting the bot. Try again in ${Math.max(1, Math.ceil(ms / 1000))} seconds.`)
      }
      if (response.status === 204) return null as T
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) throw discordError(response.status, data)
      return data as T
    }
  }

  /** A channel of this server that holds messages, or 404. */
  async function ownChannel(channelId: string): Promise<RawChannel> {
    const channel = await request<RawChannel>('GET', `/channels/${channelId}`)
    if (channel.guild_id !== guildId || !MESSAGE_CHANNELS.has(channel.type)) throw new ApiError(404, 'That isn’t a text channel in the Proto server.')
    return channel
  }

  const roles = async () => toRoles(await request<RawRole[]>('GET', `/guilds/${guildId}/roles`), guildId)

  return {
    guildId,

    async guild() {
      const guild = await request<{ id: string; name: string }>('GET', `/guilds/${guildId}`)
      return { id: guild.id, name: guild.name }
    },

    async channels() {
      return toChannels(await request<RawChannel[]>('GET', `/guilds/${guildId}/channels`))
    },

    async messages(channelId, { limit, before }) {
      await ownChannel(channelId)
      const query = new URLSearchParams({ limit: String(limit) })
      if (before) query.set('before', before)
      return (await request<RawMessage[]>('GET', `/channels/${channelId}/messages?${query}`)).map(toMessage)
    },

    async send(channelId, content) {
      await ownChannel(channelId)
      // parse: [] means nothing in the text pings anyone: no @everyone, @here, roles or users.
      const message = await request<RawMessage>('POST', `/channels/${channelId}/messages`, { body: { content, allowed_mentions: { parse: [] } } })
      return toMessage(message)
    },

    async members() {
      const all: DiscordMember[] = []
      let after = '0'
      for (let page = 0; page < MEMBER_PAGES; page++) {
        const batch = await request<RawMember[]>('GET', `/guilds/${guildId}/members?limit=1000&after=${after}`)
        all.push(...batch.map(toMember))
        if (batch.length < 1000) break
        after = batch[batch.length - 1].user.id
      }
      return all
    },

    roles,

    async createRole({ name, color }, reason) {
      // No permissions at all, ever: a role from the portal is a label, never a key to the server.
      const role = await request<RawRole>('POST', `/guilds/${guildId}/roles`, {
        body: { name, permissions: '0', color: color ? parseInt(color.replace(/^#/, ''), 16) : 0, hoist: false, mentionable: false },
        reason,
      })
      return toRoles([role], guildId)[0]
    },

    async addRole(userId, roleId, reason, known) {
      const refusal = refuseToGive((known ?? (await roles())).find((role) => role.id === roleId))
      if (refusal) throw new ApiError(400, refusal)
      await request('PUT', `/guilds/${guildId}/members/${userId}/roles/${roleId}`, { reason })
    },

    async removeRole(userId, roleId, reason) {
      const role = (await roles()).find((entry) => entry.id === roleId)
      if (!role) throw new ApiError(404, 'There’s no such role in the Proto server.')
      if (role.managed) throw new ApiError(400, `${role.name} belongs to an integration, so it can’t be taken off anyone.`)
      await request('DELETE', `/guilds/${guildId}/members/${userId}/roles/${roleId}`, { reason })
    },

    async registerCommands() {
      if (!appId) throw new ApiError(503, 'DISCORD_APP_ID isn’t set, so there’s no app to register the commands under.')
      // A PUT replaces the server's whole set, so a command taken out of SLASH_COMMANDS goes too.
      const saved = await request<{ name: string }[]>('PUT', `/applications/${appId}/guilds/${guildId}/commands`, { body: SLASH_COMMANDS })
      return saved.map((command) => `/${command.name}`)
    },
  }
}

/**
 * Replace a deferred slash-command reply ("Proto is thinking…") with the answer. Authorised by the
 * interaction's own token, which Discord gives each command for 15 minutes; no bot token needed.
 */
export async function editInteractionReply(appId: string, interactionToken: string, content: string, doFetch: typeof fetch = fetch): Promise<void> {
  const response = await doFetch(`${API}/webhooks/${appId}/${interactionToken}/messages/@original`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  })
  // The token is in the URL, so only the status is worth logging.
  if (!response.ok) console.error('discord: editing a slash-command reply failed', response.status)
}
