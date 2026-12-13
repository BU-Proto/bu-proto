import { Link } from 'react-router'
import type { SyncOutcome } from '../../../shared/api'
import ui from '../admin.module.css'
import { useGated } from '../lib/access'
import type { DiscordSync } from '../lib/discordSync'
import styles from './DiscordSync.module.css'

// Sync to Discord: everyone holding a portal role that maps to a Discord role gets that role in
// the Proto server, found by the Discord username on their profile. It only ever adds roles
// (worker/lib/discordSync.ts). A button for a page header and the report under it; the state they
// share is lib/discordSync.ts.

/** What each outcome says in the report, and its dot. */
const OUTCOMES: Record<SyncOutcome, { label: string; tone: string }> = {
  added: { label: 'Given the role', tone: 'live' },
  had: { label: 'Had it already', tone: 'filled' },
  'no-username': { label: 'No Discord on profile', tone: 'sample' },
  unlinked: { label: 'Not linked to an account', tone: 'sample' },
  'not-in-server': { label: 'Not in the server', tone: 'sample' },
  ambiguous: { label: 'More than one match', tone: 'sample' },
  failed: { label: 'Discord refused', tone: 'failed' },
}

/** `offline` says why it can't run yet (the bot isn't connected), when the page knows. */
export function DiscordSyncButton({ sync, className = ui.button, offline }: { sync: DiscordSync; className?: string; offline?: string | null }) {
  const gated = useGated()('admin')
  const blocked = gated.disabled || Boolean(offline)
  return (
    <button
      type="button"
      className={className}
      onClick={() => void sync.run()}
      disabled={sync.busy || blocked}
      title={gated.title ?? offline ?? 'Give everyone in a mapped role its Discord role. Only adds roles, never removes one.'}
      aria-disabled={blocked || undefined}
    >
      {sync.busy ? 'Syncing…' : 'Sync to Discord'}
    </button>
  )
}

/** The report of the last sync, or the error, or nothing before one has run. */
export function DiscordSyncReport({ sync }: { sync: DiscordSync }) {
  const { result, error, clear } = sync
  if (error) {
    return (
      <div className={ui.callout} role="alert">
        <h2>Couldn’t sync to Discord</h2>
        <p>{error}</p>
        <div className={ui.actions}>
          <Link className={`${ui.button} ${ui.small}`} to="/admin/admins/discord">
            Discord setup
          </Link>
          <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={clear}>
            Dismiss
          </button>
        </div>
      </div>
    )
  }
  if (!result) return null
  const { counts } = result
  return (
    <section className={ui.panelFlush} aria-labelledby="discord-sync-report">
      <div className={ui.flushHead}>
        <div className={styles.head}>
          <h2 id="discord-sync-report" className={ui.panelTitle}>
            Sync to Discord
          </h2>
          <p className={ui.hint}>
            {counts.matched} matched, {counts.added} given a role, {counts.notFound} not found{counts.failed ? `, ${counts.failed} refused by Discord` : ''}. It only adds
            roles; nobody lost one.
          </p>
        </div>
        <div className={ui.flushStatus} />
        <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={clear}>
          Dismiss
        </button>
      </div>
      {result.skippedRoles.length > 0 && (
        <ul className={styles.skipped}>
          {result.skippedRoles.map((role) => (
            <li key={role.roleId}>
              <strong>{role.roleTitle}</strong> was skipped: {role.reason}
            </li>
          ))}
        </ul>
      )}
      {result.entries.length === 0 ? (
        <p className={`${ui.hint} ${styles.pad}`}>
          {result.skippedRoles.length ? 'No one else to sync.' : 'No role maps to a Discord role yet. Pick one on a role’s page, under Discord.'}
        </p>
      ) : (
        <div className={styles.scroll}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Discord</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {result.entries.map((entry, index) => (
                <tr key={`${entry.roleId}-${entry.email ?? index}`}>
                  <td>
                    <span className={ui.rowTitle}>{entry.name}</span>
                    {entry.email && <div className={ui.dim}>{entry.email}</div>}
                  </td>
                  <td data-label="Role" className={ui.soft}>
                    {entry.roleTitle} <span className={ui.dim}>→ {entry.discordRoleName}</span>
                  </td>
                  <td data-label="Discord" className={ui.soft}>
                    {entry.member ? (
                      <>
                        {entry.member.displayName} <span className={ui.dim}>@{entry.member.username}</span>
                      </>
                    ) : entry.discord ? (
                      entry.discord
                    ) : (
                      <span className={ui.dim}>—</span>
                    )}
                  </td>
                  <td data-label="Result">
                    <span className={`${ui.state} ${styles.state}`} data-tone={OUTCOMES[entry.outcome].tone}>
                      {OUTCOMES[entry.outcome].label}
                    </span>
                    {entry.outcome !== 'added' && entry.outcome !== 'had' && <div className={ui.dim}>{entry.note}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
