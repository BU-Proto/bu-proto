import { useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { AREA_LABELS, type RoleTier } from '../../../shared/access'
import type { InviteEmail, RoleHolder, TeamMember } from '../../../shared/api'
import { api, ApiError } from '../../lib/api'
import ui from '../admin.module.css'
import { useGated } from '../lib/access'
import { initials } from '../lib/activity'
import { messageFor, useAuthGuard } from '../lib/session'
import { useToast } from '../lib/toast'
import { useApi } from '../pages/people/useApi'
import { EmptyState } from './bits'
import { ConfirmDialog } from './ConfirmDialog'
import { PlusIcon } from './icons'
import styles from './RoleHolders.module.css'

/** The picker's two extra choices, beside everyone already in the portal. */
const NEW_EMAIL = '__new'
const NAME_ONLY = '__name'

/** What holding a role at this tier gives, in a line, for the panel's head. */
function grants(tier: RoleTier, areas: readonly string[]): string {
  if (tier === 'president') return 'Whoever holds it can change everything, make roles and put people in them.'
  if (tier === 'board') {
    const named = areas.map((area) => AREA_LABELS[area as keyof typeof AREA_LABELS] ?? area)
    return named.length
      ? `Whoever holds it can change ${named.join(' and ')}, plus shared work. They show on /board.`
      : 'Whoever holds it shows on /board. Tick what it looks after above to give them those parts of the portal.'
  }
  return 'Whoever holds it gets shared work in the portal. Team roles don’t show on /board.'
}

function inviteNote(email: string, emailed: InviteEmail | null): string {
  if (emailed === 'sent') return ` ${email} wasn’t in the portal, so they’re added and we emailed them the sign-in link.`
  if (emailed === 'logged') return ` ${email} wasn’t in the portal, so they’re added. No RESEND_API_KEY here, so the email went to the log.`
  if (emailed === 'failed') return ` ${email} is added to the portal, but the email didn’t send: tell them to sign in at ${location.origin}/admin.`
  return ''
}

/**
 * Who holds a role, under its editor. Putting someone in a role gives them what it gives and
 * (for president and board roles) puts them on /board, so only presidents, owners and admins
 * change this; the Worker checks too. Someone not in the portal yet is added when they're picked.
 */
export function RoleHolders({ roleId, roleTitle, tier, areas = [] }: { roleId: number; roleTitle: string; tier: string; areas?: readonly string[] }) {
  const guard = useAuthGuard()
  const toast = useToast()
  const gated = useGated()('admin')
  const { data, error, loading, setData } = useApi<{ items: RoleHolder[] }>(`/admin/roles/${roleId}/holders`)
  const team = useApi<{ items: TeamMember[] }>('/admin/team')
  const holders = data?.items ?? []
  const held = new Set(holders.map((holder) => holder.email?.toLowerCase()).filter(Boolean))
  const choices = (team.data?.items ?? []).filter((member) => member.email && !held.has(member.email.toLowerCase()))

  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState('')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [addError, setAddError] = useState('')
  const [saving, setSaving] = useState(false)
  const [linking, setLinking] = useState<RoleHolder | null>(null)
  const [linkEmail, setLinkEmail] = useState('')
  const [linkError, setLinkError] = useState('')
  const [pending, setPending] = useState<RoleHolder | null>(null)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')

  function reset() {
    setAdding(false)
    setPick('')
    setEmail('')
    setName('')
    setAddError('')
  }

  async function add() {
    const address = (pick === NEW_EMAIL ? email : pick).trim().replace(/^.*<([^>]+)>\s*$/, '$1')
    // Someone new by email can come with a name, so the board doesn't show their address's first half.
    const body = pick === NAME_ONLY ? { name: name.trim() } : { email: address, ...(pick === NEW_EMAIL && name.trim() ? { name: name.trim() } : {}) }
    if (pick === NAME_ONLY ? !name.trim() : !address) {
      setAddError(pick === NAME_ONLY ? 'Type their name.' : 'Pick someone, or type their email.')
      return
    }
    setSaving(true)
    setAddError('')
    try {
      const { item, emailed, filled } = await api<{
        item: RoleHolder
        emailed: InviteEmail | null
        filled: boolean
      }>(`/admin/roles/${roleId}/holders`, { body })
      setData((current) => ({ items: [...(current?.items ?? []), item] }))
      toast({
        text: `${item.name} holds ${roleTitle} now`,
        detail:
          `${item.email ? inviteNote(item.email, emailed).trim() : 'Not linked to an account: they show on the site but can’t sign in.'}${filled ? ' The role is marked filled, so it stops taking applications.' : ''}`.trim() ||
          undefined,
      })
      reset()
      team.reload()
    } catch (failure) {
      if (guard(failure)) return
      setAddError(failure instanceof ApiError && failure.issues.email ? `${messageFor(failure)} ${failure.issues.email}.` : messageFor(failure))
    } finally {
      setSaving(false)
    }
  }

  async function link() {
    if (!linking) return
    setLinkError('')
    try {
      const value = linkEmail.trim().replace(/^.*<([^>]+)>\s*$/, '$1')
      const { item, emailed } = await api<{
        item: RoleHolder
        emailed: InviteEmail | null
      }>(`/admin/roles/${roleId}/holders/${linking.id}`, {
        method: 'PATCH',
        body: { email: value },
      })
      setData(
        (current) =>
          current && {
            items: current.items.map((holder) => (holder.id === item.id ? item : holder)),
          },
      )
      toast({
        text: `${item.name} is linked to ${item.email}`,
        detail: item.email ? inviteNote(item.email, emailed).trim() || undefined : undefined,
      })
      setLinking(null)
      setLinkEmail('')
      team.reload()
    } catch (failure) {
      if (guard(failure)) return
      setLinkError(messageFor(failure))
    }
  }

  // The panel sits inside the role's own form, so these aren't forms: Enter in a field runs the
  // row's action instead of saving the role.
  const onEnter = (run: () => void) => (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || (event.target as HTMLElement).tagName === 'BUTTON') return
    event.preventDefault()
    run()
  }

  async function remove() {
    if (!pending) return
    setRemoving(true)
    setRemoveError('')
    try {
      await api(`/admin/roles/${roleId}/holders/${pending.id}`, {
        method: 'DELETE',
      })
      setData(
        (current) =>
          current && {
            items: current.items.filter((holder) => holder.id !== pending.id),
          },
      )
      toast(`${pending.name} is out of ${roleTitle}`)
      setPending(null)
      team.reload()
    } catch (failure) {
      if (guard(failure)) return
      setRemoveError(messageFor(failure))
    } finally {
      setRemoving(false)
    }
  }

  return (
    <section className={ui.panelFlush} aria-labelledby={`holders-${roleId}`}>
      <div className={ui.flushHead}>
        <div className={styles.head}>
          <h2 id={`holders-${roleId}`} className={ui.panelTitle}>
            People in this role <span className={ui.count}>{holders.length}</span>
          </h2>
          <p className={ui.hint}>{grants(tier as RoleTier, areas)}</p>
        </div>
        <div className={ui.flushStatus} />
        {!adding && (
          <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setAdding(true)} {...gated}>
            <PlusIcon /> Add someone
          </button>
        )}
      </div>

      {adding && (
        <div className={styles.add} role="group" aria-label="Add someone to this role" onKeyDown={onEnter(() => void add())}>
          <div className={styles.field}>
            <label className={ui.label} htmlFor={`holder-pick-${roleId}`}>
              Who
            </label>
            <select id={`holder-pick-${roleId}`} className={ui.input} value={pick} onChange={(event) => setPick(event.target.value)} autoFocus>
              <option value="">Choose…</option>
              {choices.length > 0 && (
                <optgroup label="In the portal">
                  {choices.map((member) => (
                    <option key={member.email} value={member.email!}>
                      {member.name === member.email ? member.email : `${member.name} (${member.email})`}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Someone else">
                <option value={NEW_EMAIL}>New person, by email</option>
                <option value={NAME_ONLY}>Name only, no account</option>
              </optgroup>
            </select>
          </div>
          {pick === NEW_EMAIL && (
            <div className={styles.field}>
              <label className={ui.label} htmlFor={`holder-email-${roleId}`}>
                Google email
              </label>
              <input
                id={`holder-email-${roleId}`}
                className={ui.input}
                type="email"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="name@bu.edu"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          )}
          {(pick === NAME_ONLY || pick === NEW_EMAIL) && (
            <div className={styles.field}>
              <label className={ui.label} htmlFor={`holder-name-${roleId}`}>
                {pick === NEW_EMAIL ? 'Name (optional)' : 'Name'}
              </label>
              <input
                id={`holder-name-${roleId}`}
                className={ui.input}
                type="text"
                autoComplete="off"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          )}
          <div className={styles.addFoot}>
            <p className={ui.hint}>
              {pick === NEW_EMAIL
                ? 'They’re added to the portal and emailed the sign-in link.'
                : pick === NAME_ONLY
                  ? 'They show on the site but can’t sign in until you link them to an account.'
                  : 'They get what this role gives straight away.'}
            </p>
            <div className={styles.actions}>
              <button type="button" className={ui.ghost} onClick={reset} disabled={saving}>
                Cancel
              </button>
              <button type="button" className={ui.primary} onClick={() => void add()} disabled={saving || gated.disabled}>
                {saving ? 'Adding…' : 'Add'}
              </button>
            </div>
          </div>
          <p className={`${ui.error} ${styles.addError}`} role="alert" hidden={!addError}>
            {addError}
          </p>
        </div>
      )}

      {error && !data ? (
        <p className={`${ui.error} ${styles.pad}`} role="alert">
          {error.message}
        </p>
      ) : !data && loading ? (
        <div className={styles.pad} aria-hidden="true">
          <span className={ui.skeleton} style={{ width: 220 }} />
        </div>
      ) : holders.length === 0 ? (
        <EmptyState title="Nobody holds this role yet">
          <p>Add whoever has it. They get what it gives straight away, and the role stops taking applications.</p>
        </EmptyState>
      ) : (
        <ul className={styles.list}>
          {holders.map((holder) => (
            <li key={holder.id} className={styles.holder}>
              {holder.photo ? (
                <img className={styles.photo} src={holder.photo} alt="" width={32} height={32} referrerPolicy="no-referrer" />
              ) : (
                <span className={ui.avatar} aria-hidden="true">
                  {initials(holder.name)}
                </span>
              )}
              <span className={styles.who}>
                <span className={ui.rowTitle}>{holder.name}</span>
                {holder.email ? (
                  <span className={ui.dim}>{holder.email}</span>
                ) : (
                  <span className={styles.unlinked}>Not linked to an account: shows on the site, can’t sign in</span>
                )}
              </span>
              <span className={styles.rowActions}>
                {!holder.email && (
                  <button
                    type="button"
                    className={`${ui.button} ${ui.small}`}
                    onClick={() => {
                      setLinkError('')
                      setLinkEmail('')
                      setLinking(holder)
                    }}
                    {...gated}
                  >
                    Link to an account
                  </button>
                )}
                {holder.email && (
                  <Link className={`${ui.ghost} ${ui.small}`} to={`/admin/team#${encodeURIComponent(holder.email)}`}>
                    Contact
                  </Link>
                )}
                <button
                  type="button"
                  className={`${ui.dangerGhost} ${ui.small}`}
                  onClick={() => {
                    setRemoveError('')
                    setPending(holder)
                  }}
                  {...gated}
                >
                  Remove
                </button>
              </span>
              {linking?.id === holder.id && (
                <div className={styles.link} role="group" aria-label={`Link ${holder.name} to an account`} onKeyDown={onEnter(() => void link())}>
                  <label className={ui.label} htmlFor={`link-${holder.id}`}>
                    {holder.name}’s Google email
                  </label>
                  <div className={styles.linkRow}>
                    <input
                      id={`link-${holder.id}`}
                      className={ui.input}
                      type="email"
                      list={`link-team-${holder.id}`}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="name@bu.edu"
                      autoFocus
                      value={linkEmail}
                      onChange={(event) => setLinkEmail(event.target.value)}
                    />
                    <datalist id={`link-team-${holder.id}`}>
                      {choices.map((member) => (
                        <option key={member.email} value={member.email!}>
                          {member.name}
                        </option>
                      ))}
                    </datalist>
                    <button type="button" className={ui.ghost} onClick={() => setLinking(null)}>
                      Cancel
                    </button>
                    <button type="button" className={ui.primary} onClick={() => void link()} disabled={!linkEmail.trim()}>
                      Link
                    </button>
                  </div>
                  <p className={ui.hint}>
                    They get this role’s access and can sign in with that Google account. Their profile’s name and photo replace the card’s once they
                    fill it in.
                  </p>
                  <p className={ui.error} role="alert" hidden={!linkError}>
                    {linkError}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={`Take ${pending?.name ?? ''} out of ${roleTitle}?`}
        confirmLabel="Take them out"
        danger
        busy={removing}
        error={removeError}
        onConfirm={remove}
        onCancel={() => setPending(null)}
      >
        <p>
          They lose what this role gives them
          {tier === 'team' ? '' : ' and come off the board page'}. They stay in the portal with whatever else they have.
        </p>
      </ConfirmDialog>
    </section>
  )
}
