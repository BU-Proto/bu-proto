import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { Win } from '../../shared/api'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import { CircleMark } from '../components/CircleMark'
import { PrivacyNote } from '../components/PrivacyNote'
import { SampleTag } from '../components/SampleTag'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { FOUNDERS_FORM, FOUNDERS_GET, FOUNDERS_HEAD, FOUNDERS_INTRO, FOUNDERS_NUMBERS, FOUNDERS_STEPS } from '../content/founders'
import { BRAND } from '../content/site'
import { api } from '../lib/api'
import { reducedMotion, useInView } from '../lib/useInView'
import { tallyWins } from '../lib/wins'
import { FOUNDER_COMMITMENTS, FOUNDER_STAGES } from '../../shared/constants'
import styles from './Founders.module.css'

/** How long the envelope takes, start to finish: kept in step with the keyframes in the CSS. */
const ENVELOPE_MS = 2400
/** Remembers, for this visit, that the envelope has been opened once. */
const OPENED_KEY = 'proto:circle-opened'

/** Arriving at /founders#apply, the application starts open. */
const arrivedToApply = () => typeof window !== 'undefined' && window.location.hash === '#apply'

function openedThisVisit(): boolean {
  try {
    return window.sessionStorage.getItem(OPENED_KEY) === '1'
  } catch {
    return false
  }
}

function rememberOpened() {
  try {
    window.sessionStorage.setItem(OPENED_KEY, '1')
  } catch {
    // Storage can be off (a private window, blocked site data): the envelope just plays again.
  }
}

/**
 * The card leans toward the pointer, a few degrees at most, and the light on the paper follows it.
 * Only with a mouse or trackpad, and never for someone who asked for less motion.
 */
function useCardTilt<T extends HTMLElement>(enabled: boolean) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const card = ref.current
    if (!card || !enabled || reducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const pending = { frame: 0 }
    const move = (event: PointerEvent) => {
      const box = card.getBoundingClientRect()
      const x = (event.clientX - box.left) / box.width
      const y = (event.clientY - box.top) / box.height
      cancelAnimationFrame(pending.frame)
      pending.frame = requestAnimationFrame(() => {
        card.style.setProperty('--tilt-x', ((0.5 - y) * 6).toFixed(2))
        card.style.setProperty('--tilt-y', ((x - 0.5) * 8).toFixed(2))
        card.style.setProperty('--light-x', `${(x * 100).toFixed(1)}%`)
        card.style.setProperty('--light-y', `${(y * 100).toFixed(1)}%`)
      })
    }
    const leave = () => {
      cancelAnimationFrame(pending.frame)
      for (const name of ['--tilt-x', '--tilt-y', '--light-x', '--light-y']) card.style.removeProperty(name)
    }
    card.addEventListener('pointermove', move)
    card.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(pending.frame)
      card.removeEventListener('pointermove', move)
      card.removeEventListener('pointerleave', leave)
    }
  }, [enabled])
  return ref
}

/** The envelope's three pieces, drawn to stretch over the card: the inside, the flap and the pocket. */
function Envelope() {
  return (
    <>
      <span className={styles.envBack} aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          <rect x="0" y="0" width="100" height="100" rx="1.2" />
        </svg>
      </span>
      <span className={styles.envFlap} aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          <path d="M0 0 L100 0 L50 56 Z" />
        </svg>
        <CircleMark className={styles.seal} />
      </span>
      <span className={styles.envFront} aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          <path d="M0 0 L50 54 L100 0 L100 100 L0 100 Z" />
          <path className={styles.seam} d="M0 100 L40 47 M100 100 L60 47" />
        </svg>
      </span>
    </>
  )
}

/**
 * The top of the page: an invitation. The first time someone opens the page in a visit, a dark
 * envelope comes up, its flap opens, the card slides out and the envelope drops away. Then the
 * mark presses into the paper a dot at a time and the line under the name writes itself in. After
 * that, and for anyone who asked for less motion or came straight to the form, the card is just
 * there.
 */
function Invitation({ onApply }: { onApply: () => void }) {
  const [animate] = useState(() => !reducedMotion())
  const [stage, setStage] = useState<'opening' | 'open'>(() =>
    animate && !arrivedToApply() && !openedThisVisit() ? 'opening' : 'open',
  )
  useEffect(() => {
    if (stage !== 'opening') return
    rememberOpened()
    const timer = window.setTimeout(() => setStage('open'), ENVELOPE_MS)
    return () => window.clearTimeout(timer)
  }, [stage])
  const cardRef = useCardTilt<HTMLDivElement>(stage === 'open')

  return (
    <header className={styles.hero} data-stage={stage} data-animate={animate || undefined} data-ground-after="">
      <div className={styles.stage}>
        {stage === 'opening' && <Envelope />}
        <div ref={cardRef} className={`${styles.card} ${styles.paper}`} data-fog-clear="box">
          <CircleMark className={styles.heroMark} />
          <p className={styles.badge}>{FOUNDERS_HEAD.badge}</p>
          <h1 className={styles.title}>{FOUNDERS_INTRO.title}</h1>
          <p className={styles.lede}>{FOUNDERS_INTRO.lede}</p>
          <button type="button" className={`${ui.primary} ${styles.inkButton} ${styles.cardButton}`} onClick={onApply}>
            {FOUNDERS_HEAD.apply}
          </button>
        </div>
      </div>
    </header>
  )
}

/** A part of the letter. It rises into place the first time it scrolls into view. */
function LetterPart({ id, labelledBy, className, children }: { id?: string; labelledBy: string; className?: string; children: ReactNode }) {
  const [ref, shown] = useInView<HTMLElement>()
  return (
    <section
      ref={ref}
      id={id}
      className={`${styles.block}${className ? ` ${className}` : ''}`}
      aria-labelledby={labelledBy}
      data-shown={shown || undefined}
    >
      {children}
    </section>
  )
}

/** The numbers, large, in one ruled row: wins, events and builders. */
function Numbers({ wins }: { wins: readonly Win[] }) {
  const tally = tallyWins(wins)
  if (tally.wins === 0) return null
  const since = wins.map((win) => win.date).filter(Boolean).sort()[0]?.slice(0, 4)
  const figures = [
    { value: tally.wins, label: FOUNDERS_NUMBERS.wins },
    { value: tally.hackathons, label: FOUNDERS_NUMBERS.events },
    { value: tally.builders, label: FOUNDERS_NUMBERS.builders },
  ]

  return (
    <LetterPart labelledBy="circle-numbers">
      <h2 id="circle-numbers" className={ui.srOnly}>
        {FOUNDERS_NUMBERS.title}
      </h2>
      <dl className={styles.numbers}>
        {figures.map((figure) => (
          <div key={figure.label} className={styles.figure}>
            <dt className={styles.figureLabel}>{figure.label}</dt>
            <dd className={styles.figureValue}>{figure.value}</dd>
          </div>
        ))}
      </dl>
      <p className={`${styles.small} ${styles.numbersNote}`}>
        {since && `${FOUNDERS_NUMBERS.since(since)} `}
        <Link className={ui.textLink} to={FOUNDERS_NUMBERS.link.href}>
          {FOUNDERS_NUMBERS.link.label}
        </Link>
      </p>
    </LetterPart>
  )
}

/** The Circle's numerals, for what members get: I, II, III, IV. */
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI']

/**
 * The Founders Circle: the one part of Proto people apply to. The top is an invitation card (see
 * Invitation). Below it, the rest reads as a short letter on the same paper: the numbers, what
 * members get, how it works, then the application, folded away until someone asks for it and set
 * on a black reply card when it opens. Once opened it stays mounted when folded again, so nothing
 * typed is lost. No colour of its own: paper, ink and the serif carry it.
 */
export function Founders() {
  const wins = useLoaderData<Win[]>().filter((win) => !win.placeholder)
  const { fields } = FOUNDERS_FORM
  const [applying, setApplying] = useState(arrivedToApply)
  const [opened, setOpened] = useState(arrivedToApply)
  const toggle = (open: boolean) => {
    setApplying(open)
    if (open) setOpened(true)
  }
  /** The button on the card: open the application and bring it into view. */
  const startApplying = () => {
    toggle(true)
    requestAnimationFrame(() =>
      document.getElementById('apply')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }),
    )
  }

  return (
    <div className={styles.page}>
      <title>{`${FOUNDERS_INTRO.title} · ${BRAND.name}`}</title>
      <Invitation onApply={startApplying} />

      <div className={`${styles.letter} ${styles.paper}`}>
        <Numbers wins={wins} />

        <LetterPart labelledBy="circle-get">
          <h2 id="circle-get" className={styles.subtitle}>
            {FOUNDERS_GET.title}
          </h2>
          <ul className={styles.perks}>
            {FOUNDERS_GET.items.map((perk, index) => (
              <li key={perk.title} className={styles.perk}>
                <span className={styles.numeral} aria-hidden="true">
                  {NUMERALS[index]}
                </span>
                <h3 className={styles.perkTitle}>
                  {perk.title}
                  <SampleTag show={perk.placeholder} />
                </h3>
                <p className={styles.perkText}>{perk.text}</p>
              </li>
            ))}
          </ul>
        </LetterPart>

        <LetterPart labelledBy="circle-how">
          <h2 id="circle-how" className={styles.subtitle}>
            {FOUNDERS_STEPS.title}
          </h2>
          <ol className={styles.steps}>
            {FOUNDERS_STEPS.items.map((step) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepDot} aria-hidden="true" />
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.text}</p>
              </li>
            ))}
          </ol>
        </LetterPart>

        <LetterPart id="apply" labelledBy="circle-apply" className={styles.apply}>
          <header className={styles.applyHead}>
            <h2 id="circle-apply" className={styles.subtitle}>
              {FOUNDERS_FORM.title}
            </h2>
            {FOUNDERS_FORM.lines.map((line) => (
              <p key={line} className={styles.line}>
                {line}
              </p>
            ))}
            <p className={styles.small}>
              {FOUNDERS_FORM.open.text}{' '}
              <Link className={ui.textLink} to={FOUNDERS_FORM.open.link.href}>
                {FOUNDERS_FORM.open.link.label}
              </Link>
            </p>
            <button
              type="button"
              className={`${ui.primary} ${styles.inkButton} ${styles.toggle}`}
              data-open={applying || undefined}
              aria-expanded={applying}
              aria-controls={opened ? 'apply-form' : undefined}
              onClick={() => toggle(!applying)}
            >
              {applying ? FOUNDERS_FORM.toggle.close : FOUNDERS_FORM.toggle.open}
              <span className={styles.chevron} data-open={applying || undefined} aria-hidden="true" />
            </button>
          </header>

          {opened && (
            <div id="apply-form" className={styles.reply} hidden={!applying}>
              <Form
                className={styles.form}
                submitLabel={FOUNDERS_FORM.submit}
                thanks={FOUNDERS_FORM.thanks}
                turnstile="founders-apply"
                onSubmit={(values) => api<{ ok: true }>('/founders/apply', { body: values })}
              >
                <Field label={fields.name.label}>
                  <input className={inputClass} name="name" autoComplete="name" maxLength={80} required />
                </Field>
                <Field label={fields.email.label}>
                  <input
                    className={inputClass}
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder={fields.email.placeholder}
                    maxLength={254}
                    required
                  />
                </Field>
                <Field label={fields.company.label}>
                  <input className={inputClass} name="company" autoComplete="organization" maxLength={120} required />
                </Field>
                <Field label={fields.school.label} hint={fields.school.hint}>
                  <input className={inputClass} name="school" maxLength={120} />
                </Field>
                <Field label={fields.stage.label}>
                  <Select name="stage" options={FOUNDER_STAGES} placeholder={fields.stage.placeholder} required />
                </Field>
                <Field label={fields.commitment.label}>
                  <Select name="commitment" options={FOUNDER_COMMITMENTS} placeholder={fields.commitment.placeholder} required />
                </Field>
                <Field label={fields.link.label} hint={fields.link.hint} wide>
                  <input className={inputClass} name="link" inputMode="url" placeholder={fields.link.placeholder} maxLength={300} />
                </Field>
                <Field label={fields.building.label} wide>
                  <textarea className={inputClass} name="building" maxLength={1000} rows={4} required />
                </Field>
                <Field label={fields.progress.label} hint={fields.progress.hint} wide>
                  <textarea className={inputClass} name="progress" maxLength={1000} rows={4} required />
                </Field>
                <Field label={fields.team.label} hint={fields.team.hint} wide>
                  <textarea className={inputClass} name="team" maxLength={500} rows={2} />
                </Field>
                <Field label={fields.help.label} hint={fields.help.hint} wide>
                  <textarea className={inputClass} name="help" maxLength={600} rows={2} />
                </Field>
              </Form>
              <PrivacyNote className={styles.privacy} text={FOUNDERS_FORM.privacy} />
            </div>
          )}
        </LetterPart>
      </div>
    </div>
  )
}
