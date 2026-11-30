import { Link } from 'react-router'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { GUIDES } from '../content/resources'
import {
  AT_SCHOOLS,
  BOSTON_WIDE,
  HUB_COPY,
  HUB_INTRO,
  orgHref,
  ORGS,
  PLAYBOOK_CARD,
  type HubCard,
  type OutsideLink,
} from '../content/resourcesHub'
import styles from './Resources.module.css'

/** The playbook's card wears its lead guide's photo. */
const PLAYBOOK_IMAGE = GUIDES.find((guide) => guide.lead)?.lead?.image

interface Card extends HubCard {
  image?: { src: string; thumb?: string }
}

const CARDS: readonly Card[] = [
  { ...PLAYBOOK_CARD, image: PLAYBOOK_IMAGE },
  ...ORGS.map((org) => ({
    kicker: HUB_COPY.atBu,
    title: org.name,
    line: org.line,
    href: orgHref(org),
    image: { src: org.photo.src, thumb: org.photo.src.replace('/1920px-', '/960px-') },
  })),
]

/** Other people's programs as ruled rows on the ground: the name, whose it is, a line, a way out. */
function Outside({ id, title, line, items }: { id: string; title: string; line: string; items: readonly OutsideLink[] }) {
  return (
    <section id={id} className={styles.outside} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={`${ui.sectionTitle} ${styles.heading}`} data-fog-clear>
        {title}
      </h2>
      <p className={styles.lede} data-fog-clear>
        {line}
      </p>
      <ul className={styles.rows}>
        {items.map((item) => (
          <li key={item.href} className={styles.row} data-fog-clear="box">
            <h3 className={styles.rowName}>
              <a className={ui.textLink} href={item.href} target="_blank" rel="noopener noreferrer">
                {item.name}
                <span className={ui.srOnly}> {HUB_COPY.newTab}</span>
              </a>
            </h3>
            <p className={styles.who}>{item.who}</p>
            <p className={styles.rowText}>{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The resources hub: one card each for the playbook, Spark! and Innovate@BU, set like the
 * playbook's own cards, a picture over each title, with everything else on their own pages. Then
 * what's open to anyone around Boston, and what other schools run, as plain lists that link out.
 */
export function Resources() {
  return (
    <div className={ui.page}>
      <PageIntro intro={HUB_INTRO} />

      <section className={styles.sheet} aria-label={HUB_COPY.cardsLabel}>
        <ul className={styles.cards}>
          {CARDS.map((card) => (
            <li key={card.href}>
              <Link className={styles.card} to={card.href}>
                <span className={styles.image}>
                  {card.image && <img src={card.image.thumb ?? card.image.src} alt="" loading="lazy" />}
                </span>
                <span className={styles.kicker}>{card.kicker}</span>
                <span className={styles.title}>{card.title}</span>
                <span className={styles.line}>{card.line}</span>
                <span className={styles.open}>
                  {HUB_COPY.open} <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Outside {...HUB_COPY.boston} items={BOSTON_WIDE} />
      <Outside {...HUB_COPY.schools} items={AT_SCHOOLS} />

      <p className={styles.note} data-fog-clear>
        {HUB_COPY.note}
      </p>
    </div>
  )
}
