import type { ReactNode } from 'react'
import { useLoaderData } from 'react-router'
import type { Hackathon, Win } from '../../shared/api'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { CHAPTER_NOW, CHAPTERS, COMPETE_INTRO, type Chapter } from '../content/compete'
import { STATUS } from '../content/grants'
import { formatDay } from '../lib/dates'
import { upcomingHackathons } from '../lib/hackathons'
import { tallyWins } from '../lib/wins'
import { TravelFund } from './Grants'
import { HackathonList } from './Hackathons'
import { WinsRecord } from './Wins'
import styles from './Compete.module.css'

export interface CompeteData {
  hackathons: Hackathon[]
  wins: Win[]
}

/** One chapter: its number and step in its colour, the title, the lede, then what it holds. */
function ChapterSection({ chapter, index, extra, children }: { chapter: Chapter; index: number; extra?: ReactNode; children: ReactNode }) {
  return (
    <section id={chapter.id} className={styles.chapter} aria-labelledby={`${chapter.id}-title`} data-hue={chapter.hue}>
      <header className={styles.head}>
        <p className={styles.step} data-fog-clear>
          <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span> {chapter.step}
        </p>
        <h2 id={`${chapter.id}-title`} className={styles.title} data-fog-clear>
          {chapter.title}
        </h2>
        <p className={styles.lede} data-fog-clear>
          {chapter.lede}
        </p>
        {extra}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  )
}

/**
 * Hackathons, the travel fund and the wins on one page, in the order you'd live them: go, get
 * there, win. A contents row under the intro says where each stands right now and jumps to it.
 */
export function Compete() {
  const { hackathons, wins } = useLoaderData<CompeteData>()
  const next = upcomingHackathons(hackathons)[0]
  const now: Record<Chapter['id'], string> = {
    hackathons: next ? CHAPTER_NOW.next(next.name, formatDay(next.starts)) : CHAPTER_NOW.noTrips,
    'travel-fund': CHAPTER_NOW.fund,
    wins: CHAPTER_NOW.wins(tallyWins(wins).wins),
  }
  const [go, getThere, win] = CHAPTERS

  return (
    <div className={ui.page}>
      <PageIntro intro={COMPETE_INTRO} />

      <nav className={styles.contents} aria-label={CHAPTER_NOW.label} data-fog-clear="box">
        <ol className={styles.contentsList}>
          {CHAPTERS.map((chapter, index) => (
            <li key={chapter.id} data-hue={chapter.hue}>
              <a className={styles.contentsLink} href={`#${chapter.id}`}>
                <span className={styles.contentsStep}>
                  <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span> {chapter.step}
                </span>
                <span className={styles.contentsNow}>{now[chapter.id]}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <ChapterSection chapter={go} index={0}>
        <HackathonList hackathons={hackathons} />
      </ChapterSection>

      <ChapterSection
        chapter={getThere}
        index={1}
        extra={
          // Said before anything else in the chapter: there is no money yet.
          <p className={styles.status} data-fog-clear>
            <strong className={styles.statusWord}>{STATUS.word}</strong> {STATUS.text}{' '}
            <a className={ui.textLink} href="#interest">
              {STATUS.link}
            </a>
          </p>
        }
      >
        <TravelFund />
      </ChapterSection>

      <ChapterSection chapter={win} index={2}>
        <WinsRecord wins={wins} />
      </ChapterSection>
    </div>
  )
}
