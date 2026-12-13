import { normalizeDiscordName } from '../../shared/discord.ts'

// Slash commands, the Worker's side: Discord POSTs each one to /api/discord/interactions, signed
// with the app's Ed25519 key (routes/discordInteractions.ts). This file is the part with no Hono
// in it: checking the signature, reading a command, building a reply, finding a profile.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

/** A request signed longer ago (or further ahead) than this is refused, so a captured one can't be replayed. */
const TOLERANCE_SECONDS = 5 * 60

/** Interaction and response types we use (https://discord.com/developers/docs/interactions/receiving-and-responding). */
export const INTERACTION = { PING: 1, COMMAND: 2 } as const
export const RESPONSE = { PONG: 1, MESSAGE: 4, DEFERRED_MESSAGE: 5 } as const
/** Only the person who ran the command sees the reply. */
export const EPHEMERAL = 64

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  return bytes
}

/**
 * Whether a request really came from Discord: an Ed25519 signature (X-Signature-Ed25519, hex) of
 * X-Signature-Timestamp followed by the raw body, checked with the app's public key (hex, from the
 * Developer Portal). Web Crypto only. `now` is for tests.
 */
export async function verifyInteraction(
  publicKey: string,
  body: string,
  headers: { signature: string | undefined; timestamp: string | undefined },
  now = Date.now(),
): Promise<boolean> {
  const { signature, timestamp } = headers
  if (!publicKey || !signature || !timestamp) return false
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || Math.abs(now / 1000 - seconds) > TOLERANCE_SECONDS) return false
  const keyBytes = hexToBytes(publicKey)
  const signatureBytes = hexToBytes(signature)
  if (!keyBytes || keyBytes.length !== 32 || !signatureBytes || signatureBytes.length !== 64) return false
  try {
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, ['verify'])
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, signatureBytes, new TextEncoder().encode(timestamp + body))
  } catch {
    return false
  }
}

// ---- Reading a command -------------------------------------------------------------------------

export interface InteractionUser {
  id: string
  username: string
  global_name?: string | null
}

export interface Interaction {
  type: number
  id?: string
  application_id?: string
  token?: string
  guild_id?: string
  /** In a server, the member (with their user); in a DM, just the user. */
  member?: { user?: InteractionUser }
  user?: InteractionUser
  data?: { name?: string; options?: { name: string; type: number; value?: unknown }[] }
}

export const invoker = (interaction: Interaction): InteractionUser | null => interaction.member?.user ?? interaction.user ?? null

/** A string option's value, trimmed, or ''. */
export function option(interaction: Interaction, name: string): string {
  const found = interaction.data?.options?.find((entry) => entry.name === name)
  return typeof found?.value === 'string' ? found.value.trim() : ''
}

/** A reply only the person who ran the command sees, pinging nobody. */
export function ephemeral(content: string) {
  return { type: RESPONSE.MESSAGE, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] as string[] } } }
}

// ---- Who ran it, in the portal -----------------------------------------------------------------

/**
 * The portal emails whose profile's Discord username is this one (case, an @ and an old #tag
 * ignored). More than one means two profiles claim the same name, which the caller should refuse
 * to guess between.
 */
export async function profilesForDiscord(db: D1Database, username: string): Promise<string[]> {
  const wanted = normalizeDiscordName(username)
  if (!wanted) return []
  const { results } = await db.prepare(`SELECT email, discord FROM profiles WHERE discord <> ''`).all<{ email: string; discord: string }>()
  return results.filter((row) => normalizeDiscordName(row.discord) === wanted).map((row) => row.email.toLowerCase())
}
