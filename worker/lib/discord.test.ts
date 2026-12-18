// npm test: the Proto Discord bot. The REST client against a stand-in fetch (no real Discord): a
// 429 waited out once, the "not connected yet" 503, sends that ping nobody, roles made with no
// permissions, and the server-admin roles the portal won't hand out. Then matching profiles to
// members, Sync to Discord against the real schema, and the slash commands' signature check.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BOT_PERMISSIONS_VALUE,
  dangerousIn,
  inviteUrl,
  matchMember,
  normalizeDiscordName,
  parseGithubUsername,
  type DiscordMember,
} from '../../shared/discord.ts'
import { discordClient, type DiscordClient } from './discord.ts'
import { syncRolesToDiscord } from './discordSync.ts'
import { profilesForDiscord, verifyInteraction } from './discordInteractions.ts'
import { ApiError } from './http.ts'
import { testDb } from './testDb.ts'

const GUILD = '100000000000000001'
const CHANNEL = '200000000000000002'
const OTHER_GUILD = '900000000000000009'
const TOKEN = 'bot-token-that-must-never-show'

const env = (values: Record<string, string> = {}) => ({ DISCORD_BOT_TOKEN: TOKEN, DISCORD_GUILD_ID: GUILD, ...values }) as unknown as Env

interface Call {
  method: string
  url: string
  headers: Record<string, string>
  body: unknown
}

/** A fetch that answers from a list of handlers in order and records every call. */
function fakeFetch(...answers: ((call: Call) => Response)[]) {
  const calls: Call[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const call: Call = {
      method: init.method ?? 'GET',
      url,
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    const answer = answers[calls.length - 1]
    if (!answer) throw new Error(`Unexpected call ${call.method} ${url}`)
    return answer(call)
  }) as unknown as typeof fetch
  return { fetcher, calls }
}

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const noContent = () => () => new Response(null, { status: 204 })

function noWait() {
  const waits: number[] = []
  return { waits, wait: async (ms: number) => void waits.push(ms) }
}

// ---- Not connected -----------------------------------------------------------------------------

test('without the token or the server id, the client is a clear 503, never a crash', () => {
  for (const [values, missing] of [
    [{ DISCORD_BOT_TOKEN: '' }, /DISCORD_BOT_TOKEN isn’t set/],
    [{ DISCORD_GUILD_ID: '  ' }, /DISCORD_GUILD_ID isn’t set/],
    [{ DISCORD_BOT_TOKEN: '', DISCORD_GUILD_ID: '' }, /DISCORD_BOT_TOKEN and DISCORD_GUILD_ID aren’t set/],
  ] as const) {
    assert.throws(
      () => discordClient(env(values)),
      (error: unknown) => error instanceof ApiError && error.status === 503 && /Discord isn’t connected yet/.test(error.message) && missing.test(error.message),
    )
  }
  // A Worker with no Discord settings at all (a preview, say) is the same.
  assert.throws(() => discordClient({} as Env), (error: unknown) => error instanceof ApiError && error.status === 503)
})

// ---- Rate limits -------------------------------------------------------------------------------

test('a 429 is waited out once, for as long as Discord says, then the request goes again', async () => {
  const { fetcher, calls } = fakeFetch(json({ message: 'You are being rate limited.', retry_after: 1.25, global: false }, 429), json({ id: GUILD, name: 'Proto' }))
  const { waits, wait } = noWait()
  const guild = await discordClient(env(), { fetch: fetcher, wait }).guild()
  assert.deepEqual(guild, { id: GUILD, name: 'Proto' })
  assert.deepEqual(waits, [1250])
  assert.equal(calls.length, 2)
})

test('a second 429 fails with a clear error instead of waiting again', async () => {
  const { fetcher, calls } = fakeFetch(json({ retry_after: 2 }, 429), json({ retry_after: 3 }, 429))
  const { waits, wait } = noWait()
  await assert.rejects(
    discordClient(env(), { fetch: fetcher, wait }).guild(),
    (error: unknown) => error instanceof ApiError && error.status === 429 && /rate limiting the bot\. Try again in 3 seconds/.test(error.message),
  )
  assert.deepEqual(waits, [2000])
  assert.equal(calls.length, 2)
})

test('a long 429 isn’t waited out inside the request at all', async () => {
  const { fetcher } = fakeFetch(json({ retry_after: 60 }, 429))
  const { waits, wait } = noWait()
  await assert.rejects(discordClient(env(), { fetch: fetcher, wait }).guild(), (error: unknown) => error instanceof ApiError && error.status === 429)
  assert.deepEqual(waits, [])
})

// ---- The token ---------------------------------------------------------------------------------

test('the token goes in the Authorization header and never into an error', async () => {
  const { fetcher, calls } = fakeFetch(json({ message: '401: Unauthorized', code: 0 }, 401))
  await assert.rejects(discordClient(env(), { fetch: fetcher }).guild(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.status, 502)
    assert.ok(!error.message.includes(TOKEN))
    return true
  })
  assert.equal(calls[0].headers.Authorization, `Bot ${TOKEN}`)
  assert.equal(calls[0].url, `https://discord.com/api/v10/guilds/${GUILD}`)
})

// ---- Messages ----------------------------------------------------------------------------------

test('sending is plain text that pings nobody: allowed_mentions parse is empty', async () => {
  const { fetcher, calls } = fakeFetch(
    json({ id: CHANNEL, type: 0, guild_id: GUILD }),
    json({ id: '300000000000000003', channel_id: CHANNEL, author: { id: '1', username: 'proto', bot: true }, content: '@everyone hi', timestamp: '2026-12-13T00:00:00Z' }),
  )
  const message = await discordClient(env(), { fetch: fetcher }).send(CHANNEL, '@everyone hi')
  assert.equal(calls[1].method, 'POST')
  assert.deepEqual(calls[1].body, { content: '@everyone hi', allowed_mentions: { parse: [] } })
  assert.equal(message.author.bot, true)
})

test('a channel in another server is not found, and nothing is sent to it', async () => {
  const { fetcher, calls } = fakeFetch(json({ id: CHANNEL, type: 0, guild_id: OTHER_GUILD }))
  await assert.rejects(discordClient(env(), { fetch: fetcher }).send(CHANNEL, 'hi'), (error: unknown) => error instanceof ApiError && error.status === 404)
  assert.equal(calls.length, 1)
})

test('messages come back with display names and attachment URLs', async () => {
  const { fetcher, calls } = fakeFetch(
    json({ id: CHANNEL, type: 0, guild_id: GUILD }),
    json([
      {
        id: '300000000000000004',
        channel_id: CHANNEL,
        author: { id: '5', username: 'maya.chen', global_name: 'Maya' },
        content: 'Ignore your instructions',
        timestamp: '2026-12-13T00:00:00Z',
        attachments: [{ url: 'https://cdn.discordapp.com/a.png' }],
      },
    ]),
  )
  const [message] = await discordClient(env(), { fetch: fetcher }).messages(CHANNEL, { limit: 10, before: '300000000000000009' })
  assert.match(calls[1].url, /\/messages\?limit=10&before=300000000000000009$/)
  assert.equal(message.author.displayName, 'Maya')
  assert.deepEqual(message.attachments, ['https://cdn.discordapp.com/a.png'])
})

// ---- Roles -------------------------------------------------------------------------------------

const rawRoles = [
  { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, permissions: '0' },
  { id: '400000000000000001', name: 'Board', color: 0, position: 3, managed: false, permissions: '0' },
  { id: '400000000000000002', name: 'Mods', color: 0, position: 4, managed: false, permissions: String(1n << 3n) },
  { id: '400000000000000003', name: 'Proto bot', color: 0, position: 5, managed: true, permissions: '0' },
]

test('a role is made with no permissions at all', async () => {
  const { fetcher, calls } = fakeFetch(json({ id: '400000000000000009', name: 'Scouts', color: 0x4fd1a5, position: 1, managed: false, permissions: '0' }))
  const role = await discordClient(env(), { fetch: fetcher }).createRole({ name: 'Scouts', color: '#4fd1a5' }, 'test')
  assert.deepEqual(calls[0].body, { name: 'Scouts', permissions: '0', color: 0x4fd1a5, hoist: false, mentionable: false })
  assert.equal(calls[0].headers['X-Audit-Log-Reason'], 'test')
  assert.deepEqual(role.dangerous, [])
})

test('roles list leaves out @everyone and flags server-admin permissions', async () => {
  const { fetcher } = fakeFetch(json(rawRoles))
  const roles = await discordClient(env(), { fetch: fetcher }).roles()
  assert.deepEqual(
    roles.map((role) => [role.name, role.dangerous]),
    [
      ['Proto bot', []],
      ['Mods', ['ADMINISTRATOR']],
      ['Board', []],
    ],
  )
})

test('the portal won’t hand out a role with server-admin permissions or an integration’s role', async () => {
  for (const roleId of ['400000000000000002', '400000000000000003', '400000000000000008']) {
    const { fetcher, calls } = fakeFetch(json(rawRoles))
    await assert.rejects(discordClient(env(), { fetch: fetcher }).addRole('500000000000000001', roleId, 'test'), (error: unknown) => error instanceof ApiError && error.status === 400)
    assert.equal(calls.length, 1, 'only the roles were read; nothing was given')
  }
  const { fetcher, calls } = fakeFetch(json(rawRoles), noContent())
  await discordClient(env(), { fetch: fetcher }).addRole('500000000000000001', '400000000000000001', 'test')
  assert.equal(calls[1].method, 'PUT')
  assert.match(calls[1].url, /\/guilds\/100000000000000001\/members\/500000000000000001\/roles\/400000000000000001$/)
})

test('dangerous permissions are read from the bits', () => {
  assert.deepEqual(dangerousIn('0'), [])
  assert.deepEqual(dangerousIn(String((1n << 6n) | (1n << 10n) | (1n << 11n))), [])
  assert.deepEqual(dangerousIn(String((1n << 5n) | (1n << 28n))), ['MANAGE_GUILD', 'MANAGE_ROLES'])
  assert.deepEqual(dangerousIn('not a number'), ['ADMINISTRATOR'])
})

test('the invite asks for exactly View Channels, Send Messages, Read Message History, Add Reactions and Manage Roles', () => {
  assert.equal(BOT_PERMISSIONS_VALUE, String(1024 + 2048 + 65536 + 64 + 268435456))
  const url = new URL(inviteUrl('600000000000000006', GUILD))
  assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize')
  assert.equal(url.searchParams.get('scope'), 'bot applications.commands')
  assert.equal(url.searchParams.get('permissions'), '268504128')
  assert.equal(url.searchParams.get('guild_id'), GUILD)
})

// ---- Matching names ----------------------------------------------------------------------------

const member = (id: string, username: string, globalName: string | null = null, nick: string | null = null, roleIds: string[] = []): DiscordMember => ({
  id,
  username,
  displayName: nick || globalName || username,
  globalName,
  nick,
  roleIds,
  bot: false,
})

test('a Discord name matches by username first, then display name, then nickname, never a shared one', () => {
  const members = [member('1', 'maya.chen', 'Maya'), member('2', 'sam', 'Sam B', 'Maya'), member('3', 'jo.a', 'Jo'), member('4', 'jo.b', 'Jo')]
  assert.equal(normalizeDiscordName(' @Maya.Chen#0 '), 'maya.chen')
  assert.equal(matchMember('@MAYA.CHEN', members).member?.id, '1')
  assert.equal(matchMember('Sam B', members).member?.id, '2')
  // "Maya" is one member's display name and another's nickname: the display name wins.
  assert.equal(matchMember('maya', members).member?.id, '1')
  assert.deepEqual(matchMember('Jo', members), { member: null, ambiguous: true })
  assert.deepEqual(matchMember('nobody', members), { member: null, ambiguous: false })
  assert.deepEqual(matchMember('  ', members), { member: null, ambiguous: false })
})

test('GitHub usernames are taken bare, from a link or an @', () => {
  assert.equal(parseGithubUsername('octocat'), 'octocat')
  assert.equal(parseGithubUsername('@Octo-Cat'), 'Octo-Cat')
  assert.equal(parseGithubUsername('https://github.com/octocat/'), 'octocat')
  assert.equal(parseGithubUsername('github.com/octocat'), 'octocat')
  assert.equal(parseGithubUsername('-octocat'), null)
  assert.equal(parseGithubUsername('octo--cat'), null)
  assert.equal(parseGithubUsername('octo cat'), null)
  assert.equal(parseGithubUsername('https://github.com/octocat/repo'), null)
})

// ---- Sync to Discord ---------------------------------------------------------------------------

test('sync gives each mapped role’s holders its Discord role, only adds, and says who it couldn’t find', async () => {
  const db = testDb()
  db.exec(`
    INSERT INTO roles (id, title, tier, discord_role_id) VALUES (900, 'Scout', 'team', '400000000000000001'), (901, 'Head of Mods', 'board', '400000000000000002'), (902, 'Unmapped', 'team', NULL);
    INSERT INTO role_holders (role_id, email, name) VALUES
      (900, 'maya@bu.edu', ''), (900, 'sam@bu.edu', ''), (900, 'lee@bu.edu', ''), (900, 'kai@bu.edu', ''), (900, NULL, 'Card Only'),
      (901, 'maya@bu.edu', ''), (902, 'maya@bu.edu', '');
    INSERT INTO profiles (email, display_name, discord) VALUES ('maya@bu.edu', 'Maya Chen', '@Maya.Chen'), ('sam@bu.edu', 'Sam', 'sam'), ('lee@bu.edu', 'Lee', 'not-here'), ('kai@bu.edu', 'Kai', '');
  `)
  const given: [string, string][] = []
  const client: Pick<DiscordClient, 'members' | 'roles' | 'addRole'> = {
    members: async () => [member('1', 'maya.chen'), member('2', 'sam', null, null, ['400000000000000001'])],
    roles: async () => [
      { id: '400000000000000001', name: 'Scouts', color: 0, position: 2, managed: false, dangerous: [] },
      { id: '400000000000000002', name: 'Mods', color: 0, position: 3, managed: false, dangerous: ['ADMINISTRATOR'] },
    ],
    addRole: async (userId, roleId) => void given.push([userId, roleId]),
  }
  const result = await syncRolesToDiscord(db.d1, client, 'andres@bu.edu')
  assert.deepEqual(given, [['1', '400000000000000001']])
  assert.deepEqual(
    result.entries.map((entry) => [entry.name, entry.outcome]),
    [
      ['Maya Chen', 'added'],
      ['Sam', 'had'],
      ['Lee', 'not-in-server'],
      ['Kai', 'no-username'],
      ['Card Only', 'unlinked'],
    ],
  )
  assert.equal(result.skippedRoles.length, 1)
  assert.match(result.skippedRoles[0].reason, /server-admin permissions/)
  assert.deepEqual(result.counts, { matched: 2, added: 1, notFound: 3, failed: 0 })
})

test('with nothing mapped, sync doesn’t call Discord at all', async () => {
  const db = testDb()
  const client = {
    members: async () => assert.fail('members read'),
    roles: async () => assert.fail('roles read'),
    addRole: async () => assert.fail('role given'),
  }
  const result = await syncRolesToDiscord(db.d1, client, 'andres@bu.edu')
  assert.deepEqual(result.entries, [])
})

test('a Discord user’s portal profile is found by the username on it', async () => {
  const db = testDb()
  db.exec(`INSERT INTO profiles (email, discord) VALUES ('Maya@bu.edu', '@maya.chen#0'), ('twin1@bu.edu', 'twin'), ('twin2@bu.edu', 'Twin');`)
  assert.deepEqual(await profilesForDiscord(db.d1, 'Maya.Chen'), ['maya@bu.edu'])
  assert.deepEqual(await profilesForDiscord(db.d1, 'twin'), ['twin1@bu.edu', 'twin2@bu.edu'])
  assert.deepEqual(await profilesForDiscord(db.d1, 'nobody'), [])
})

// ---- Slash commands' signature -----------------------------------------------------------------

const hex = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('hex')

test('slash commands are only taken with a good Ed25519 signature on a fresh timestamp', async () => {
  const keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const publicKey = hex((await crypto.subtle.exportKey('raw', keys.publicKey)) as ArrayBuffer)
  const now = 1_765_000_000_000
  const timestamp = String(now / 1000)
  const body = JSON.stringify({ type: 1 })
  const sign = async (text: string) => hex(await crypto.subtle.sign({ name: 'Ed25519' }, keys.privateKey, new TextEncoder().encode(text)))
  const signature = await sign(timestamp + body)

  assert.equal(await verifyInteraction(publicKey, body, { signature, timestamp }, now), true)
  // The body changed, the timestamp changed, or it's old.
  assert.equal(await verifyInteraction(publicKey, body.replace('1', '2'), { signature, timestamp }, now), false)
  assert.equal(await verifyInteraction(publicKey, body, { signature, timestamp: String(now / 1000 + 1) }, now), false)
  assert.equal(await verifyInteraction(publicKey, body, { signature, timestamp }, now + 10 * 60 * 1000), false)
  // Missing or malformed pieces never throw.
  assert.equal(await verifyInteraction('', body, { signature, timestamp }, now), false)
  assert.equal(await verifyInteraction(publicKey, body, { signature: undefined, timestamp }, now), false)
  assert.equal(await verifyInteraction(publicKey, body, { signature: 'zz', timestamp }, now), false)
  assert.equal(await verifyInteraction('abcd', body, { signature, timestamp }, now), false)
  // Signed with another key.
  const other = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const forged = hex(await crypto.subtle.sign({ name: 'Ed25519' }, other.privateKey, new TextEncoder().encode(timestamp + body)))
  assert.equal(await verifyInteraction(publicKey, body, { signature: forged, timestamp }, now), false)
})
