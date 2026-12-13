import { Hono, type Context } from 'hono'
import { parseGithubUsername } from '../../shared/api'
import { importDevpost } from '../lib/devpostImport'
import { discordSettings, editInteractionReply } from '../lib/discord'
import {
  EPHEMERAL,
  ephemeral,
  INTERACTION,
  invoker,
  option,
  profilesForDiscord,
  RESPONSE,
  verifyInteraction,
  type Interaction,
  type InteractionUser,
} from '../lib/discordInteractions'
import { devpostTarget } from '../lib/importers/devpostProject'
import type { AppEnv } from '../types'

// The Proto bot's slash commands. Discord POSTs every command here (the app's Interactions
// Endpoint URL, https://proto.boston/api/discord/interactions), signed with the app's key; anything
// unsigned or wrongly signed gets a 401. Public, outside /api/admin: the signature is the proof.
//
//   /win url:<devpost project>    the project becomes an unpublished win draft, the same as the
//                                 portal's Win import (lib/devpostImport.ts), credited to whoever sent it
//   /github username:<handle>     saved on the portal profile whose Discord username is theirs
//
// Replies are ephemeral (only the sender sees them) and never ping anyone. The commands are
// registered with `npm run discord:commands` (scripts/discord-commands.ts).

const app = new Hono<AppEnv>()

/** Commands are small; anything bigger isn't from Discord. */
const MAX_BODY = 64 * 1024

const signInHere = (c: Context<AppEnv>) => `${new URL(c.req.url).host}/admin`

/** "@maya.chen on Discord (maya@bu.edu)": who sent a win in, for the draft in the portal. */
async function credit(db: D1Database, user: InteractionUser): Promise<string> {
  const emails = await profilesForDiscord(db, user.username)
  return `@${user.username} on Discord${emails.length === 1 ? ` (${emails[0]})` : ''}`
}

async function github(c: Context<AppEnv>, user: InteractionUser, value: string) {
  const username = parseGithubUsername(value)
  if (!username) return ephemeral(`“${value}” doesn’t look like a GitHub username. Send just the name, like /github username:octocat.`)
  const emails = await profilesForDiscord(c.env.DB, user.username)
  if (emails.length === 0) {
    return ephemeral(
      `I couldn’t find a Proto profile with your Discord username (${user.username}). Sign in at ${signInHere(c)}, put ${user.username} as your Discord username on Your profile, then send /github again.`,
    )
  }
  if (emails.length > 1) {
    return ephemeral(`More than one Proto profile lists ${user.username} as its Discord username, so I didn’t guess. Ask someone on the board to sort it out.`)
  }
  await c.env.DB.prepare(`UPDATE profiles SET github = ?, updated_by = ?, updated_at = datetime('now') WHERE email = ?`)
    .bind(username, `@${user.username} on Discord`, emails[0])
    .run()
  return ephemeral(`Saved. Your Proto profile now says github.com/${username}.`)
}

/** What /win tells the sender once Devpost has been read. */
async function importWin(db: D1Database, url: string, user: InteractionUser): Promise<string> {
  try {
    const result = await importDevpost(db, [url], await credit(db, user))
    const created = result.created[0]
    if (created) return `Thanks! “${created.project}” is in as a win draft. Scouting checks it before it goes up on the wins page.`
    if (result.skipped.length) return 'That project is already one of Proto’s wins, so there’s nothing to add. Thanks for sending it.'
    return `I couldn’t read that project from Devpost: ${result.failed[0]?.error ?? 'no project there'}. Check the link and try again.`
  } catch (error) {
    console.error('discord /win', error instanceof Error ? error.message : error)
    return 'Something went wrong saving that. Try again in a minute, or send the link to someone on the board.'
  }
}

app.post('/api/discord/interactions', async (c) => {
  const settings = discordSettings(c.env)
  if (!settings.publicKey) return c.json({ error: 'Discord commands aren’t set up here (DISCORD_PUBLIC_KEY isn’t set).' }, 503)
  if (Number(c.req.header('Content-Length') ?? 0) > MAX_BODY) return c.json({ error: 'Too big.' }, 413)
  const raw = await c.req.text()
  if (raw.length > MAX_BODY) return c.json({ error: 'Too big.' }, 413)
  const signed = await verifyInteraction(settings.publicKey, raw, {
    signature: c.req.header('X-Signature-Ed25519'),
    timestamp: c.req.header('X-Signature-Timestamp'),
  })
  if (!signed) return c.json({ error: 'Invalid request signature.' }, 401)

  let interaction: Interaction
  try {
    interaction = JSON.parse(raw) as Interaction
  } catch {
    return c.json({ error: 'Not JSON.' }, 400)
  }
  if (interaction.type === INTERACTION.PING) return c.json({ type: RESPONSE.PONG })
  if (interaction.type !== INTERACTION.COMMAND) return c.json(ephemeral('I don’t know what to do with that.'))
  // The bot only works for the Proto server, even if someone adds it somewhere else.
  if (!settings.guildId || interaction.guild_id !== settings.guildId) return c.json(ephemeral('These commands only work in the Proto server.'))
  const user = invoker(interaction)
  if (!user) return c.json(ephemeral('I couldn’t tell who sent that.'))

  switch (interaction.data?.name) {
    case 'github':
      return c.json(await github(c, user, option(interaction, 'username')))
    case 'win': {
      const url = option(interaction, 'url')
      const target = devpostTarget(url)
      if (target?.kind !== 'project') {
        return c.json(ephemeral('Send the project’s Devpost link, like https://devpost.com/software/your-project (not a profile or hackathon page).'))
      }
      // Reading Devpost takes longer than the three seconds Discord waits, so answer "thinking"
      // now and edit the reply once the draft is saved.
      const appId = interaction.application_id
      const token = interaction.token
      if (!appId || !token) return c.json(ephemeral('Discord didn’t send what I need to reply. Try again.'))
      c.executionCtx.waitUntil(importWin(c.env.DB, target.url, user).then((message) => editInteractionReply(appId, token, message)))
      return c.json({ type: RESPONSE.DEFERRED_MESSAGE, data: { flags: EPHEMERAL } })
    }
    default:
      return c.json(ephemeral('I don’t know that command. Try /win or /github.'))
  }
})

export default app
