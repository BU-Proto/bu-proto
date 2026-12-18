import { useState } from 'react'
import { Link } from 'react-router'
import type { DiscordRole, DiscordRoleLink } from '../../../shared/api'
import { api } from '../../lib/api'
import ui from '../admin.module.css'
import { useGated } from '../lib/access'
import { messageFor, useAuthGuard } from '../lib/session'
import { useToast } from '../lib/toast'
import { useApi } from '../pages/people/useApi'
import styles from './DiscordRolePicker.module.css'

// Which Discord role a portal role maps to, on the role's page. Sync to Discord (Team page, or
// Access → Discord) then gives everyone holding this role that Discord role. Saved on its own
// route (routes/discord.ts), not with the role's form, so it saves the moment it's picked.

const NONE = ''

/** "#4fd1a5" for a role's colour, or null for Discord's default (0). */
const hexColor = (color: number) => (color ? `#${color.toString(16).padStart(6, '0')}` : null)

export function DiscordRolePicker({ roleId, roleTitle }: { roleId: number; roleTitle: string }) {
  const guard = useAuthGuard()
  const toast = useToast()
  const gated = useGated()('admin')
  const links = useApi<{ items: DiscordRoleLink[] }>('/admin/discord/role-links')
  const roles = useApi<{ items: DiscordRole[] }>('/admin/discord/roles')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  const current = links.data?.items.find((link) => link.roleId === roleId)?.discordRoleId ?? null
  const list = roles.data?.items ?? []
  const picked = list.find((role) => role.id === current)
  // A 503 is "not connected yet": say so plainly instead of as an error.
  const offline = roles.error?.status === 503
  const loading = (!links.data && links.loading) || (!roles.data && roles.loading)

  async function pick(value: string) {
    setSaving(true)
    setFailure('')
    try {
      const { item } = await api<{ item: DiscordRoleLink }>(`/admin/discord/role-links/${roleId}`, { method: 'PUT', body: { discordRoleId: value || null } })
      links.setData((data) => data && { items: [...data.items.filter((link) => link.roleId !== roleId), item] })
      const name = list.find((role) => role.id === item.discordRoleId)?.name
      toast(name ? { text: `${roleTitle} maps to @${name} in Discord`, detail: 'Sync to Discord gives everyone in this role that role.' } : `${roleTitle} no longer maps to a Discord role`)
    } catch (error) {
      if (guard(error)) return
      setFailure(messageFor(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={ui.panelFlush} aria-labelledby={`discord-role-${roleId}`}>
      <div className={ui.flushHead}>
        <div className={styles.head}>
          <h2 id={`discord-role-${roleId}`} className={ui.panelTitle}>
            Discord role
          </h2>
          <p className={ui.hint}>
            Sync to Discord gives everyone in this role the Discord role picked here, matched by the Discord username on their profile. It only adds roles,
            never takes one away.
          </p>
        </div>
      </div>
      <div className={styles.body}>
        {loading ? (
          <span className={ui.skeleton} style={{ width: 220 }} aria-hidden="true" />
        ) : offline ? (
          <div className={styles.offline}>
            <span className={ui.state} data-tone="draft">
              Discord isn’t connected yet
            </span>
            <p className={ui.hint}>
              {current ? `This role maps to the Discord role with id ${current}. ` : ''}
              Once the bot is set up you can pick a role from the server here.{' '}
              <Link className={ui.link} to="/admin/admins/discord">
                Set up Discord
              </Link>
            </p>
          </div>
        ) : roles.error ? (
          <p className={ui.error} role="alert">
            {roles.error.message}
          </p>
        ) : (
          <div className={styles.row}>
            <label className={ui.label} htmlFor={`discord-role-pick-${roleId}`}>
              Maps to
            </label>
            <div className={styles.control}>
              {picked && hexColor(picked.color) && <span className={styles.swatch} style={{ background: hexColor(picked.color)! }} aria-hidden="true" />}
              <select
                id={`discord-role-pick-${roleId}`}
                className={ui.input}
                value={current ?? NONE}
                onChange={(event) => void pick(event.target.value)}
                disabled={saving || gated.disabled}
                title={gated.title}
              >
                <option value={NONE}>None</option>
                {current && !picked && <option value={current}>A role that’s gone from the server ({current})</option>}
                {list.map((role) => {
                  const blocked = role.managed ? 'managed by an integration' : role.dangerous.length ? 'has server-admin permissions' : ''
                  return (
                    <option key={role.id} value={role.id} disabled={Boolean(blocked) && role.id !== current}>
                      @{role.name}
                      {blocked ? ` (${blocked})` : ''}
                    </option>
                  )
                })}
              </select>
            </div>
            {saving && <span className={ui.dim}>Saving…</span>}
          </div>
        )}
        <p className={ui.error} role="alert" hidden={!failure}>
          {failure}
        </p>
      </div>
    </section>
  )
}
