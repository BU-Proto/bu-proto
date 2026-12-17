import { useEffect, useState } from 'react'
import styles from '../../pages/Guide.module.css'

// Where the contents sits beside the text. Narrower, it sits above it, folded, so the first
// screen is the guide and not a list of headings. Matches the breakpoint in Guide.module.css.
const WIDE = '(min-width: 861px)'

function useContentsOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.matchMedia(WIDE).matches)
  useEffect(() => {
    const query = window.matchMedia(WIDE)
    const onChange = () => {
      if (query.matches) setOpen(true)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return [open, setOpen]
}

/** The section in view, for the contents. Picks the last heading above a line a third of the
 * way down the screen, which is where the eye is while reading. */
function useActiveSection(ids: readonly string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(undefined)
  const key = ids.join(' ')
  useEffect(() => {
    const targets = key
      .split(' ')
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (targets.length === 0) return
    // One measure per frame however fast the scroll events come.
    const pending = { frame: 0 }
    const update = () => {
      pending.frame = 0
      const line = window.innerHeight / 3
      let current: string | undefined
      for (const el of targets) {
        if (el.getBoundingClientRect().top <= line) current = el.id
      }
      setActive(current)
    }
    const onScroll = () => {
      if (!pending.frame) pending.frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (pending.frame) cancelAnimationFrame(pending.frame)
    }
  }, [key])
  return active
}

/**
 * The contents beside a guide's text: its sections, with the one on the screen marked. On a narrow
 * screen it sits above the text as a fold. The page gives each section the id it lists.
 */
export function GuideContents({ label, count, sections }: { label: string; count: string; sections: readonly { id: string; title: string }[] }) {
  const active = useActiveSection(sections.map((section) => section.id))
  const [open, setOpen] = useContentsOpen()
  return (
    <nav className={styles.contents} aria-labelledby="contents">
      <details className={styles.contentsFold} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className={styles.contentsSummary} data-fog-clear>
          <h2 id="contents" className={styles.contentsTitle}>
            {label}
          </h2>
          <span className={styles.contentsCount}>{count}</span>
        </summary>
        <ol className={styles.contentsList}>
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} aria-current={active === section.id ? 'true' : undefined} data-fog-clear>
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </details>
    </nav>
  )
}
