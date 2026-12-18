// Registers the Proto bot's slash commands (/win and /github, from shared/discord.ts) in the Proto
// server. Run it once after setting the bot up, and again whenever SLASH_COMMANDS changes:
//
//   DISCORD_APP_ID=… DISCORD_GUILD_ID=… DISCORD_BOT_TOKEN=… npm run discord:commands
//
// or, with the three in .dev.vars: node --env-file=.dev.vars scripts/discord-commands.ts
//
// Guild commands show up in the server straight away (global ones can take an hour). The PUT
// replaces the server's whole set, so a command taken out of SLASH_COMMANDS goes too. Needs Node
// 22.18 or later, which runs TypeScript as is.

import { SLASH_COMMANDS } from '../shared/discord.ts'

const appId = process.env.DISCORD_APP_ID?.trim()
const guildId = process.env.DISCORD_GUILD_ID?.trim()
const token = process.env.DISCORD_BOT_TOKEN?.trim()

const missing = Object.entries({ DISCORD_APP_ID: appId, DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: token })
  .filter(([, value]) => !value)
  .map(([name]) => name)
if (missing.length) {
  console.error(`Set ${missing.join(', ')} first, e.g.\n  DISCORD_APP_ID=… DISCORD_GUILD_ID=… DISCORD_BOT_TOKEN=… npm run discord:commands`)
  process.exit(1)
}

const response = await fetch(`https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`, {
  method: 'PUT',
  headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (https://proto.boston, 1.0)' },
  body: JSON.stringify(SLASH_COMMANDS),
})
const body: unknown = await response.json().catch(() => null)
if (!response.ok) {
  // Discord's error, never the token.
  console.error(`Discord answered ${response.status}:`, JSON.stringify(body, null, 2))
  if (response.status === 401) console.error('The bot token was turned down. Check DISCORD_BOT_TOKEN.')
  if (response.status === 403) console.error('The bot isn’t in that server, or was invited without the applications.commands scope. Use the invite link under Access → Discord.')
  process.exit(1)
}
const names = Array.isArray(body) ? body.map((command: { name?: string }) => `/${command.name}`).join(', ') : ''
console.log(`Registered ${names} in server ${guildId}.`)
