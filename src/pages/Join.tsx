import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type InputHTMLAttributes } from 'react'
import { Link, useLocation } from 'react-router'
import { FieldIssue, Form } from '../components/Form'
import { JoinPiece } from '../components/JoinPiece'
import lui from '../components/landing.module.css'
import motion from '../components/motion/motion.module.css'
import { RevealWords } from '../components/motion/RevealWords'
import { useReveal } from '../components/motion/useReveal'
import { PrivacyNote } from '../components/PrivacyNote'
import ui from '../components/ui.module.css'
import { TRACKS as WAYS } from '../content/home'
import { JOIN_FORM, JOIN_PAGE, JOIN_THANKS, PERKS, PERKS_INTRO } from '../content/join'
import { BRAND } from '../content/site'
import type { Hue } from '../content/types'
import { api } from '../lib/api'
import { ideaFrom } from '../lib/idea'
import { scrollPageTo } from '../lib/smoothScroll'
import { FIELDS, SKILLS, TRACKS, YEARS } from '../../shared/constants'
import styles from './Join.module.css'

/** A row's number, as the landing numbers its rows: 01, 02. */
const rowNumber = (index: number) => String(index + 1).padStart(2, '0')

/** A year as one word on its row: "First year" is First, "Grad student" Grad; "Not a student" stays whole. */
const yearWord = (year: string) => year.replace(/^(\S+) (year|student)$/, '$1')

interface Choice {
  value: string
  word: string
  hue?: Hue
}

const YEAR_CHOICES: readonly Choice[] = YEARS.map((year) => ({ value: year, word: yearWord(year) }))
/** Each track in the colour the landing gives it; "Not sure yet" stays white. */
const TRACK_CHOICES: readonly Choice[] = TRACKS.map((track) => ({
  value: track,
  word: track,
  hue: WAYS.find((way) => way.name === track)?.hue,
}))
const SKILL_CHOICES: readonly Choice[] = SKILLS.map((skill) => ({ value: skill, word: skill }))
const FIELD_CHOICES: readonly Choice[] = FIELDS.map((field) => ({ value: field, word: field }))

/**
 * A row to type in: its number, its label, and the answer large on the row's own hairline, with a
 * line under it for an optional row to say so.
 */
function TextRow({
  index,
  name,
  label,
  note,
  ...input
}: { index: number; name: string; label: string; note?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => (
        <label className={styles.row}>
          <span className={styles.num} aria-hidden="true">
            {rowNumber(index)}
          </span>
          <span className={styles.label}>{label}</span>
          <input
            className={styles.input}
            name={name}
            aria-invalid={issue ? true : undefined}
            aria-describedby={issue ? issueId : undefined}
            {...input}
          />
          {note && <span className={styles.note}>{note}</span>}
          {issue && (
            <span id={issueId} className={styles.issue}>
              {issue}
            </span>
          )}
        </label>
      )}
    </FieldIssue>
  )
}

/**
 * A row to pick from: the choices as words along the row, the one picked lit (in its own colour
 * if it has one), with room under them for a line about it. Radios underneath, so the keyboard
 * and the form's own checks work as they do anywhere.
 */
function ChoiceRow({
  index,
  name,
  label,
  choices,
  note,
}: {
  index: number
  name: string
  label: string
  choices: readonly Choice[]
  /** A line under the choices. Pass an empty string to keep its room while there's nothing to say. */
  note?: string
}) {
  const labelId = useId()
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => (
        <div className={styles.row} role="radiogroup" aria-labelledby={labelId} aria-describedby={issue ? issueId : undefined}>
          <span className={styles.num} aria-hidden="true">
            {rowNumber(index)}
          </span>
          <span id={labelId} className={styles.label}>
            {label}
          </span>
          <span className={styles.choices}>
            {choices.map((choice) => (
              <label key={choice.value} className={styles.choice} data-hue={choice.hue}>
                <input type="radio" name={name} value={choice.value} required />
                <span>{choice.word}</span>
              </label>
            ))}
          </span>
          {note !== undefined && (
            <span className={styles.note} aria-live="polite">
              {note}
            </span>
          )}
          {issue && (
            <span id={issueId} className={styles.issue}>
              {issue}
            </span>
          )}
        </div>
      )}
    </FieldIssue>
  )
}

interface Answers {
  name: boolean
  email: boolean
  field: boolean
  year: boolean
  track: string
  skill: boolean
}

const NOTHING: Answers = { name: false, email: false, field: false, year: false, track: '', skill: false }

/**
 * Joining, told with the landing's picture: you bring a piece. The scene is on the left and the
 * sign-up beside it, plain ruled rows with words to pick. Name, email and year each cut another
 * drawing into the record (the year once the field is picked too), the track or the skill builds
 * it, the other sets it off with a light round its rim, and sending it strikes the hub in its
 * middle: "You're in." School and what you're building are optional and move nothing. Under
 * that, what a member gets. All on the landing's dark ground, in its type.
 */
export function Join() {
  const [answers, setAnswers] = useState<Answers>(NOTHING)
  const [sent, setSent] = useState<{ firstName: string } | null>(null)
  const thanksRef = useRef<HTMLDivElement>(null)
  const revealRef = useReveal<HTMLDivElement>()
  // An idea typed on the landing comes along with the link here, and starts the last answer off.
  const idea = ideaFrom(useLocation().state)

  // What's been answered so far, read off the form as it changes (typing, picking, autofill).
  const read = (event: FormEvent<HTMLDivElement>) => {
    const form = event.currentTarget.querySelector('form')
    if (!form) return
    const data = new FormData(form)
    const text = (key: string) => String(data.get(key) ?? '').trim()
    const email = form.elements.namedItem('email')
    const next: Answers = {
      name: text('name') !== '',
      email: text('email') !== '' && email instanceof HTMLInputElement && email.validity.valid,
      field: text('field') !== '',
      year: text('year') !== '',
      track: text('track'),
      skill: text('skill') !== '',
    }
    setAnswers((was) =>
      was.name === next.name &&
      was.email === next.email &&
      was.field === next.field &&
      was.year === next.year &&
      was.track === next.track &&
      was.skill === next.skill
        ? was
        : next,
    )
  }

  // Sent: the form gives way to the thanks, which takes the focus so it's read out, and the page
  // comes back up to its top (on a phone the scene is above the form) to watch the piece go in.
  useEffect(() => {
    if (!sent) return
    thanksRef.current?.focus({ preventScroll: true })
    scrollPageTo(0)
  }, [sent])

  // Name, email, and field with year each bring a piece in. Of the track and the skill, whichever
  // comes first builds the record, the whole way, and the second sets it off, ready to send.
  const pieces = Number(answers.name) + Number(answers.email) + Number(answers.field && answers.year)
  const made = Number(answers.track !== '') + Number(answers.skill)
  const built = made > 0 ? 1 : 0
  const ready = pieces === 3 && made === 2
  // Under the tracks: what the one picked is for, in the landing's words.
  const way = WAYS.find((track) => track.name === answers.track)
  const trackNote = way ? way.tag : answers.track ? JOIN_FORM.notSure : ''

  return (
    <div ref={revealRef} className={`${motion.reveal} ${styles.page}`}>
      <title>{`${JOIN_PAGE.tab} · ${BRAND.fullName}`}</title>
      {/* The site's own background ends at the page's top edge: it's the landing's dark ground from there. */}
      <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />

      <section className={styles.stage} aria-label={JOIN_FORM.label}>
        <div className={styles.inner} data-sent={sent ? '' : undefined}>
          {sent ? (
            <div ref={thanksRef} className={styles.head} role="status" tabIndex={-1}>
              <h1 className={styles.title}>{JOIN_THANKS.title}</h1>
              <p className={styles.lede}>{JOIN_THANKS.text(sent.firstName)}</p>
              <p className={styles.more}>
                <Link className={ui.textLink} to={JOIN_THANKS.link.href}>
                  {JOIN_THANKS.link.label}
                </Link>
              </p>
            </div>
          ) : (
            <div className={styles.head}>
              <h1 className={styles.title}>{JOIN_PAGE.title}</h1>
              <p className={styles.lede}>{JOIN_PAGE.lede}</p>
            </div>
          )}

          <div className={styles.picture}>
            <JoinPiece pieces={pieces} built={built} ready={ready} sent={sent !== null} />
          </div>

          {!sent && (
            <div className={styles.sheet} onInput={read} onChange={read}>
              <Form
                className={styles.fields}
                submitLabel={JOIN_FORM.submit}
                turnstile="join"
                onSubmit={async (values) => {
                  await api<{ ok: true }>('/join', { body: values })
                  setSent({ firstName: (values.name ?? '').trim().split(/\s+/)[0] ?? '' })
                }}
                actions={<PrivacyNote text={JOIN_FORM.privacy} className={styles.privacy} />}
              >
                <TextRow
                  index={0}
                  name="name"
                  label={JOIN_FORM.name.label}
                  placeholder={JOIN_FORM.name.placeholder}
                  autoComplete="name"
                  maxLength={80}
                  required
                />
                <TextRow
                  index={1}
                  name="email"
                  label={JOIN_FORM.email.label}
                  placeholder={JOIN_FORM.email.placeholder}
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                />
                <TextRow
                  index={2}
                  name="school"
                  label={JOIN_FORM.school.label}
                  placeholder={JOIN_FORM.school.placeholder}
                  note={JOIN_FORM.school.note}
                  autoComplete="organization"
                  maxLength={120}
                />
                <ChoiceRow index={3} name="field" label={JOIN_FORM.field} choices={FIELD_CHOICES} />
                <ChoiceRow index={4} name="year" label={JOIN_FORM.year} choices={YEAR_CHOICES} />
                <ChoiceRow index={5} name="track" label={JOIN_FORM.track} choices={TRACK_CHOICES} note={trackNote} />
                <ChoiceRow index={6} name="skill" label={JOIN_FORM.skill} choices={SKILL_CHOICES} />
                <TextRow
                  index={7}
                  name="building"
                  label={JOIN_FORM.building.label}
                  placeholder={JOIN_FORM.building.placeholder}
                  note={JOIN_FORM.building.note}
                  defaultValue={idea || undefined}
                  maxLength={500}
                />
              </Form>
            </div>
          )}
        </div>
      </section>

      {/* What a member gets, ruled rows under the landing's heading. */}
      <section className={styles.get} aria-labelledby="perks">
        <header className={lui.sectionHead}>
          <h2 id="perks" className={lui.sectionTitle} data-reveal="words">
            <RevealWords text={PERKS_INTRO.title} />
          </h2>
          <div className={lui.sectionAside} data-reveal="rise" style={{ '--d': '220ms' } as CSSProperties}>
            <p className={lui.sectionLede}>{PERKS_INTRO.lede}</p>
          </div>
        </header>
        <ul className={styles.perks}>
          {PERKS.map((perk, index) => (
            <li key={perk.title} className={styles.perk} data-reveal="rise" style={{ '--d': `${index * 70}ms` } as CSSProperties}>
              <h3 className={styles.perkTitle}>{perk.title}</h3>
              <p className={styles.perkText}>{perk.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
