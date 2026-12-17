import { useLayoutEffect, useRef, useState } from 'react'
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
    id: 'startups',
    ...PLAYBOOKS_COPY.startups,
    href: BUSINESS_PLAYBOOK_HREF,
    image: BUSINESS_GUIDES[0]!.image,
    guides: BUSINESS_GUIDES.map((guide) => ({ title: guide.title, href: businessGuidePath(guide) })),
    soon: 0,
  },
]

/** The fewest guides a playbook lists, however short its photo, and the most where it has no photo beside it. */
const FEWEST = 3
const STACKED = 5

/**
 * One playbook on the shelf: its lead photo beside its name, what it covers and its first guides.
 * The text is as tall as the photo: it lists as many guides as fit between its line and its button,
 * and says how many more the playbook holds.
 */
function PlaybookShelf({ shelf, index }: { shelf: Shelf; index: number }) {
  const coverRef = useRef<HTMLAnchorElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const total = shelf.guides.length
  const [shown, setShown] = useState(Math.min(total, STACKED))

  useLayoutEffect(() => {
    const cover = coverRef.current
    const text = textRef.current
    const list = listRef.current
    const foot = footRef.current
    if (!cover || !text || !list || !foot) return
    const rows = Array.from(list.children) as HTMLElement[]
    const fit = () => {
      const coverBox = cover.getBoundingClientRect()
      const textBox = text.getBoundingClientRect()
      let count = Math.min(total, STACKED)
      // Side by side (the photo and the text start level): every guide laid out for a moment, to
      // read where each one ends, then as many as end above the button's place at the photo's foot.
      const beside = Math.abs(coverBox.top - textBox.top) < 2 && (coverBox.right <= textBox.left + 1 || coverBox.left >= textBox.right - 1)
      if (beside) {
        for (const row of rows) row.hidden = false
        const listTop = list.getBoundingClientRect().top
        const room = coverBox.bottom - foot.offsetHeight - parseFloat(getComputedStyle(text).rowGap || '0') - listTop
        count = 0
        for (const row of rows) {
          if (row.getBoundingClientRect().bottom - listTop > room + 0.5) break
          count++
        }
        count = Math.max(Math.min(total, FEWEST), count)
      }
      rows.forEach((row, at) => (row.hidden = at >= count))
      setShown(count)
    }
    fit()
    const sizes = new ResizeObserver(fit)
    sizes.observe(cover)
    sizes.observe(text)
    return () => sizes.disconnect()
  }, [total])

  const more = total - shown
  return (
    <section id={shelf.id} className={styles.shelf} aria-labelledby={`${shelf.id}-title`}>
      <Link ref={coverRef} className={styles.cover} to={shelf.href} tabIndex={-1} aria-hidden="true">
        <img src={shelf.image.src} alt="" loading={index === 0 ? undefined : 'lazy'} />
      </Link>

      <div ref={textRef} className={styles.text}>
        <div className={styles.head}>
          <h2 id={`${shelf.id}-title`} className={styles.title} data-fog-clear>
            <Link to={shelf.href}>{shelf.title}</Link>
          </h2>
          <p className={styles.line} data-fog-clear>
            {shelf.line}
          </p>
        </div>

        <ol ref={listRef} className={styles.guides} aria-label={PLAYBOOKS_COPY.contents}>
          {shelf.guides.map((guide, guideIndex) => (
            <li key={guide.href} hidden={guideIndex >= shown}>
              <Link className={styles.guide} to={guide.href}>
                <span className={styles.guideNumber} aria-hidden="true">
                  {String(guideIndex + 1).padStart(2, '0')}
                </span>
                <span className={styles.guideTitle}>{guide.title}</span>
              </Link>
            </li>
          ))}
        </ol>

        <div ref={footRef} className={styles.foot}>
          <Link className={`${ui.primary} ${styles.open}`} to={shelf.href} data-fog-clear="box">
            {shelf.open}
          </Link>
          {more > 0 && (
            <Link className={styles.more} to={shelf.href} data-fog-clear>
              {PLAYBOOKS_COPY.more(more, shelf.soon > 0)}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * The playbooks shelf, /playbooks: a short intro, then each playbook as its own section, so you
 * can open the playbook or jump straight to one of its first guides.
 */
export function Playbooks() {
  return (
    <div className={ui.page}>
      <PageIntro intro={PLAYBOOKS_INTRO} />

      {SHELVES.map((shelf, index) => (
        <PlaybookShelf key={shelf.id} shelf={shelf} index={index} />
      ))}
    </div>
  )
}
