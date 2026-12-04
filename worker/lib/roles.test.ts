// npm test: roles as the one source of truth (migrations/0026, lib/roles.ts). Runs the real
// migrations on Node's SQLite (testDb.ts), so the backfill and the queries are checked against the
// actual schema: who holds what, the access it gives, the public board never carrying an email,
// and Proto never being left without a president.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectiveAccess } from '../../shared/access.ts'
import { gateFor } from './access.ts'
import { assertPresidentStays, boardData, heldRolesByEmail, presidentCount, profileOf, saveProfile, teamList } from './roles.ts'
import { migrationFiles, testDb } from './testDb.ts'

const ROLES_MIGRATION = migrationFiles().find((name) => name.startsWith('0026_'))!

/** The board as it is live before the migration: two co-presidents and a fund seat named differently. */
function liveBoardBefore() {
  const db = testDb(26)
  db.exec(`
    INSERT INTO board_members (name, role, photo, links, position, placeholder, published) VALUES
      ('Jose Cruz', 'Co-President', '/api/uploads/jose.jpg', '[{"label":"LinkedIn","href":"https://linkedin.com/in/jose"}]', 0, 0, 1),
      ('Andres Lopez', 'Co-President', '/api/uploads/andres.jpg', '[]', 1, 0, 1),
      ('Michael Oberteicher', 'Head of Strategy and Fund', NULL, '[]', 2, 0, 1);
    INSERT INTO admin_sessions (token_hash, email, google_sub, name, avatar_url, expires_at)
      VALUES ('h1', 'andres@bu.edu', 'g1', 'Andres Lopez', NULL, '2099-01-01 00:00:00');
    INSERT INTO admins (email, added_by, level, areas, seat) VALUES ('scout@bu.edu', 'andres@bu.edu', 'team', '', 'Head of Community');
  `)
  db.migrate(ROLES_MIGRATION)
  return db
}

const rows = <T>(db: ReturnType<typeof testDb>, sql: string) => db.raw.prepare(sql).all() as T[]

test('the migration brings the board page over as roles and holders', () => {
  const db = liveBoardBefore()
  const roles = rows<{
    title: string
    tier: string
    areas: string
    filled: number
    team: string
  }>(db, 'SELECT title, tier, areas, filled, team FROM roles ORDER BY id')
  const byTitle = new Map(roles.map((role) => [role.title, role]))

  // "Board" typed as a team becomes the tier, and the hard-coded areas move onto the rows.
  assert.equal(byTitle.get('Head of Partnerships')?.tier, 'board')
  assert.equal(byTitle.get('Head of Partnerships')?.team, '')
  assert.equal(byTitle.get('Head of Scouting')?.areas, 'scouting')
  // A card naming no role makes one: Co-President as a president role, the fund card as its own board role.
  assert.equal(byTitle.get('Co-President')?.tier, 'president')
  assert.equal(byTitle.get('Head of Strategy and Fund')?.tier, 'board')
  assert.equal(byTitle.get('Head of Strategy and Fund')?.areas, '', 'no guessing which areas a new title covers')
  assert.equal(byTitle.get('Head of the Fund')?.tier, 'board', 'the old fund seat stays until someone merges them')

  const holders = rows<{ title: string; email: string | null; name: string }>(
    db,
    'SELECT r.title, h.email, h.name FROM role_holders h JOIN roles r ON r.id = h.role_id ORDER BY h.id',
  )
  // Andres's card matches exactly one sign-in by name, so it's linked; Jose's and Michael's aren't.
  assert.deepEqual(
    holders.map((holder) => [holder.title, holder.email, holder.name]),
    [
      ['Co-President', null, 'Jose Cruz'],
      ['Co-President', 'andres@bu.edu', 'Andres Lopez'],
      ['Head of Strategy and Fund', null, 'Michael Oberteicher'],
      ['Head of Community', 'scout@bu.edu', ''],
    ],
  )
  // A held role stops taking applications; the linked card's photo seeds that person's profile.
  assert.equal(byTitle.get('Head of Community')?.filled, 1)
  assert.equal(byTitle.get('Head of Partnerships')?.filled, 0)
  const profile = db.raw.prepare("SELECT display_name, photo FROM profiles WHERE email = 'andres@bu.edu'").get() as {
    display_name: string
    photo: string
  }
  assert.deepEqual({ ...profile }, { display_name: 'Andres Lopez', photo: '/api/uploads/andres.jpg' })
})

test('the board page shows people and never an email', async () => {
  const db = liveBoardBefore()
  const data = await boardData(db.d1, 'published = 1 AND placeholder = 0', (row) => ({ id: row.id, title: row.title, tier: row.tier }) as never)
  // Presidents first, then the board; the team (none here) never shows.
  assert.deepEqual(
    data.seats.map((seat) => [seat.role.title, seat.people.map((person) => person.name)]),
    [
      ['Co-President', ['Jose Cruz', 'Andres Lopez']],
      // Inside a tier, the portal's order: a role made from a board card takes that card's place.
      ['Head of Partnerships', []],
      ['Head of the Fund', []],
      ['Head of Community', ['Scout']], // no profile or sign-in yet: a name made from the address, never the address
      ['Head of Strategy and Fund', ['Michael Oberteicher']],
      ['Head of Scouting', []],
    ],
  )
  const json = JSON.stringify(data)
  assert.doesNotMatch(json, /@bu\.edu/)
  assert.doesNotMatch(json, /"email"/)
})

test('a profile wins over the board card once someone fills it in, and its private half stays off the board', async () => {
  const db = liveBoardBefore()
  await saveProfile(
    db.d1,
    'andres@bu.edu',
    {
      displayName: 'Andrés López',
      headline: 'CS ’28',
      phone: '555-0100',
      buEmail: 'alopez@bu.edu',
    },
    'andres@bu.edu',
  )
  const profile = await profileOf(db.d1, 'ANDRES@bu.edu')
  assert.equal(profile.displayName, 'Andrés López')
  assert.equal(profile.photo, '/api/uploads/andres.jpg', 'fields not sent are kept')
  assert.equal(profile.googleName, 'Andres Lopez')

  const data = await boardData(db.d1, 'published = 1', (row) => ({ id: row.id, title: row.title }) as never)
  const andres = data.seats[0].people.find((person) => person.name === 'Andrés López')
  assert.ok(andres)
  assert.equal(andres.headline, 'CS ’28')
  assert.doesNotMatch(JSON.stringify(data), /555-0100|alopez@bu\.edu/)
})

test('the team sheet has everyone with how to reach them, and the unlinked holders to link', async () => {
  const db = liveBoardBefore()
  await saveProfile(db.d1, 'scout@bu.edu', { buEmail: 'scout@bu.edu', discord: 'scouty' }, 'scout@bu.edu')
  const team = await teamList(db.d1, {
    people: [
      { email: 'andres@bu.edu', level: 'owner' },
      { email: 'scout@bu.edu', level: 'board' },
    ],
  })
  const scout = team.find((member) => member.email === 'scout@bu.edu')
  assert.equal(scout?.discord, 'scouty')
  assert.deepEqual(
    scout?.roles.map((role) => role.title),
    ['Head of Community'],
  )
  // Presidents first; the unlinked holders last, each pointing at their holder row.
  assert.equal(team[0].email, 'andres@bu.edu')
  const unlinked = team.filter((member) => member.email === null)
  assert.deepEqual(unlinked.map((member) => member.name).sort(), ['Jose Cruz', 'Michael Oberteicher'])
  assert.ok(unlinked.every((member) => typeof member.holderId === 'number' && member.level === null))
})

test('holding a role gives its access, on top of what the Access page sets', async () => {
  const db = liveBoardBefore()
  const held = await heldRolesByEmail(db.d1)
  const scout = held.get('scout@bu.edu')!
  assert.deepEqual(effectiveAccess({ level: 'team', areas: [] }, scout.held), {
    level: 'board',
    areas: ['community'],
  })
  const andres = held.get('andres@bu.edu')!
  assert.equal(effectiveAccess({ level: 'team', areas: [] }, andres.held).level, 'admin', 'a president changes everything')
})

test('effective access: the highest level wins and board areas add up', () => {
  assert.deepEqual(effectiveAccess({ level: 'team', areas: [] }, []), {
    level: 'team',
    areas: [],
  })
  assert.deepEqual(effectiveAccess({ level: 'board', areas: ['fund'] }, [{ tier: 'board', areas: ['scouting', 'fund'] }]), {
    level: 'board',
    areas: ['fund', 'scouting'],
  })
  // A team role's areas never count, and a team role can't lower anyone.
  assert.deepEqual(effectiveAccess({ level: 'team', areas: [] }, [{ tier: 'team', areas: ['fund'] }]), { level: 'team', areas: [] })
  assert.deepEqual(effectiveAccess({ level: 'admin', areas: [] }, [{ tier: 'team', areas: [] }]), { level: 'admin', areas: [] })
  // Areas only mean something on the board: a president needs none.
  assert.deepEqual(effectiveAccess({ level: 'board', areas: ['fund'] }, [{ tier: 'president', areas: [] }]), { level: 'admin', areas: [] })
})

test('Proto keeps a president once it has one', async () => {
  const db = liveBoardBefore()
  const andresHolder = db.raw.prepare("SELECT id, role_id FROM role_holders WHERE email = 'andres@bu.edu'").get() as { id: number; role_id: number }
  assert.equal(await presidentCount(db.d1), 1)
  await assert.rejects(assertPresidentStays(db.d1, { holderId: andresHolder.id }), /no president/)
  await assert.rejects(assertPresidentStays(db.d1, { roleId: andresHolder.role_id }), /no president/)

  // Link Jose, and either of them can step down.
  db.exec("UPDATE role_holders SET email = 'jose@bu.edu' WHERE name = 'Jose Cruz'")
  await assertPresidentStays(db.d1, { holderId: andresHolder.id })

  // Before anyone is linked there's nothing to keep, and nothing is blocked.
  const fresh = testDb()
  await assertPresidentStays(fresh.d1, { roleId: 1 })
})

test('who holds a role and other people’s profiles are presidents’ calls; your own profile is yours', () => {
  assert.equal(gateFor('POST', '/api/admin/roles/3/holders'), 'admin')
  assert.equal(gateFor('PATCH', '/api/admin/roles/3/holders/9'), 'admin')
  assert.equal(gateFor('DELETE', '/api/admin/roles/3/holders/9'), 'admin')
  assert.equal(gateFor('PATCH', '/api/admin/profile'), 'shared')
  assert.equal(gateFor('PATCH', '/api/admin/profiles/someone@bu.edu'), 'admin')
  assert.equal(gateFor('GET', '/api/admin/team'), null)
  assert.equal(gateFor('PUT', '/api/admin/content/roles/3'), 'admin')
})

test('someone known only by email gets a readable name, not their address', async () => {
  const { nameFromEmail } = await import('./roles.ts')
  assert.equal(nameFromEmail('maya.chen23@bu.edu'), 'Maya Chen')
  assert.equal(nameFromEmail('jcruz@bu.edu'), 'Jcruz')
  assert.equal(nameFromEmail('a_b-c+d@x.com'), 'A B C D')
  assert.equal(nameFromEmail('123@x.com'), 'Someone')
})
