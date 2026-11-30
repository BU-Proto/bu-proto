import { useState, type CSSProperties, type MouseEvent } from 'react'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import { FieldScene } from '../components/FieldScene'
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
 * The Founders Circle: the one part of Proto people apply to. It opens on the field, edge to edge
 * and in 3D where the browser can, with the name resolving out of glyphs over it, the line under it
 * and the status, as on the fund's page. Below, it's built like the site's other inner pages: what
 * members get, as a ruled list like the join page's; how it works; and the application on a navy
 * sheet. The lists settle in as they come up the screen. The application stays folded until someone asks for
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
  /** Open the application and bring it into view: from the status line's link, or the Circle in the field. */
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
    <>
      {/* The page opens on the field, edge to edge, with the name resolving out of glyphs over it,
          the line under it and the status. */}
      <header className={styles.hero}>
        <title>{`${FOUNDERS_INTRO.title} · ${BRAND.name}`}</title>
        {/* The site's own background ends here, at the field's top edge, so its drain into harbor
            runs behind the field and never shows below it. */}
        <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />
        <FieldScene label={FOUNDERS_FEATURE.description} onApply={openApplication} fill />
        <div className={styles.heroText}>
          <h1 className={`${ui.introTitle} ${styles.heroTitle}`}>
            <Decrypt text={FOUNDERS_INTRO.title} duration={1600} />
          </h1>
          <p className={`${ui.introLede} ${styles.heroLede}`}>{FOUNDERS_INTRO.lede}</p>
          <p className={styles.status}>
            <strong className={styles.statusWord}>{FOUNDERS_STATUS.word}</strong> {FOUNDERS_STATUS.text}{' '}
            <a className={ui.textLink} href={FOUNDERS_STATUS.link.href} onClick={startApplying}>
              {FOUNDERS_STATUS.link.label}
            </a>
          </p>
        </div>
      </header>

    <div ref={revealRef} className={`${styles.page} ${motion.reveal}`}>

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
    </>
  )
}
