import { useState, type ReactNode } from 'react'
import styles from './CoverOpener.module.css'

/** The page a cover opens: a guide's, a win's. `column` keeps it to the column in the middle (ui.column). */
export function CoverPage({ column = false, children }: { column?: boolean; children: ReactNode }) {
  return (
    <article className={styles.page} data-column={column ? '' : undefined}>
      {children}
    </article>
  )
}

/**
 * The first screen of a page about one thing: its photo edge to edge, up under the top bar, and its
 * title at the foot of it. With no photo, or one that can't be had, the title stands on the field.
 */
export function CoverOpener({ photo, alt, children }: { photo: string | null | undefined; alt: string; children: ReactNode }) {
  const [gone, setGone] = useState<string | null>(null)
  const shown = photo && gone !== photo
  return (
    <header className={styles.opener} data-pictured={shown ? '' : undefined} data-ground-after={shown ? undefined : ''}>
      {shown && (
        <div className={styles.cover}>
          <img src={photo} alt={alt} decoding="async" fetchPriority="high" onError={() => setGone(photo)} />
        </div>
      )}
      <div className={styles.text}>{children}</div>
    </header>
  )
}
