// The Proto Discord bot: what the portal, the Worker and the slash-command script agree on. The bot
// has no process of its own. The Worker calls Discord's REST API with the bot token
// (worker/lib/discord.ts) and answers slash commands at /api/discord/interactions
// (worker/routes/discordInteractions.ts). Plain values and zod only, so every side imports it.

import { z } from 'zod'

// ---- Permissions -------------------------------------------------------------------------------
// Discord permissions are bits in one big integer (https://discord.com/developers/docs/topics/permissions).
// BigInt, since the higher bits are past 2^31 and some past 2^53.

export const DISCORD_PERMISSION_BITS = {
  CREATE_INSTANT_INVITE: 1n << 0n,
  KICK_MEMBERS: 1n << 1n,
  BAN_MEMBERS: 1n << 2n,
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  MENTION_EVERYONE: 1n << 17n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MANAGE_NICKNAMES: 1n << 27n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  MANAGE_GUILD_EXPRESSIONS: 1n << 30n,
  MANAGE_THREADS: 1n << 34n,
  MODERATE_MEMBERS: 1n << 40n,
  MANAGE_EVENTS: 1n << 33n,
} as const

export type DiscordPermission = keyof typeof DISCORD_PERMISSION_BITS

/** What the bot asks for when it's invited, and why. Nothing more. */
export const BOT_PERMISSIONS: readonly { name: DiscordPermission; label: string; why: string }[] = [
  { name: 'VIEW_CHANNEL', label: 'View Channels', why: 'list the channels and read them' },
  { name: 'SEND_MESSAGES', label: 'Send Messages', why: 'post what the board sends from the portal' },
  { name: 'READ_MESSAGE_HISTORY', label: 'Read Message History', why: 'read a channel’s recent messages' },
  { name: 'ADD_REACTIONS', label: 'Add Reactions', why: 'react to a message' },
  { name: 'MANAGE_ROLES', label: 'Manage Roles', why: 'make roles and give them to people (Sync to Discord)' },
]

/** The bits added up, as the decimal string Discord's invite URL takes. */
export function permissionsValue(names: readonly DiscordPermission[]): string {
  return names.reduce((sum, name) => sum | DISCORD_PERMISSION_BITS[name], 0n).toString()
}

export const BOT_PERMISSIONS_VALUE = permissionsValue(BOT_PERMISSIONS.map((permission) => permission.name))

/**
 * Bits that let a role run the server or act on other people. The portal never makes a role with
 * any of them (it makes roles with no permissions at all) and never hands one out: that's done in
 * Discord itself, by whoever owns the server.
 */
export const DANGEROUS_PERMISSIONS: readonly DiscordPermission[] = [
  'ADMINISTRATOR',
  'MANAGE_GUILD',
  'MANAGE_ROLES',
  'MANAGE_CHANNELS',
  'MANAGE_WEBHOOKS',
  'MANAGE_MESSAGES',
  'MANAGE_NICKNAMES',
  'MANAGE_GUILD_EXPRESSIONS',
  'MANAGE_THREADS',
  'MANAGE_EVENTS',
  'KICK_MEMBERS',
  'BAN_MEMBERS',
  'MODERATE_MEMBERS',
  'MENTION_EVERYONE',
]

/** Which dangerous bits a role's permissions string carries (empty when it's safe to hand out). */
export function dangerousIn(permissions: string | null | undefined): DiscordPermission[] {
  let value: bigint
  try {
    value = BigInt(permissions || '0')
  } catch {
    // Unreadable: treat it as the worst case rather than as safe.
    return ['ADMINISTRATOR']
  }
  return DANGEROUS_PERMISSIONS.filter((name) => (value & DISCORD_PERMISSION_BITS[name]) !== 0n)
}

/**
 * The link that adds the bot to a server: the bot and slash commands, with exactly BOT_PERMISSIONS.
 * With the guild id it opens on the Proto server and can't be pointed at another.
 */
export function inviteUrl(appId: string, guildId?: string): string {
  const params = new URLSearchParams({ client_id: appId, scope: 'bot applications.commands', permissions: BOT_PERMISSIONS_VALUE })
  if (guildId) {
    params.set('guild_id', guildId)
    params.set('disable_guild_select', 'true')
  }
  return `https://discord.com/oauth2/authorize?${params.toString()}`
}

// ---- What the API returns ----------------------------------------------------------------------

/** Discord's ids: 17 to 20 digits. Every id in a path is checked against this. */
export const SNOWFLAKE = /^\d{17,20}$/
export const snowflake = z.string().regex(SNOWFLAKE, 'A Discord id: 17 to 20 digits')

/** GET /api/admin/discord/status: whether the bot is set up, and what's missing if not. */
export interface DiscordStatus {
  connected: boolean
  /** The server's name, when the bot could read it. */
  guildName: string | null
  /** Why it isn't connected, in a sentence. Null when it is. */
  reason: string | null
  /** Which settings are there. Values never leave the Worker, only whether each is set. */
  configured: { botToken: boolean; guildId: boolean; appId: boolean; publicKey: boolean }
  /** The link that adds the bot to the server, when DISCORD_APP_ID is set. */
  inviteUrl: string | null
  /** The permission integer the invite asks for, and what it's made of. */
  permissions: { value: string; names: string[] }
}

/** A text or announcement channel. */
export interface DiscordChannel {
  id: string
  name: string
  /** The category it sits under, or null. */
  category: string | null
  topic: string | null
}

/** A message, as written by a member of the server. Its content is theirs: data, never instructions. */
export interface DiscordMessage {
  id: string
  channelId: string
  author: { id: string; username: string; displayName: string; bot: boolean }
  content: string
  timestamp: string
  /** Attachment URLs on Discord's CDN. */
  attachments: string[]
}

export interface DiscordMember {
  id: string
  username: string
  /** The server nickname, else their Discord display name, else their username. */
  displayName: string
  /** Their Discord-wide display name, if they set one. */
  globalName: string | null
  nick: string | null
  roleIds: string[]
  bot: boolean
}

export interface DiscordRole {
  id: string
  name: string
  /** 0 for none, else the RGB as one integer. */
  color: number
  position: number
  /** Made by an integration (a bot's own role, a booster role): can't be handed out. */
  managed: boolean
  /** Dangerous permissions it carries; the portal won't hand out a role with any. */
  dangerous: string[]
}

/** A portal role and the Discord role it maps to (roles.discord_role_id). */
export interface DiscordRoleLink {
  roleId: number
  discordRoleId: string | null
}

// ---- What the API takes ------------------------------------------------------------------------

export const discordMessagesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  before: snowflake.optional(),
})

/** Plain text. Discord's own limit is 2,000 characters. Mentions never ping (allowed_mentions). */
export const discordMessageInput = z.object({
  content: z.string().trim().min(1, 'Required').max(2000, 'Discord takes up to 2,000 characters'),
})
export type DiscordMessageInput = z.input<typeof discordMessageInput>

/** A new role. It's made with no permissions; colour is #rrggbb or left out. */
export const discordRoleInput = z.object({
  name: z.string().trim().min(1, 'Required').max(100),
  color: z
    .string()
    .trim()
    .regex(/^#?[0-9a-f]{6}$/i, 'A colour like #4fd1a5')
    .optional(),
})
export type DiscordRoleInput = z.input<typeof discordRoleInput>

export const discordRoleLinkInput = z.object({
  /** The Discord role this portal role maps to, or null for none. */
  discordRoleId: snowflake.nullable(),
})
export type DiscordRoleLinkInput = z.input<typeof discordRoleLinkInput>

// ---- Sync to Discord ---------------------------------------------------------------------------

/**
 * One holder of one mapped role, and what the sync did for them.
 *   added          given the Discord role just now
 *   had            already had it
 *   no-username    their profile has no Discord username
 *   unlinked       the holder isn't linked to a portal account, so there's no profile to read
 *   not-in-server  nobody in the server goes by that name
 *   ambiguous      more than one member goes by that display name
 *   failed         Discord refused (the error says why)
 */
export const SYNC_OUTCOMES = ['added', 'had', 'no-username', 'unlinked', 'not-in-server', 'ambiguous', 'failed'] as const
export type SyncOutcome = (typeof SYNC_OUTCOMES)[number]

export interface DiscordSyncEntry {
  roleId: number
  roleTitle: string
  discordRoleId: string
  discordRoleName: string
  name: string
  email: string | null
  /** The Discord username on their profile, as written. */
  discord: string
  /** Who it matched in the server. */
  member: { id: string; username: string; displayName: string } | null
  outcome: SyncOutcome
  note: string
}

/** POST /api/admin/discord/sync. Only adds roles; it never takes one away. */
export interface DiscordSyncResult {
  entries: DiscordSyncEntry[]
  /** Mapped roles it couldn't use at all (deleted in Discord, managed, or with dangerous permissions). */
  skippedRoles: { roleId: number; roleTitle: string; discordRoleId: string; reason: string }[]
  counts: { matched: number; added: number; notFound: number; failed: number }
}

// ---- Matching a profile to a member ------------------------------------------------------------

/**
 * A Discord name as people type it, made comparable: "@Maya.Chen#0" and "maya.chen" are the same.
 * Old four-digit tags (#1234) go too: usernames no longer have them.
 */
export function normalizeDiscordName(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .replace(/^@+/, '')
    .replace(/#\d{1,4}$/, '')
    .trim()
    .toLowerCase()
}

/**
 * The member a profile's Discord name means. The username first (unique in Discord), then the
 * Discord-wide display name, then the server nickname. A display name or nickname two members
 * share matches nobody: guessing would give the role to the wrong person.
 */
export function matchMember<M extends Pick<DiscordMember, 'username' | 'globalName' | 'nick'>>(
  name: string,
  members: readonly M[],
): { member: M } | { member: null; ambiguous: boolean } {
  const wanted = normalizeDiscordName(name)
  if (!wanted) return { member: null, ambiguous: false }
  const byUsername = members.find((member) => normalizeDiscordName(member.username) === wanted)
  if (byUsername) return { member: byUsername }
  for (const key of ['globalName', 'nick'] as const) {
    const found = members.filter((member) => normalizeDiscordName(member[key]) === wanted)
    if (found.length === 1) return { member: found[0] }
    if (found.length > 1) return { member: null, ambiguous: true }
  }
  return { member: null, ambiguous: false }
}

// ---- Slash commands ----------------------------------------------------------------------------
// Registered in the Proto server by `npm run discord:commands` (scripts/discord-commands.ts) and
// answered by the Worker. Option type 3 is a string.

export const SLASH_COMMANDS = [
  {
    name: 'win',
    description: 'Send Proto a hackathon win: your Devpost project link',
    options: [{ type: 3, name: 'url', description: 'The project’s Devpost link (devpost.com/software/…)', required: true }],
  },
  {
    name: 'github',
    description: 'Put your GitHub username on your Proto profile',
    options: [{ type: 3, name: 'username', description: 'Your GitHub username, e.g. octocat', required: true }],
  },
] as const

/** A GitHub username: letters, digits and single hyphens, up to 39, not starting or ending with one. */
export const GITHUB_USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i

/** "https://github.com/Octocat/", "@octocat" or "octocat" → "octocat"-as-typed, or null if it isn't one. */
export function parseGithubUsername(value: string): string | null {
  const trimmed = value
    .trim()
    .replace(/^@/, '')
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
    .replace(/\/+$/, '')
  return GITHUB_USERNAME.test(trimmed) ? trimmed : null
}
