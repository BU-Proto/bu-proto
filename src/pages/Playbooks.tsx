import { Link } from 'react-router'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { BUSINESS_GUIDES, BUSINESS_PLAYBOOK_HREF, businessGuidePath } from '../content/businessGuides'
import type { GuideImage } from '../content/guides/types'
import { PLAYBOOKS_COPY, PLAYBOOKS_INTRO } from '../content/playbooks'
import { GUIDES, guidePath, PLAYBOOK_HREF } from '../content/resources'
import styles from './Playbooks.module.css'

interface Shelf {
  id: string
  title: string
  line: string
  open: string
  href: string
  image: GuideImage
  guides: readonly { title: string; href: string }[]
  soon: number
}

const HACKATHON_GUIDES = GUIDES.flatMap((guide) => {
  const href = guidePath(guide)
  return href && guide.lead ? [{ title: guide.title, href, image: guide.lead.image }] : []
})

const SHELVES: readonly Shelf[] = [
  {
    id: 'hackathons',
    ...PLAYBOOKS_COPY.hackathons,
    href: PLAYBOOK_HREF,
    image: HACKATHON_GUIDES[0]!.image,
    guides: HACKATHON_GUIDES,
    soon: GUIDES.length - HACKATHON_GUIDES.length,
  },
  {
    id: 'business',
    ...PLAYBOOKS_COPY.business,
    href: BUSINESS_PLAYBOOK_HREF,
    image: BUSINESS_GUIDES[0]!.image,
    guides: BUSINESS_GUIDES.map((guide) => ({ title: guide.title, href: businessGuidePath(guide) })),
    soon: 0,
  },
]

/**
 * The playbooks shelf, /playbooks: a short intro, then each playbook as its own section, its lead
 * photo beside its name, what it covers and its guides, so you can open the playbook or jump
 * straight to a guide.
 */
export function Playbooks() {
  return (
    <div className={ui.page}>
      <PageIntro intro={PLAYBOOKS_INTRO} />

      {SHELVES.map((shelf, index) => (
        <section key={shelf.id} id={shelf.id} className={styles.shelf} aria-labelledby={`${shelf.id}-title`}>
          <Link className={styles.cover} to={shelf.href} tabIndex={-1} aria-hidden="true">
            <img src={shelf.image.src} alt="" loading={index === 0 ? undefined : 'lazy'} />
          </Link>

          <div className={styles.text}>
            <p className={styles.kicker} data-fog-clear>
              <span>{PLAYBOOKS_COPY.number(index + 1)}</span>
              <span>{PLAYBOOKS_COPY.guides(shelf.guides.length)}</span>
              {shelf.soon > 0 && <span>{PLAYBOOKS_COPY.soon(shelf.soon)}</span>}
            </p>
            <h2 id={`${shelf.id}-title`} className={styles.title} data-fog-clear>
              <Link to={shelf.href}>{shelf.title}</Link>
            </h2>
            <p className={styles.line} data-fog-clear>
              {shelf.line}
            </p>

            <ol className={styles.guides} aria-label={PLAYBOOKS_COPY.contents}>
              {shelf.guides.map((guide, guideIndex) => (
                <li key={guide.href}>
                  <Link className={styles.guide} to={guide.href}>
                    <span className={styles.guideNumber} aria-hidden="true">
                      {String(guideIndex + 1).padStart(2, '0')}
                    </span>
                    <span className={styles.guideTitle}>{guide.title}</span>
                  </Link>
                </li>
              ))}
            </ol>

            <Link className={`${ui.primary} ${styles.open}`} to={shelf.href} data-fog-clear="box">
              {shelf.open}
            </Link>
          </div>
        </section>
      ))}
    </div>
  )
}
