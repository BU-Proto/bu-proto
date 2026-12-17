import type { Win } from '../../shared/api'
import { WIN_TALLY } from '../content/wins'
import { tallyWins } from '../lib/wins'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './WinTally.module.css'

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

/** The running record in one sentence: "12 wins at 9 hackathons, by 31 builders." Nothing until there's a win to count. */
export function WinTally({ wins }: { wins: readonly Win[] }) {
  const tally = tallyWins(wins)
  if (tally.wins === 0) return null

  return (
    <section className={styles.tally} aria-label={WIN_TALLY.label}>
      <p className={styles.line}>
        <b data-hue="rose">{tally.wins}</b> {plural(tally.wins, 'win', 'wins')} at <b data-hue="iris">{tally.hackathons}</b>{' '}
        {plural(tally.hackathons, 'hackathon', 'hackathons')}, by {tally.builders} {plural(tally.builders, 'builder', 'builders')}.
      </p>
      <p className={ui.small}>
        {tally.firsts > 0 && `${tally.firsts} of them first place. `}
        {WIN_TALLY.note}
        <SampleTag show={tally.sample} />
      </p>
    </section>
  )
}
