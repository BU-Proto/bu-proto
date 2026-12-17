import { useLoaderData } from 'react-router'
import { accoladeOf, prizeOf } from '../components/accolade'
import { CoverOpener, CoverPage } from '../components/CoverOpener'
import {
  AsideSection,
  DetailGallery,
  DetailLoadError,
  DetailNav,
  DetailTitle,
  PeopleList,
  Prose,
  WriteUp,
  WriteUpSection,
} from '../components/DetailPage'
import ui from '../components/ui.module.css'
import { BRAND } from '../content/site'
import { WIN_DETAIL, WIN_NOT_FOUND } from '../content/wins'
import type { WinPageData } from '../lib/content'
import { formatMonth } from '../lib/dates'
import { filled, neighboursOf } from '../lib/detail'
import styles from './WinDetail.module.css'
import { winPath } from '../lib/paths'

/** A win's project page: the cover, then the write-up, the team, the stack and the photos. */
export function WinDetail() {
  const { win, wins } = useLoaderData<WinPageData>()
  const { previous, next } = neighboursOf(wins, win.id)

  // BU teammates first, then everyone else in the team's own order (the sort is stable).
  const team = [...(win.team ?? [])].sort((a, b) => Number(Boolean(b.bu)) - Number(Boolean(a.bu)))
  const stack = win.stack ?? []
  const hasAside = team.length > 0 || stack.length > 0 || filled(win.funding)
  const { hackathon, note } = accoladeOf(win)

  return (
    <CoverPage column>
      <title>{`${win.project} · ${BRAND.fullName}`}</title>

      <CoverOpener key={win.id} photo={win.photo} alt={`${win.project} at ${hackathon}`}>
        <div className={styles.opener}>
          <p className={`${ui.sectionTitle} ${styles.prize}`} data-hue="rose" data-fog-clear>
            {prizeOf(win)}
            {note && <span>{note}</span>}
          </p>
          <DetailTitle sample={win.placeholder}>{win.project}</DetailTitle>
          {filled(win.blurb) && (
            <p className={`${ui.introLede} ${styles.blurb}`} data-fog-clear>
              {win.blurb}
            </p>
          )}
          <p className={styles.where} data-fog-clear>
            {win.event}
            {win.date && `, ${formatMonth(win.date)}`}
          </p>
          {(win.github || win.devpost) && (
            <div className={styles.actions}>
              {win.devpost && (
                <a className={ui.primary} href={win.devpost} target="_blank" rel="noopener noreferrer" data-fog-clear="box">
                  {WIN_DETAIL.devpost} <span aria-hidden="true">↗</span>
                </a>
              )}
              {win.github && (
                <a className={ui.secondary} href={win.github} target="_blank" rel="noopener noreferrer" data-fog-clear="box">
                  {WIN_DETAIL.github} <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          )}
        </div>
      </CoverOpener>

      <WriteUp
        main={
          (filled(win.description) || filled(win.nextSteps)) && (
            <>
              {filled(win.description) && (
                <WriteUpSection id="built" title={WIN_DETAIL.built}>
                  <Prose text={win.description} />
                </WriteUpSection>
              )}
              {/* The story's last chapter, inside the same sheet rather than a box of its own. */}
              {filled(win.nextSteps) && (
                <WriteUpSection id="next-steps" title={WIN_DETAIL.nextSteps}>
                  <Prose text={win.nextSteps} />
                </WriteUpSection>
              )}
            </>
          )
        }
        aside={
          hasAside && (
            <>
              {team.length > 0 && (
                <AsideSection id="team" title={WIN_DETAIL.team}>
                  <PeopleList people={team} />
                </AsideSection>
              )}

              {stack.length > 0 && (
                <AsideSection id="stack" title={WIN_DETAIL.stack}>
                  <ul className={styles.stack}>
                    {stack.map((tech, i) => (
                      <li key={`${tech}-${i}`} data-fog-clear>
                        {tech}
                      </li>
                    ))}
                  </ul>
                </AsideSection>
              )}

              {filled(win.funding) && (
                <AsideSection id="funding" title={WIN_DETAIL.funding}>
                  <p className={styles.funding} data-fog-clear>
                    {win.funding}
                  </p>
                </AsideSection>
              )}
            </>
          )
        }
      />

      <DetailGallery title={WIN_DETAIL.gallery} images={win.gallery ?? []} label={win.project} />

      <DetailNav
        label="More wins"
        large
        previousLabel={WIN_DETAIL.previous}
        nextLabel={WIN_DETAIL.next}
        previous={previous && { to: winPath(previous), name: previous.project, meta: prizeOf(previous) }}
        next={next && { to: winPath(next), name: next.project, meta: prizeOf(next) }}
        all={{ to: '/compete/wins', label: WIN_DETAIL.allWins }}
      />
    </CoverPage>
  )
}

/** The route's ErrorBoundary: a win that isn't there gets a way back; anything else is LoadError. */
export function WinLoadError() {
  return <DetailLoadError copy={WIN_NOT_FOUND} to="/compete/wins" />
}
