import { Fragment } from 'react'
import { Link, useParams } from 'react-router'
import { CoverOpener, CoverPage } from '../components/CoverOpener'
import { GuideContents } from '../components/guide/GuideContents'
import { type ContentsEntry, PlaybookContents } from '../components/PlaybookContents'
import ui from '../components/ui.module.css'
import { BUSINESS_GUIDES, BUSINESS_PLAYBOOK, BUSINESS_PLAYBOOK_HREF, businessGuidePath, type BusinessGuide as GuideEntry, type GuideBlock } from '../content/businessGuides'
import { PLAYBOOKS_CRUMB } from '../content/playbooks'
import { BRAND } from '../content/site'
import { NotFound } from './NotFound'
import guideStyles from './Guide.module.css'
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
  contents: BUSINESS_PLAYBOOK.contents,
}

function Meta({ guide }: { guide: GuideEntry }) {
  return (
    <p className={styles.byline} data-fog-clear>
      {BUSINESS_PLAYBOOK.byline}, {BUSINESS_PLAYBOOK.minutes(guide.minutes)}
    </p>
  )
}

/**
 * The startup playbook, /playbooks/startups: laid out as the hackathon playbook is, the first
 * guide large with its photo and the rest as a row of pictures.
 */
export function BusinessPlaybook() {
  const lead = BUSINESS_GUIDES[0]
  return <PlaybookContents intro={BUSINESS_PLAYBOOK.intro} crumb={PLAYBOOKS_CRUMB} guides={ENTRIES} meta={lead && <Meta guide={lead} />} copy={COPY} />
}

function Block({ block }: { block: GuideBlock }) {
  if ('p' in block)
    return (
      <p className={guideStyles.para} data-fog-clear>
        {block.p}
      </p>
    )
  return (
    <ul className={guideStyles.list}>
      {block.list.map((item) => (
        <li key={item} data-fog-clear>
          {item}
        </li>
      ))}
    </ul>
  )
}

/** A section's place on the page, from its heading: what the contents beside the text jumps to. */
const sectionId = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const AT_PROTO = 'at-proto'

/** The end of a guide leads on to the next one, as a hackathon guide's does; the last leads back to the first. */
function UpNext({ index }: { index: number }) {
  const last = index === BUSINESS_GUIDES.length - 1
  const next = BUSINESS_GUIDES[last ? 0 : index + 1]
  const previous = BUSINESS_GUIDES[index - 1]
  if (!next || next.slug === BUSINESS_GUIDES[index]?.slug) return null
  return (
    <section className={guideStyles.upNext} aria-labelledby="up-next">
      <Link className={`${ui.panelDeep} ${guideStyles.nextCard}`} to={businessGuidePath(next)}>
        <span className={guideStyles.nextImage}>
          <img src={next.image.src} alt="" loading="lazy" decoding="async" />
        </span>
        <span className={guideStyles.nextText} data-fog-clear>
          <span id="up-next" className={guideStyles.nextLabel}>
            {last ? BUSINESS_PLAYBOOK.backToStart : BUSINESS_PLAYBOOK.upNext}
          </span>
          <span className={guideStyles.nextTitle}>{next.title}</span>
          <span className={guideStyles.nextLine}>{next.summary}</span>
          <span className={guideStyles.nextMeta}>{BUSINESS_PLAYBOOK.minutes(next.minutes)}</span>
          <span className={`${ui.primary} ${guideStyles.nextButton}`}>{BUSINESS_PLAYBOOK.readNext}</span>
        </span>
      </Link>
      <nav className={guideStyles.moreGuides} aria-label={BUSINESS_PLAYBOOK.navLabel}>
        {previous ? (
          <Link className={guideStyles.moreLink} to={businessGuidePath(previous)} data-fog-clear>
            <span aria-hidden="true">← </span>
            {BUSINESS_PLAYBOOK.previous}: {previous.title}
          </Link>
        ) : (
          <span />
        )}
        <Link className={guideStyles.moreLink} to={BUSINESS_PLAYBOOK_HREF} data-fog-clear>
          {BUSINESS_PLAYBOOK.all}
        </Link>
      </nav>
    </section>
  )
}

/**
 * One guide, /playbooks/startups/:slug, set as a hackathon guide is: its photo as a cover with the
 * title at its foot, then the contents beside the text, where to take it at Proto, and the next
 * guide. An unknown slug is a 404.
 */
export function BusinessGuide() {
  const { slug = '' } = useParams()
  const index = BUSINESS_GUIDES.findIndex((guide) => guide.slug === slug)
  const guide = BUSINESS_GUIDES[index]
  if (!guide) return <NotFound />
  const { image } = guide

  return (
    <CoverPage column>
      <title>{`${guide.title} · ${BRAND.fullName}`}</title>
      <CoverOpener key={guide.slug} photo={image.src} alt={image.alt}>
        <p className={guideStyles.kicker} data-fog-clear>
          <Link to={BUSINESS_PLAYBOOK_HREF}>{BUSINESS_PLAYBOOK.intro.title}</Link>
          <span className={guideStyles.kickerCount}>{BUSINESS_PLAYBOOK.guideOf(index + 1, BUSINESS_GUIDES.length)}</span>
        </p>
        <h1 id="guide-title" className={guideStyles.title} data-fog-clear>
          {guide.title}
        </h1>
        <p className={guideStyles.lede} data-fog-clear>
          {guide.summary}
        </p>
        <div className={guideStyles.byline}>
          <Meta guide={guide} />
        </div>
        {'author' in image.credit && (
          <p className={guideStyles.leadCredit} data-fog-clear>
            {BUSINESS_PLAYBOOK.photoBy} {image.credit.author},{' '}
            <a href={image.credit.source} target="_blank" rel="noopener noreferrer">
              {image.credit.license} {BUSINESS_PLAYBOOK.viaCommons}
            </a>
          </p>
        )}
      </CoverOpener>

      <div className={guideStyles.layout}>
        <GuideContents
          label={BUSINESS_PLAYBOOK.onThisPage}
          count={BUSINESS_PLAYBOOK.sections(guide.sections.length)}
          sections={[...guide.sections.map((section) => ({ id: sectionId(section.heading), title: section.heading })), { id: AT_PROTO, title: BUSINESS_PLAYBOOK.atProto }]}
        />

        <article className={`${guideStyles.doc} ${styles.doc}`} aria-labelledby="guide-title">
          {guide.sections.map((section) => {
            const id = sectionId(section.heading)
            return (
              <section key={id} id={id} className={guideStyles.section} aria-labelledby={`${id}-title`}>
                <h2 id={`${id}-title`} className={guideStyles.heading} data-fog-clear>
                  {section.heading}
                </h2>
                {section.blocks.map((block, blockIndex) => (
                  <Block key={blockIndex} block={block} />
                ))}
              </section>
            )
          })}

          <section id={AT_PROTO} className={guideStyles.section} aria-labelledby={`${AT_PROTO}-title`}>
            <h2 id={`${AT_PROTO}-title`} className={guideStyles.heading} data-fog-clear>
              {BUSINESS_PLAYBOOK.atProto}
            </h2>
            <p className={guideStyles.para} data-fog-clear>
              {guide.atProto.text}
            </p>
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
          </section>
        </article>

        <UpNext index={index} />
      </div>
    </CoverPage>
  )
}
