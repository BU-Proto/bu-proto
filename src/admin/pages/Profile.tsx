import { useState, type FormEvent } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { FieldSpec, Profile } from '../../../shared/api'
import { api, ApiError } from '../../lib/api'
import admin from '../admin.module.css'
import { ContentField } from '../components/ContentField'
import { PageHeader } from '../components/PageHeader'
import { initials } from '../lib/activity'
import type { FormValues, LinkValue } from '../lib/content'
import { useSaveShortcut } from '../lib/keys'
import { messageFor, useAuthGuard, useSession } from '../lib/session'
import { useToast } from '../lib/toast'
import type { profileLoader } from '../loaders'
import styles from './Profile.module.css'

// Your own profile. The public half is your card on /board (when you hold a president or board
// role); the rest is how the team reaches you, on the Team page, and never leaves the portal.

const PUBLIC: readonly FieldSpec[] = [
  {
    key: 'displayName',
    column: '',
    label: 'Name',
    type: 'text',
    hint: 'What you go by. Leave it empty to use your Google name.',
  },
  {
    key: 'headline',
    column: '',
    label: 'Headline',
    type: 'text',
    hint: 'One line under your name, e.g. CS ’28 · building Sapling.',
  },
  {
    key: 'photo',
    column: '',
    label: 'Photo',
    type: 'image',
    hint: 'A portrait for the board page. It shows cropped to 4:5, so keep your face near the middle.',
  },
  {
    key: 'links',
    column: '',
    label: 'Links',
    type: 'links',
    hint: 'LinkedIn, GitHub, a personal site…',
  },
]

const PRIVATE: readonly FieldSpec[] = [
  {
    key: 'buEmail',
    column: '',
    label: 'BU email',
    type: 'text',
    hint: 'For BU drives, groups and anything that only takes @bu.edu.',
  },
  { key: 'personalEmail', column: '', label: 'Personal email', type: 'text' },
  {
    key: 'phone',
    column: '',
    label: 'Phone',
    type: 'text',
    hint: 'For the group chat.',
  },
  {
    key: 'discord',
    column: '',
    label: 'Discord',
    type: 'text',
    hint: 'Your username, exactly as Discord shows it. The Proto bot finds you by it.',
  },
  {
    key: 'github',
    column: '',
    label: 'GitHub',
    type: 'text',
    hint: 'Your username, like octocat. Or send /github in the Proto Discord.',
  },
]

function toValues(profile: Profile): FormValues {
  return {
    displayName: profile.displayName,
    headline: profile.headline,
    photo: profile.photo ?? '',
    links: profile.links.map((link) => ({
      label: link.label,
      href: link.href,
    })),
    buEmail: profile.buEmail,
    personalEmail: profile.personalEmail,
    phone: profile.phone,
    discord: profile.discord,
    github: profile.github,
  }
}

function toBody(values: FormValues) {
  const text = (key: string) => String(values[key] ?? '').trim()
  return {
    displayName: text('displayName'),
    headline: text('headline'),
    photo: text('photo'),
    links: (values.links as LinkValue[]).map((link) => ({
      label: link.label.trim(),
      href: link.href.trim(),
    })),
    buEmail: text('buEmail'),
    personalEmail: text('personalEmail'),
    phone: text('phone'),
    discord: text('discord'),
    github: text('github'),
  }
}

export function Component() {
  const { me } = useSession()
  const guard = useAuthGuard()
  const toast = useToast()
  const loaded = useLoaderData<typeof profileLoader>()
  const [profile, setProfile] = useState(loaded)
  const [baseline, setBaseline] = useState<FormValues>(() => toValues(loaded))
  const [values, setValues] = useState<FormValues>(baseline)
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  const dirty = JSON.stringify(values) !== JSON.stringify(baseline)

  async function save(event?: FormEvent) {
    event?.preventDefault()
    setSaving(true)
    setFailure('')
    try {
      const { item } = await api<{ item: Profile }>('/admin/profile', {
        method: 'PATCH',
        body: toBody(values),
      })
      const next = toValues(item)
      setProfile(item)
      setBaseline(next)
      setValues(next)
      setIssues({})
      toast('Profile saved')
    } catch (failed) {
      if (guard(failed)) return
      setIssues(failed instanceof ApiError ? failed.issues : {})
      setFailure(messageFor(failed))
    } finally {
      setSaving(false)
    }
  }

  useSaveShortcut(() => void save(), dirty && !saving)

  const name = String(values.displayName ?? '').trim() || profile.googleName || me.email
  const photo = String(values.photo ?? '').trim() || null

  return (
    <div className={admin.page}>
      <PageHeader
        title="Your profile"
        lede="Your card on the board page, and how the team reaches you. Only your name, photo, headline and links are ever public."
        actions={
          <>
            <span className={styles.saveState} role="status">
              {saving ? 'Saving…' : dirty ? 'Unsaved changes' : ''}
            </span>
            <button type="submit" form="profile" className={admin.primary} disabled={!dirty || saving}>
              Save
            </button>
          </>
        }
      />

      <p className={admin.error} role="alert" hidden={!failure}>
        {failure}
      </p>

      <form id="profile" className={styles.layout} onSubmit={save} noValidate>
        <div className={styles.main}>
          <section className={styles.section} aria-labelledby="profile-public">
            <h2 id="profile-public" className={admin.panelTitle}>
              On the site
            </h2>
            <p className={admin.hint}>Shown on /board while you hold a president or board role.</p>
            <div className={styles.grid}>
              {PUBLIC.map((field) => (
                <ContentField
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  issues={issues}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="profile-private">
            <h2 id="profile-private" className={admin.panelTitle}>
              For the team
            </h2>
            <p className={admin.hint}>
              On the{' '}
              <Link className={admin.link} to="/admin/team">
                Team
              </Link>{' '}
              page, for adding you to drives, invites and the group chat. Never on the site.
            </p>
            <div className={`${styles.grid} ${styles.pairs}`}>
              {PRIVATE.map((field) => (
                <ContentField
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  issues={issues}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
          </section>
        </div>

        <aside className={styles.rail} aria-label="How you show">
          <div className={styles.card}>
            <div className={styles.portrait}>
              {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{initials(name)}</span>}
            </div>
            <p className={styles.cardName}>{name}</p>
            <p className={styles.cardRole}>{me.seat || 'No role yet'}</p>
            {String(values.headline ?? '').trim() && <p className={admin.hint}>{String(values.headline)}</p>}
          </div>
          <p className={admin.hint}>
            {me.seat
              ? 'Your role comes from Roles. A president changes who holds what.'
              : 'You’re not in a role yet, so you’re not on the board page. A president adds people to roles under Roles.'}
          </p>
        </aside>
      </form>
    </div>
  )
}
