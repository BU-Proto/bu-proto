import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { FieldIssue, Form } from '../components/Form'
import { JoinPiece } from '../components/JoinPiece'
import motion from '../components/motion/motion.module.css'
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

/** A long answer stays one paragraph, as a line of text does: Enter sends the form, pasted breaks become spaces. */
const oneParagraph = {
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  },
  onInput: (event: FormEvent<HTMLTextAreaElement>) => {
    const area = event.currentTarget
    if (!/[\r\n]/.test(area.value)) return
    const caret = area.selectionStart
    area.value = area.value.replace(/\r\n|[\r\n]/g, ' ')
    area.setSelectionRange(caret, caret)
  },
}

interface TextRowProps {
  name: string
  label: string
  placeholder: string
  note?: string
  maxLength: number
  /** The answer may run past a line: the row grows with it. */
  grows?: boolean
  /** Half a row, beside the next: for short answers that go together, like name and email. */
  pair?: boolean
  defaultValue?: string
}

/**
 * A row to type in: its label, and the answer large on the row's own hairline, with a line under it
 * for an optional row to say so.
 */
function TextRow({ name, label, note, grows, pair, ...input }: TextRowProps & Omit<InputHTMLAttributes<HTMLInputElement>, keyof TextRowProps>) {
  const id = useId()
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => {
        const control = {
          id,
          name,
          className: styles.input,
          'aria-invalid': issue ? true : undefined,
          'aria-describedby': [issue && issueId, note && `${id}-note`].filter(Boolean).join(' ') || undefined,
        }
        return (
          <div className={pair ? `${styles.row} ${styles.pair}` : styles.row}>
            <label className={styles.label} htmlFor={id}>
              {label}
            </label>
            {grows ? (
              <textarea
                {...control}
                {...oneParagraph}
                rows={1}
                placeholder={input.placeholder}
                maxLength={input.maxLength}
                defaultValue={input.defaultValue}
              />
            ) : (
              <input {...control} {...input} />
            )}
            {note && (
              <span id={`${id}-note`} className={styles.note}>
                {note}
              </span>
            )}
            {issue && (
              <span id={issueId} className={styles.issue}>
                {issue}
              </span>
            )}
          </div>
        )
      }}
    </FieldIssue>
  )
}

/**
 * A row to pick from: the choices as words along the row, the one picked lit and underlined (in its
 * own colour if it has one), with room under them for a line about it. Radios underneath, so the
 * keyboard and the form's own checks work as they do anywhere.
 */
function ChoiceRow({
  name,
  label,
  choices,
  note,
}: {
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
        <div
          className={styles.row}
          role="radiogroup"
          aria-labelledby={labelId}
          aria-required="true"
          aria-invalid={issue ? true : undefined}
          aria-describedby={issue ? issueId : undefined}
        >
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
 * Joining, told with the landing's picture: you bring a piece. The scene is under the title and the
 * sign-up beside it, plain ruled rows with words to pick. Name, email and year each cut another
 * drawing into the record (the year once the field is picked too), the track or the skill builds
 * it, the other sets it off with a light round its rim, and sending it strikes the hub in its
 * middle: "You're in." School and what you're building are optional and move nothing. Under
 * that, what a member gets. All on the landing's dark ground.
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
              <h1 className={ui.introTitle}>{JOIN_THANKS.title}</h1>
              <div className={styles.thanks}>
                <p className={styles.thanksText}>{JOIN_THANKS.text(sent.firstName)}</p>
                <Link className={`${ui.textLink} ${styles.more}`} to={JOIN_THANKS.link.href}>
                  {JOIN_THANKS.link.label}
                </Link>
              </div>
            </div>
          ) : (
            <div className={styles.head}>
              <h1 className={ui.introTitle}>{JOIN_PAGE.title}</h1>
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
                  name="name"
                  label={JOIN_FORM.name.label}
                  placeholder={JOIN_FORM.name.placeholder}
                  autoComplete="name"
                  pair
                  maxLength={80}
                  required
                />
                <TextRow
                  name="email"
                  label={JOIN_FORM.email.label}
                  placeholder={JOIN_FORM.email.placeholder}
                  type="email"
                  autoComplete="email"
                  pair
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                />
                <TextRow
                  name="school"
                  label={JOIN_FORM.school.label}
                  placeholder={JOIN_FORM.school.placeholder}
                  note={JOIN_FORM.school.note}
                  autoComplete="organization"
                  maxLength={120}
                />
                <ChoiceRow name="field" label={JOIN_FORM.field} choices={FIELD_CHOICES} />
                <ChoiceRow name="year" label={JOIN_FORM.year} choices={YEAR_CHOICES} />
                <ChoiceRow name="track" label={JOIN_FORM.track} choices={TRACK_CHOICES} note={trackNote} />
                <ChoiceRow name="skill" label={JOIN_FORM.skill} choices={SKILL_CHOICES} />
                <TextRow
                  name="building"
                  label={JOIN_FORM.building.label}
                  placeholder={JOIN_FORM.building.placeholder}
                  note={JOIN_FORM.building.note}
                  grows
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
        <header className={ui.sectionHead} data-reveal="rise">
          <h2 id="perks" className={ui.sectionTitle}>
            {PERKS_INTRO.title}
          </h2>
          <p className={ui.sectionLede}>{PERKS_INTRO.lede}</p>
        </header>
        <ul className={ui.rows}>
          {PERKS.map((perk, index) => (
            <li key={perk.title} className={styles.perk} data-reveal="rise" style={{ '--d': `${index * 70}ms` } as CSSProperties}>
              <h3 className={ui.name}>{perk.title}</h3>
              <p className={styles.perkText}>{perk.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
