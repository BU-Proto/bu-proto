import { matchMember, type DiscordSyncEntry, type DiscordSyncResult } from '../../shared/discord.ts'
import { refuseToGive, type DiscordClient } from './discord.ts'
import { nameFromEmail } from './roles.ts'

// Sync to Discord: everyone holding a portal role that maps to a Discord role (roles.discord_role_id)
// gets that Discord role. Holders are found in the server by the Discord username on their profile
// (shared/discord.ts matchMember). This first version only adds: it never takes a role away, so a
// role someone was given by hand in Discord stays.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

interface LinkRow {
  id: number
  title: string
  discord_role_id: string
}

interface HolderRow {
  role_id: number
  email: string | null
  name: string
  display_name: string | null
  discord: string | null
}

export async function syncRolesToDiscord(db: D1Database, client: Pick<DiscordClient, 'members' | 'roles' | 'addRole'>, by: string): Promise<DiscordSyncResult> {
  const [links, holders] = await db.batch([
    db.prepare(`SELECT id, title, discord_role_id FROM roles WHERE discord_role_id IS NOT NULL AND discord_role_id <> '' ORDER BY id`),
    db.prepare(
      `SELECT h.role_id, h.email, h.name, p.display_name, p.discord FROM role_holders h
       JOIN roles r ON r.id = h.role_id LEFT JOIN profiles p ON p.email = h.email
       WHERE r.discord_role_id IS NOT NULL AND r.discord_role_id <> '' ORDER BY h.role_id, h.position, h.id`,
    ),
  ])
  const result: DiscordSyncResult = { entries: [], skippedRoles: [], counts: { matched: 0, added: 0, notFound: 0, failed: 0 } }
  const linkRows = links.results as LinkRow[]
  if (!linkRows.length) return result

  const [members, roles] = await Promise.all([client.members(), client.roles()])
  const people = members.filter((member) => !member.bot)
  const reason = `Sync to Discord from the Proto portal, by ${by}`

  for (const link of linkRows) {
    const role = roles.find((entry) => entry.id === link.discord_role_id)
    const refusal = refuseToGive(role)
    if (refusal || !role) {
      result.skippedRoles.push({ roleId: link.id, roleTitle: link.title, discordRoleId: link.discord_role_id, reason: refusal ?? 'No such role.' })
      continue
    }
    for (const holder of (holders.results as HolderRow[]).filter((row) => row.role_id === link.id)) {
      const entry: DiscordSyncEntry = {
        roleId: link.id,
        roleTitle: link.title,
        discordRoleId: role.id,
        discordRoleName: role.name,
        name: holder.display_name || holder.name || (holder.email ? nameFromEmail(holder.email) : 'Someone'),
        email: holder.email,
        discord: holder.discord ?? '',
        member: null,
        outcome: 'failed',
        note: '',
      }
      result.entries.push(entry)
      if (!holder.email) {
        entry.outcome = 'unlinked'
        entry.note = 'Not linked to a portal account, so there’s no profile to read. Link them on the role’s page.'
        continue
      }
      if (!entry.discord.trim()) {
        entry.outcome = 'no-username'
        entry.note = 'No Discord username on their profile.'
        continue
      }
      const match = matchMember(entry.discord, people)
      if (!match.member) {
        entry.outcome = match.ambiguous ? 'ambiguous' : 'not-in-server'
        entry.note = match.ambiguous
          ? `More than one member goes by “${entry.discord}”. Ask them to put their exact Discord username on their profile.`
          : `Nobody in the server goes by “${entry.discord}”.`
        continue
      }
      const member = match.member
      entry.member = { id: member.id, username: member.username, displayName: member.displayName }
      if (member.roleIds.includes(role.id)) {
        entry.outcome = 'had'
        entry.note = `Already has ${role.name}.`
        continue
      }
      try {
        await client.addRole(member.id, role.id, reason, roles)
        entry.outcome = 'added'
        entry.note = `Given ${role.name}.`
        // Holding two portal roles that map to one Discord role shouldn't add it twice.
        member.roleIds = [...member.roleIds, role.id]
      } catch (error) {
        entry.outcome = 'failed'
        entry.note = error instanceof Error ? error.message : 'Discord refused.'
      }
    }
  }

  for (const entry of result.entries) {
    if (entry.member) result.counts.matched++
    if (entry.outcome === 'added') result.counts.added++
    if (['no-username', 'unlinked', 'not-in-server', 'ambiguous'].includes(entry.outcome)) result.counts.notFound++
    if (entry.outcome === 'failed') result.counts.failed++
  }
  return result
}
