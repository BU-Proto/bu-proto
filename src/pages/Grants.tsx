import type { CSSProperties } from 'react'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { PageIntro } from '../components/PageIntro'
import { PrivacyNote } from '../components/PrivacyNote'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { COMPETE_CRUMB } from '../content/compete'
import { GRANTS_INTRO, INTEREST, PLAN, ROUTE, STATUS } from '../content/grants'
import { api } from '../lib/api'
import { hash } from '../lib/glyphArt'
import { FUND_AMOUNTS, YEARS } from '../../shared/constants'
import styles from './Grants.module.css'

/**
 * The line between the two places, in the field's characters: `=` rails with the odd `+` and `#`.
 * Long enough to cross the widest screen; the rest is clipped.
 */
const RAIL = Array.from({ length: 480 }, (_, i) => {
  const v = hash(i, 2)
  return v > 0.92 ? '#' : v > 0.8 ? '+' : '='
}).join('')

/**
 * The fund's coming-soon page: what it would pay, with the way there drawn as one line across the
 * page; then how it'll work, in four steps; then the interest list.
 */
export function Grants() {
  const revealRef = useReveal<HTMLDivElement>()
  const { fields } = INTEREST

  return (
    <div ref={revealRef} className={`${motion.reveal} ${ui.page} ${styles.page}`}>
      <PageIntro intro={GRANTS_INTRO} crumb={COMPETE_CRUMB}>
        {/* Said once, before anything else: there is no money yet. */}
        <p className={styles.status} data-fog-clear>
          <strong className={styles.statusWord}>{STATUS.word}</strong> {STATUS.text}{' '}
          <a className={ui.textLink} href="#interest">
            {STATUS.link}
          </a>
        </p>
      </PageIntro>

      <section aria-labelledby="plan">
        <h2 id="plan" className={ui.srOnly}>
          {PLAN.title}
        </h2>
        {/* A trip, so it's in the trips' colour. */}
        <p className={styles.leg} data-hue="iris" data-reveal="rise">
          <span className={ui.name}>{PLAN.from}</span>
          <span className={ui.srOnly}> to </span>
          <span className={styles.rail} aria-hidden="true">
            {RAIL}
          </span>
          <span className={ui.name}>{PLAN.to}</span>
        </p>
        <p className={`${ui.sectionTitle} ${styles.headline}`} data-reveal="rise">
          {PLAN.headline}
        </p>
        {/* Who and what for, and what's still unsettled about all of it. */}
        <ul className={styles.facts} data-reveal="rise">
          {PLAN.facts.map((fact) => (
            <li key={fact.title} className={styles.column}>
              <h3 className={ui.name}>{fact.title}</h3>
              <p className={styles.text}>{fact.text}</p>
            </li>
          ))}
          <li className={styles.column}>
            <h3 className={ui.name}>{PLAN.caveat.lead}</h3>
            <p className={styles.text}>{PLAN.caveat.text}</p>
          </li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="route">
        <div className={ui.sectionHead} data-reveal="rise">
          <h2 id="route" className={ui.sectionTitle}>
            {ROUTE.title}
          </h2>
          <p className={ui.sectionLede}>{ROUTE.lede}</p>
        </div>
        <ol className={styles.steps}>
          {ROUTE.stops.map((stop, index) => (
            <li key={stop.title} className={styles.column} data-reveal="rise" style={{ '--d': `${index * 90}ms` } as CSSProperties}>
              <h3 className={ui.name}>{stop.title}</h3>
              <p className={styles.text}>{stop.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="interest" className={`${styles.section} ${styles.interest}`} aria-labelledby="interest-title">
        <div className={styles.lead}>
          <h2 id="interest-title" className={ui.sectionTitle}>
            {INTEREST.title}
          </h2>
          <p className={ui.sectionLede}>{INTEREST.lede}</p>
        </div>

        <div className={styles.formWrap}>
          {/* Interest list only, never an application. The trip first, then who you are. */}
          <Form
            submitLabel={INTEREST.submit}
            thanks={INTEREST.thanks}
            turnstile="fund-interest"
            onSubmit={(values) => api<{ ok: true }>('/fund-interest', { body: values })}
          >
            <Field label={fields.target.label}>
              <input
                className={inputClass}
                name="target"
                placeholder={fields.target.placeholder}
                maxLength={200}
                required
              />
            </Field>
            <Field label={fields.spend.label}>
              <input
                className={inputClass}
                name="spend"
                placeholder={fields.spend.placeholder}
                maxLength={1000}
                required
              />
            </Field>
            <Field label={fields.amount.label}>
              <Select name="amount" options={FUND_AMOUNTS} placeholder={fields.amount.placeholder} required />
            </Field>
            <Field label={fields.year.label}>
              <Select name="year" options={YEARS} placeholder={fields.year.placeholder} required />
            </Field>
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
          </Form>
          <PrivacyNote className={styles.privacy} text={INTEREST.privacy} />
        </div>
      </section>
    </div>
  )
}
