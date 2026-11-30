import { useState, type CSSProperties, type MouseEvent } from 'react'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import { MonolithScene } from '../components/MonolithScene'
import { Decrypt } from '../components/motion/Decrypt'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { PrivacyNote } from '../components/PrivacyNote'
import { SampleTag } from '../components/SampleTag'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { FOUNDERS_FEATURE, FOUNDERS_FORM, FOUNDERS_GET, FOUNDERS_INTRO, FOUNDERS_STATUS, FOUNDERS_STEPS } from '../content/founders'
import { BRAND } from '../content/site'
import { api } from '../lib/api'
import { reducedMotion } from '../lib/useInView'
import { FOUNDER_COMMITMENTS, FOUNDER_STAGES } from '../../shared/constants'
import styles from './Founders.module.css'

/** Arriving at /founders#apply, the application starts open. */
const arrivedToApply = () => typeof window !== 'undefined' && window.location.hash === '#apply'

/** A stagger for items that come in together. */
const stagger = (index: number) => ({ '--d': `${index * 90}ms` }) as CSSProperties

/**
 * The Founders Circle: the one part of Proto people apply to, built like the site's other inner
 * pages. The intro on the field, its title resolving out of the field's glyphs, with the status
 * under it as on the fund's page; then the monolith, in 3D where the browser can; what members get,
 * as a ruled list like the join page's; how it works; and the application on a navy sheet. The
 * lists settle in as they come up the screen. The application stays folded until someone asks for
 * it; once opened it stays mounted when folded again, so nothing typed is lost.
 */
export function Founders() {
  const revealRef = useReveal<HTMLDivElement>()
  const { fields } = FOUNDERS_FORM
  const [applying, setApplying] = useState(arrivedToApply)
  const [opened, setOpened] = useState(arrivedToApply)
  const toggle = (open: boolean) => {
    setApplying(open)
    if (open) setOpened(true)
  }
  /** Open the application and bring it into view: from the status line's link, or the monolith. */
  const openApplication = () => {
    toggle(true)
    requestAnimationFrame(() =>
      document.getElementById('apply')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }),
    )
  }
  const startApplying = (event: MouseEvent) => {
    event.preventDefault()
    openApplication()
  }

  return (
    <div ref={revealRef} className={`${styles.page} ${motion.reveal}`}>
      {/* The site's page intro, with the title resolving out of the field's glyphs. */}
      <header className={ui.intro} data-ground-after="">
        <title>{`${FOUNDERS_INTRO.title} · ${BRAND.name}`}</title>
        <h1 className={ui.introTitle} data-fog-clear>
          <Decrypt text={FOUNDERS_INTRO.title} duration={1400} />
        </h1>
        <p className={ui.introLede} data-fog-clear>
          {FOUNDERS_INTRO.lede}
        </p>
        <p className={styles.status} data-fog-clear>
          <strong className={styles.statusWord}>{FOUNDERS_STATUS.word}</strong> {FOUNDERS_STATUS.text}{' '}
          <a className={ui.textLink} href={FOUNDERS_STATUS.link.href} onClick={startApplying}>
            {FOUNDERS_STATUS.link.label}
          </a>
        </p>
      </header>

      <section className={styles.feature} aria-labelledby="circle-feature">
        <h2 id="circle-feature" className={`${styles.subtitle} ${styles.featureTitle}`} data-reveal="">
          {FOUNDERS_FEATURE.title}
        </h2>
        <MonolithScene label={FOUNDERS_FEATURE.description} onApply={openApplication} />
      </section>

      <section className={styles.section} aria-labelledby="circle-get">
        <div className={styles.head}>
          <h2 id="circle-get" className={styles.subtitle} data-reveal="slide">
            {FOUNDERS_GET.title}
          </h2>
        </div>
        <ul className={styles.perkList}>
          {FOUNDERS_GET.items.map((perk, index) => (
            <li key={perk.title} className={styles.perk} data-reveal="" style={stagger(index)}>
              <h3 className={styles.perkTitle}>
                {perk.title}
                <SampleTag show={perk.placeholder} />
              </h3>
              <p className={styles.perkText}>{perk.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="circle-how">
        <div className={styles.head}>
          <h2 id="circle-how" className={styles.subtitle} data-reveal="slide">
            {FOUNDERS_STEPS.title}
          </h2>
        </div>
        <ol className={styles.steps}>
          {FOUNDERS_STEPS.items.map((step, index) => (
            <li key={step.title} className={styles.step} data-reveal="" style={stagger(index)}>
              <span className={styles.stepNumber} aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="apply" className={`${ui.panel} ${styles.apply}`} aria-labelledby="circle-apply" data-reveal="">
        <div className={styles.applyHead}>
          <h2 id="circle-apply" className={styles.subtitle}>
            {FOUNDERS_FORM.title}
          </h2>
          {FOUNDERS_FORM.lines.map((line) => (
            <p key={line} className={styles.lede}>
              {line}
            </p>
          ))}
          <button
            type="button"
            className={`${applying ? ui.secondary : ui.primary} ${styles.toggle}`}
            aria-expanded={applying}
            aria-controls={opened ? 'apply-form' : undefined}
            onClick={() => toggle(!applying)}
          >
            {applying ? FOUNDERS_FORM.toggle.close : FOUNDERS_FORM.toggle.open}
            <span className={styles.chevron} data-open={applying || undefined} aria-hidden="true" />
          </button>
        </div>

        {opened && (
          <div id="apply-form" className={styles.formWrap} hidden={!applying}>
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
      </section>
    </div>
  )
}
