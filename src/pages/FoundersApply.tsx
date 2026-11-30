import { FieldScene } from '../components/FieldScene'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import { Decrypt } from '../components/motion/Decrypt'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { PrivacyNote } from '../components/PrivacyNote'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { CIRCLE_NAME, FOUNDERS_APPLY, FOUNDERS_FEATURE, FOUNDERS_FORM, FOUNDERS_STEPS } from '../content/founders'
import { BRAND } from '../content/site'
import { api } from '../lib/api'
import { FOUNDER_COMMITMENTS, FOUNDER_STAGES } from '../../shared/constants'
import styles from './FoundersApply.module.css'

/**
 * The Founders Circle's application, on its own page, in the field's look: a smaller band of the
 * same 3D field as the Circle's page (just the field, the ring not a link here) under the top bar,
 * with "Apply" resolving over it and nothing above the title, as on that page. Then how it works
 * as a track of three steps with the first one lit, and the form on a dark sheet with mono labels
 * and hairline fields.
 */
export function FoundersApply() {
  const revealRef = useReveal<HTMLDivElement>()
  const { fields } = FOUNDERS_FORM

  return (
    <div ref={revealRef} className={motion.reveal}>
      <header className={styles.top}>
        <title>{`${FOUNDERS_APPLY.title} · ${CIRCLE_NAME} · ${BRAND.name}`}</title>
        {/* The site's own background ends at the band's top edge, behind the band. */}
        <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />
        <div className={styles.band} aria-hidden="true">
          {/* A wider view than the Circle's page, so what it builds fits the shorter band. */}
          <FieldScene label={FOUNDERS_FEATURE.description} fill bare fov={54} />
        </div>
        <div className={styles.topText}>
          <h1 className={`${ui.introTitle} ${styles.title}`}>
            <Decrypt text={FOUNDERS_APPLY.title} duration={1100} />
          </h1>
          <p className={`${ui.introLede} ${styles.lede}`}>{FOUNDERS_APPLY.lede}</p>
        </div>
      </header>

      <div className={styles.page}>
        <section className={styles.how} aria-labelledby="apply-how">
          <h2 id="apply-how" className={styles.label}>
            {FOUNDERS_STEPS.title}
          </h2>
          <ol className={styles.track}>
            {FOUNDERS_STEPS.items.map((step, index) => (
              <li key={step.title} className={styles.step} data-current={index === 0 || undefined} data-reveal="">
                <span className={styles.marker} aria-hidden="true" />
                <span className={styles.stepNumber} aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.sheet} aria-labelledby="apply-form" data-reveal="">
          <header className={styles.sheetHead}>
            <h2 id="apply-form" className={styles.label}>
              {FOUNDERS_APPLY.formTitle}
            </h2>
            <span className={styles.sheetStep} aria-hidden="true">
              01 / 03
            </span>
          </header>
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
        </section>
      </div>
    </div>
  )
}
