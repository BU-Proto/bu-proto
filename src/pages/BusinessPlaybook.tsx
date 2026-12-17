import { Fragment } from 'react'
import { Link, useParams } from 'react-router'
import { type ContentsEntry, PlaybookContents } from '../components/PlaybookContents'
import ui from '../components/ui.module.css'
import { BUSINESS_GUIDES, BUSINESS_PLAYBOOK, BUSINESS_PLAYBOOK_HREF, businessGuidePath, type GuideBlock } from '../content/businessGuides'
import { PLAYBOOKS_CRUMB } from '../content/playbooks'
import { BRAND } from '../content/site'
import { NotFound } from './NotFound'
import styles from './BusinessPlaybook.module.css'

const ENTRIES: readonly ContentsEntry[] = BUSINESS_GUIDES.map((guide) => ({
  title: guide.title,
  line: guide.summary,
  href: businessGuidePath(guide),
  image: guide.image,
}))

const COPY = {
  featured: BUSINESS_PLAYBOOK.featured,
  readGuide: BUSINESS_PLAYBOOK.readGuide,
  stillWriting: '',
  contents: BUSINESS_PLAYBOOK.contents,
}

/**
 * The business playbook, /playbooks/business: laid out like the hackathon playbook, the first
 * guide large and the rest as a row of pictures, each with its reading time.
 */
export function BusinessPlaybook() {
  const lead = BUSINESS_GUIDES[0]
  return (
    <PlaybookContents
      intro={BUSINESS_PLAYBOOK.intro}
      crumb={PLAYBOOKS_CRUMB}
      guides={ENTRIES}
      meta={
        lead && (
          <p className={styles.byline} data-fog-clear>
            {BUSINESS_PLAYBOOK.byline}, {BUSINESS_PLAYBOOK.minutes(lead.minutes)}
          </p>
        )
      }
      copy={COPY}
    />
  )
}

function Block({ block }: { block: GuideBlock }) {
  if ('p' in block) return <p className={styles.paragraph}>{block.p}</p>
  return (
    <ul className={styles.list}>
      {block.list.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

/**
 * One guide, /playbooks/business/:slug: its title, line and reading time, then its sections at a
 * reading width, where to take it at Proto, and the guides either side. An unknown slug is a 404.
 */
export function BusinessGuide() {
  const { slug = '' } = useParams()
  const index = BUSINESS_GUIDES.findIndex((guide) => guide.slug === slug)
  const guide = BUSINESS_GUIDES[index]
  if (!guide) return <NotFound />

  const previous = BUSINESS_GUIDES[index - 1]
  const next = BUSINESS_GUIDES[index + 1]

  return (
    <div className={ui.page}>
      <title>{`${guide.title} · ${BRAND.fullName}`}</title>

      <article className={styles.article}>
        <Link className={styles.back} to={BUSINESS_PLAYBOOK_HREF}>
          <span aria-hidden="true">← </span>
          {BUSINESS_PLAYBOOK.back}
        </Link>
        <header className={styles.head}>
          <h1 className={ui.introTitle} data-fog-clear>
            {guide.title}
          </h1>
          <p className={ui.introLede} data-fog-clear>
            {guide.summary}
          </p>
          <p className={styles.byline} data-fog-clear>
            {BUSINESS_PLAYBOOK.byline}, {BUSINESS_PLAYBOOK.minutes(guide.minutes)}
          </p>
        </header>

        <figure className={styles.lead}>
          <img src={guide.image.src} alt={guide.image.alt} fetchPriority="high" />
          {'author' in guide.image.credit && (
            <figcaption className={styles.credit}>
              {BUSINESS_PLAYBOOK.photoBy} {guide.image.credit.author},{' '}
              <a href={guide.image.credit.source} target="_blank" rel="noopener noreferrer">
                {guide.image.credit.license} {BUSINESS_PLAYBOOK.viaCommons}
              </a>
            </figcaption>
          )}
        </figure>

        {guide.sections.map((section) => (
          <section key={section.heading} className={styles.section}>
            <h2 className={styles.sectionTitle} data-fog-clear>
              {section.heading}
            </h2>
            {section.blocks.map((block, blockIndex) => (
              <Block key={blockIndex} block={block} />
            ))}
          </section>
        ))}

        <aside className={styles.atProto} aria-label={BUSINESS_PLAYBOOK.atProto}>
          <h2 className={styles.sectionTitle} data-fog-clear>
            {BUSINESS_PLAYBOOK.atProto}
          </h2>
          <p className={styles.paragraph}>{guide.atProto.text}</p>
          <p className={styles.atProtoLinks}>
            {guide.atProto.links.map((link, linkIndex) => (
              <Fragment key={link.href}>
                {linkIndex > 0 && ' '}
                <Link className={ui.textLink} to={link.href}>
                  {link.label}
                </Link>
              </Fragment>
            ))}
          </p>
        </aside>

        <nav className={styles.pager} aria-label={BUSINESS_PLAYBOOK.back}>
          {previous ? (
            <Link className={styles.pagerLink} to={businessGuidePath(previous)}>
              <span className={styles.pagerLabel}>{BUSINESS_PLAYBOOK.previous}</span>
              <span className={styles.pagerTitle}>{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link className={`${styles.pagerLink} ${styles.pagerNext}`} to={businessGuidePath(next)}>
              <span className={styles.pagerLabel}>{BUSINESS_PLAYBOOK.next}</span>
              <span className={styles.pagerTitle}>{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
    </div>
  )
}
