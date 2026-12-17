import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GuideImage } from '../content/guides/types'
import type { Link as LinkContent, PageIntro as PageIntroContent } from '../content/types'
import { PageIntro } from './PageIntro'
import ui from './ui.module.css'
import styles from './PlaybookContents.module.css'

/** A written guide, as a playbook's contents shows it. */
export interface ContentsEntry {
  title: string
  line: string
  href: string
  image: GuideImage
}

/** A guide that isn't written yet: listed quietly at the foot, with no link. */
export interface ContentsSoon {
  title: string
  line: string
}

export interface ContentsCopy {
  /** Over the lead guide's title ("Start here"). */
  featured: string
  readGuide: string
  /** Over the guides that aren't written yet, where a playbook has any. */
  stillWriting?: string
  /** For screen readers: the list explains itself. */
  contents: string
}

function Featured({ guide, meta, copy }: { guide: ContentsEntry; meta?: ReactNode; copy: ContentsCopy }) {
  return (
    <section className={styles.featured} aria-labelledby="featured">
      <Link className={styles.featuredImage} to={guide.href} tabIndex={-1} aria-hidden="true">
        <img src={guide.image.src} alt="" fetchPriority="high" />
      </Link>
      <div className={styles.featuredText}>
        <p className={styles.featuredLabel} data-fog-clear>
          {copy.featured}
        </p>
        <h2 id="featured" className={styles.featuredTitle} data-fog-clear>
          <Link to={guide.href}>{guide.title}</Link>
        </h2>
        <p className={styles.featuredLine} data-fog-clear>
          {guide.line}
        </p>
        {meta}
        <Link className={`${ui.primary} ${styles.read}`} to={guide.href} data-fog-clear="box">
          {copy.readGuide}
        </Link>
      </div>
    </section>
  )
}

/**
 * A playbook as a magazine's contents: the lead guide large, the next few as a row of pictures,
 * the rest as a two-column list, and the ones still being written listed quietly after them.
 * Every playbook (hackathons, startups) uses it, so they read as one shelf.
 */
export function PlaybookContents({
  intro,
  crumb,
  guides,
  soon = [],
  meta,
  copy,
}: {
  intro: PageIntroContent
  crumb?: LinkContent
  guides: readonly ContentsEntry[]
  soon?: readonly ContentsSoon[]
  /** Under the lead guide's line: its byline, or its reading time. */
  meta?: ReactNode
  copy: ContentsCopy
}) {
  const [featured, ...rest] = guides
  // The next few get a picture each across the top; the rest pair up below in two columns, so the
  // tier above takes whatever would leave the list with an odd one out.
  const tier = rest.length % 2 === 1 ? 3 : 2
  const next = rest.slice(0, tier)
  const list = rest.slice(tier)

  return (
    <div className={ui.page}>
      <PageIntro intro={intro} crumb={crumb} />

      {featured && <Featured guide={featured} meta={meta} copy={copy} />}

      <section className={styles.book} aria-labelledby="contents">
        <h2 id="contents" className={ui.srOnly}>
          {copy.contents}
        </h2>
        {next.length > 0 && (
          <ol className={styles.tier}>
            {next.map((guide) => (
              <li key={guide.href}>
                <Link className={styles.card} to={guide.href}>
                  <span className={styles.cardImage}>
                    <img src={guide.image.thumb ?? guide.image.src} alt="" loading="lazy" />
                  </span>
                  <span className={styles.entryText} data-fog-clear>
                    <span className={styles.cardTitle}>{guide.title}</span>
                    <span className={styles.line}>{guide.line}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}

        {list.length > 0 && (
          <ol className={styles.toc}>
            {list.map((guide) => (
              <li key={guide.href}>
                <Link className={styles.entry} to={guide.href}>
                  <img className={styles.thumb} src={guide.image.thumb ?? guide.image.src} alt="" loading="lazy" />
                  <span className={styles.entryText} data-fog-clear>
                    <span className={styles.title}>{guide.title}</span>
                    <span className={styles.line}>{guide.line}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}

        {soon.length > 0 && (
          <div className={styles.soon}>
            <h3 className={styles.soonTitle} data-fog-clear>
              {copy.stillWriting}
            </h3>
            <ul className={styles.soonList}>
              {soon.map((guide) => (
                <li key={guide.title} data-fog-clear>
                  <span className={styles.soonName}>{guide.title}</span>
                  <span className={styles.line}>{guide.line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
