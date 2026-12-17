import type { CoverPhoto } from '../content/covers'
import { EVENT_DETAIL } from '../content/events'
import styles from './PhotoCredit.module.css'

/** Who took a photo that isn't ours and on what terms: "Photo by {author}, {licence} via Wikimedia Commons". */
export function PhotoCredit({ credit }: { credit: Pick<CoverPhoto, 'author' | 'license' | 'source'> }) {
  return (
    <span className={styles.credit}>
      {EVENT_DETAIL.photoBy} {credit.author},{' '}
      <a href={credit.source} target="_blank" rel="noopener noreferrer">
        {credit.license} {EVENT_DETAIL.viaCommons}
      </a>
    </span>
  )
}
