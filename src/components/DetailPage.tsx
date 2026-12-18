// The pieces the detail pages are built from (/wins/:id, /events/:id), so they read as one family;
// a win and a guide open on a cover (CoverOpener), an event lays out its own opening: the write-up and its
// side column, the photos, the previous / next bar and the not-found state.

import type { ReactNode } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { BRAND } from '../content/site'
import { ApiError } from '../lib/api'
import { parseEventProse, type ProseBlock } from '../lib/eventProse'
import { BuMark } from './BuMark'
import { Gallery } from './Gallery'
import { LoadError } from './RouteStates'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './DetailPage.module.css'

export function DetailPage({ children }: { children: ReactNode }) {
  return <article className={`${ui.page} ${ui.column} ${styles.page}`}>{children}</article>
}

export function DetailTitle({ children, sample }: { children: ReactNode; sample: boolean }) {
  return (
    <h1 className={ui.introTitle} data-fog-clear>
      {children}
      <SampleTag show={sample} />
    </h1>
  )
}

/** Bold and links dropped on import leave a space before the punctuation that followed them. */
const tidy = (text: string) => text.replace(/ +([,.;:!?])(?=\s|$)/g, '$1')

/**
 * A short line on its own with no full stop, inside a part: a smaller heading for what follows it
 * ("01. Our starting point", "What we're proud of and what we learned").
 */
const isLabel = (text: string) => !text.includes('\n') && text.length <= 64 && !/[.!?:;,…]$/.test(text) && !text.startsWith('$')

/** A formula pasted as LaTeX between `$$` marks: set apart as one, without the marks. */
const FORMULA = /^\$\$([\s\S]+)\$\$$/

/**
 * A write-up as it was pasted (a Devpost page, mostly), set the way a guide's article is: its own
 * headings ("Inspiration", "How we built it") over what they head, lists as lists, facts as
 * facts, straight on the ground. The same reading of plain text an event's page uses.
 */
export function Prose({ text }: { text: string }) {
  const { sections } = parseEventProse(text)
  return (
    <div className={styles.prose}>
      {sections.map((section, index) => (
        <div key={index} className={styles.part}>
          {section.heading && (
            <h3 className={ui.name} data-fog-clear>
              {section.heading}
            </h3>
          )}
          <ProseBlocks blocks={section.blocks} />
        </div>
      ))}
    </div>
  )
}

/** One part of a write-up, under whatever heading it has. */
export function ProseBlocks({ blocks }: { blocks: readonly ProseBlock[] }) {
  return blocks.map((block, index) =>
    block.kind === 'paragraph' && isLabel(block.text.trim()) && index < blocks.length - 1 ? (
      <h4 key={index} className={styles.partLabel} data-fog-clear>
        {block.text.trim()}
      </h4>
    ) : (
      <ProseBlockView key={index} block={block} />
    ),
  )
}

function ProseBlockView({ block }: { block: ProseBlock }) {
  if (block.kind === 'paragraph') {
    const formula = FORMULA.exec(block.text.trim())
    return formula ? (
      <p className={styles.formula}>{formula[1].trim()}</p>
    ) : (
      <p data-fog-clear>{tidy(block.text)}</p>
    )
  }

  if (block.kind === 'list') {
    return (
      <ul className={styles.proseList}>
        {block.items.map((item, index) => (
          <li key={index} data-fog-clear>
            {tidy(item)}
          </li>
        ))}
      </ul>
    )
  }

  if (block.kind === 'facts') {
    return (
      <dl className={styles.proseFacts}>
        {block.rows.map((row, index) => (
          <div key={index}>
            <dt>{row.key}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    )
  }

  return (
    <ul className={styles.speakers} role="list">
      {block.people.map((person, index) => (
        <li key={index} data-fog-clear>
          {person.name}
          {person.role && <span>{person.role}</span>}
        </li>
      ))}
    </ul>
  )
}

/** Parts told apart by a hairline, each with its heading at the left and what it says at the right (an event's page). */
export function DetailRows({ children }: { children: ReactNode }) {
  return <div className={styles.rows}>{children}</div>
}

export function DetailRow({ id, title, children }: { id: string; title?: string | null; children: ReactNode }) {
  return (
    <section className={styles.rowPart} aria-labelledby={title ? id : undefined}>
      {title && (
        <h2 id={id} className={ui.name} data-fog-clear>
          {title}
        </h2>
      )}
      <div className={`${styles.prose} ${styles.part}`}>{children}</div>
    </section>
  )
}

/**
 * The write-up: the main column (`main`) and the side column (`aside`) beside it, both straight on
 * the ground. The side column is pinned while the text scrolls. Either may be empty; with only
 * one, it takes the full width.
 */
export function WriteUp({ main, aside }: { main?: ReactNode; aside?: ReactNode }) {
  if (!main && !aside) return null
  return (
    <div className={styles.sheet}>
      {main && <div className={styles.main}>{main}</div>}
      {aside && <aside className={styles.aside}>{aside}</aside>}
    </div>
  )
}

/** A titled part of the write-up's main column. */
export function WriteUpSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={ui.sectionTitle} data-fog-clear>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A titled part of the side column. */
export function AsideSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={styles.asideTitle} data-fog-clear>
        {title}
      </h2>
      {children}
    </section>
  )
}

export interface Person {
  name: string
  href: string | null
  /** From BU: gets the BU mark after the name. Older rows don't have it. */
  bu?: boolean
}

/** A list of names, each linking out when there's somewhere to go. */
export function PeopleList({ people }: { people: readonly Person[] }) {
  return (
    <ul className={styles.people}>
      {people.map((person, i) => (
        <li key={`${person.name}-${i}`}>
          {person.href ? <OutLink href={person.href}>{person.name}</OutLink> : <span data-fog-clear>{person.name}</span>}
          {person.bu && <BuMark />}
        </li>
      ))}
    </ul>
  )
}

/** A link out of the site, set like a name with a small arrow after it. */
export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={styles.person} href={href} target="_blank" rel="noopener noreferrer" data-fog-clear>
      {children}
      <span className={styles.arrow} aria-hidden="true">
        ↗
      </span>
    </a>
  )
}

export function DetailGallery({ title, images, label }: { title: string; images: readonly string[]; label: string }) {
  if (images.length === 0) return null
  return (
    <section className={styles.gallery} aria-labelledby="gallery">
      <h2 id="gallery" className={ui.sectionTitle} data-fog-clear>
        {title}
      </h2>
      <Gallery images={images} label={label} />
    </section>
  )
}

export interface Neighbour {
  to: string
  name: string
  meta: string
}

interface DetailNavProps {
  label: string
  previous?: Neighbour
  next?: Neighbour
  previousLabel: string
  nextLabel: string
  all: { to: string; label: string }
  /** The names set large, for names of a word or two (wins). An event's runs to a sentence. */
  large?: boolean
}

/** The bar at the foot of the page: the one before, the way back to the list, the one after. */
export function DetailNav({ label, previous, next, previousLabel, nextLabel, all, large }: DetailNavProps) {
  return (
    <nav className={styles.neighbours} data-large={large ? '' : undefined} aria-label={label}>
      {previous ? <NeighbourLink item={previous} label={previousLabel} direction="previous" /> : <span />}
      <Link className={`${ui.textLink} ${styles.all}`} to={all.to} data-fog-clear>
        {all.label}
      </Link>
      {next ? <NeighbourLink item={next} label={nextLabel} direction="next" /> : <span />}
    </nav>
  )
}

function NeighbourLink({ item, label, direction }: { item: Neighbour; label: string; direction: 'previous' | 'next' }) {
  return (
    <Link className={`${styles.neighbour} ${direction === 'next' ? styles.toNext : ''}`} to={item.to} data-fog-clear>
      <span className={styles.neighbourLabel}>
        {direction === 'previous' && <span aria-hidden="true">← </span>}
        {label}
        {direction === 'next' && <span aria-hidden="true"> →</span>}
      </span>
      <span className={`${ui.name} ${styles.neighbourName}`}>{item.name}</span>
      <span className={styles.neighbourMeta}>{item.meta}</span>
    </Link>
  )
}

export interface NotFoundCopy {
  title: string
  text: string
  back: string
}

/** A detail route's ErrorBoundary: a missing or unpublished row gets a way back; anything else is LoadError. */
export function DetailLoadError({ copy, to }: { copy: NotFoundCopy; to: string }) {
  const error = useRouteError()
  const missing = (error instanceof ApiError && error.status === 404) || (isRouteErrorResponse(error) && error.status === 404)
  if (!missing) return <LoadError />

  return (
    <div className={ui.page}>
      <title>{`${copy.title} · ${BRAND.fullName}`}</title>
      <section className={styles.missing}>
        <h1 className={ui.introTitle} data-fog-clear>
          {copy.title}
        </h1>
        <p className={ui.introLede} data-fog-clear>
          {copy.text}
        </p>
        <Link className={ui.primary} to={to} data-fog-clear="box">
          {copy.back}
        </Link>
      </section>
    </div>
  )
}
