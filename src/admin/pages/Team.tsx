import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ADMIN_LEVEL_LABELS, ROLE_TIER_LABELS } from '../../../shared/access'
import type { TeamMember } from '../../../shared/api'
import admin from '../admin.module.css'
import { EmptyState } from '../components/bits'
import { DiscordSyncButton, DiscordSyncReport } from '../components/DiscordSync'
import { CopyIcon, DownloadIcon, SearchIcon } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { initials } from '../lib/activity'
import { useSession } from '../lib/session'
import { useDiscordSync } from '../lib/discordSync'
import { useToast } from '../lib/toast'
import { useApi } from './people/useApi'
import styles from './Team.module.css'

// The contact sheet: everyone in the portal and everyone in a role, with how to reach them, for
// adding the team to a drive, a calendar invite, a group chat. Roles come from Roles; the rest
// is each person's own profile (Your profile), which only the team can see.

interface Filter {
  value: string
  label: string
  test: (member: TeamMember) => boolean
}

const FILTERS: readonly Filter[] = [
  { value: 'all', label: 'Everyone', test: () => true },
  {
    value: 'board',
    label: 'Board',
    test: (member) => member.roles.some((role) => role.tier !== 'team'),
  },
  {
    value: 'team',
    label: 'Team roles',
    test: (member) => member.roles.some((role) => role.tier === 'team'),
  },
  {
    value: 'none',
    label: 'No role',
    test: (member) => member.email !== null && member.roles.length === 0,
  },
  {
    value: 'unlinked',
    label: 'Not linked',
    test: (member) => member.email === null,
  },
]

/** What a copy button copies, one address per person who has one. */
const COPIES = [
  {
    key: 'email',
    label: 'Copy sign-in emails',
    short: 'Sign-in emails',
    of: (member: TeamMember) => member.email ?? '',
  },
  {
    key: 'bu',
    label: 'Copy BU emails',
    short: 'BU emails',
    of: (member: TeamMember) => member.buEmail,
  },
] as const

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)

function toCsv(members: readonly TeamMember[]): string {
  const head = ['Name', 'Roles', 'Sign-in email', 'BU email', 'Personal email', 'Phone', 'Discord', 'GitHub']
  const rows = members.map((member) => [
    member.name,
    member.roles.map((role) => role.title).join('; '),
    member.email ?? '',
    member.buEmail,
    member.personalEmail,
    member.phone,
    member.discord,
    member.github,
  ])
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
}

export function Component() {
  const { me } = useSession()
  const toast = useToast()
  const { data, error, loading } = useApi<{ items: TeamMember[] }>('/admin/team')
  const sync = useDiscordSync()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const members = useMemo(() => data?.items ?? [], [data])
  const active = FILTERS.find((filter) => filter.value === params.get('show')) ?? FILTERS[0]
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = members.filter(active.test).filter((member) => {
    const text = [member.name, member.email, member.buEmail, member.personalEmail, member.discord, member.github, ...member.roles.map((role) => role.title)]
      .join(' ')
      .toLowerCase()
    return words.every((word) => text.includes(word))
  })
  const mine = members.find((member) => member.email?.toLowerCase() === me.email.toLowerCase())
  const missing = mine && !mine.buEmail && !mine.phone && !mine.discord

  // A link from a role ("Contact") lands on that person's row.
  useEffect(() => {
    if (!data || !location.hash) return
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'center' })
  }, [data])

  async function copy(which: (typeof COPIES)[number]) {
    const addresses = [...new Set(rows.map(which.of).filter(Boolean))]
    if (addresses.length === 0) {
      toast({
        text: 'Nothing to copy',
        detail: 'Nobody in this list has filled that in yet.',
        tone: 'info',
      })
      return
    }
    try {
      await navigator.clipboard.writeText(addresses.join(', '))
      toast({
        text: `Copied ${addresses.length} ${addresses.length === 1 ? 'address' : 'addresses'}`,
        detail: 'Paste them into a share box, an invite or a group.',
      })
    } catch {
      toast({
        text: 'Couldn’t copy',
        detail: addresses.join(', '),
        tone: 'error',
      })
    }
  }

  function download() {
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `proto-team-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={admin.page}>
      <PageHeader
        title="Team"
        count={data ? `${members.length} ${members.length === 1 ? 'person' : 'people'}` : undefined}
        lede="Everyone in the portal and everyone in a role, with how to reach them. Roles come from Roles; the rest is each person’s own profile. Only the team sees this page."
        actions={
          <>
            {COPIES.map((which) => (
              <button key={which.key} type="button" className={admin.button} onClick={() => copy(which)} disabled={!data}>
                <CopyIcon /> <span className={styles.full}>{which.label}</span>
                <span className={styles.short}>{which.short}</span>
              </button>
            ))}
            <button type="button" className={admin.ghost} onClick={download} disabled={!data}>
              <DownloadIcon /> CSV
            </button>
            <DiscordSyncButton sync={sync} className={admin.ghost} />
          </>
        }
      />

      <DiscordSyncReport sync={sync} />

      {missing && (
        <p className={styles.nudge}>
          Your BU email, phone and Discord aren’t on here yet.{' '}
          <Link className={admin.link} to="/admin/profile">
            Fill in your profile
          </Link>
        </p>
      )}

      <div className={admin.toolbar}>
        <nav className={admin.tabs} aria-label="Filter the team">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={admin.tab}
              aria-current={filter === active ? 'true' : undefined}
              onClick={() => setParams(filter.value === 'all' ? {} : { show: filter.value }, { replace: true })}
            >
              {filter.label}
              <span className={admin.count}>{members.filter(filter.test).length}</span>
            </button>
          ))}
        </nav>
        <label className={admin.search}>
          <span className={admin.srOnly}>Search the team</span>
          <SearchIcon />
          <input
            type="search"
            className={admin.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names, emails, roles"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      </div>

      <section className={admin.panelFlush} aria-label="The team">
        {error && !data ? (
          <p className={`${admin.error} ${styles.pad}`} role="alert">
            {error.message}
          </p>
        ) : !data && loading ? (
          <div className={styles.pad} aria-hidden="true">
            <span className={admin.skeleton} style={{ width: 260 }} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={query ? `Nobody matches “${query.trim()}”` : `Nobody under ${active.label}`} />
        ) : (
          <div className={styles.scroll}>
            <table className={`${admin.table} ${styles.table}`}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Sign-in email</th>
                  <th scope="col">BU email</th>
                  <th scope="col">Personal email</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Discord</th>
                  <th scope="col">GitHub</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((member) => (
                  <tr key={member.email ?? `holder-${member.holderId}`} id={member.email ?? undefined}>
                    <td>
                      <span className={admin.person}>
                        {member.photo ? (
                          <img className={styles.photo} src={member.photo} alt="" width={28} height={28} referrerPolicy="no-referrer" />
                        ) : (
                          <span className={admin.avatar} aria-hidden="true">
                            {initials(member.name)}
                          </span>
                        )}
                        <span className={styles.who}>
                          <span className={admin.rowTitle}>{member.name}</span>
                          <span className={admin.dim}>
                            {member.level ? ADMIN_LEVEL_LABELS[member.level] : member.email ? 'Can’t sign in' : 'Not linked to an account'}
                            {member.headline ? ` · ${member.headline}` : ''}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Roles" className={admin.soft}>
                      {member.roles.length ? (
                        member.roles.map((role, index) => (
                          <span key={role.id}>
                            {index > 0 && ', '}
                            <Link className={admin.link} to={`/admin/roles/${role.id}`} title={ROLE_TIER_LABELS[role.tier]}>
                              {role.title}
                            </Link>
                          </span>
                        ))
                      ) : (
                        <span className={admin.dim}>No role</span>
                      )}
                    </td>
                    <Contact label="Sign-in email" value={member.email ?? ''} href={member.email ? `mailto:${member.email}` : undefined} />
                    <Contact label="BU email" value={member.buEmail} href={member.buEmail ? `mailto:${member.buEmail}` : undefined} />
                    <Contact
                      label="Personal email"
                      value={member.personalEmail}
                      href={member.personalEmail ? `mailto:${member.personalEmail}` : undefined}
                    />
                    <Contact label="Phone" value={member.phone} href={member.phone ? `tel:${member.phone.replace(/[^\d+]/g, '')}` : undefined} />
                    <Contact label="Discord" value={member.discord} />
                    <Contact label="GitHub" value={member.github} href={member.github ? `https://github.com/${member.github}` : undefined} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Contact({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <td data-label={label} className={`${admin.soft} ${styles.contact}`}>
      {value ? (
        href ? (
          <a className={admin.link} href={href}>
            {value}
          </a>
        ) : (
          value
        )
      ) : (
        <span className={admin.dim}>—</span>
      )}
    </td>
  )
}
