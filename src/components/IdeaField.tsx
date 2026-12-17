import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { IDEA_MAX, tidyIdea } from '../lib/idea'
import styles from './IdeaField.module.css'

/** Ms a letter takes to type and to take back, an example stands for, and the first waits. */
const TYPE = 46
const TAKE_BACK = 16
const STAND = 2300
const FIRST = 500

interface IdeaFieldProps {
  ref?: Ref<HTMLDivElement>
  value: string
  onChange: (idea: string) => void
  /** Ideas that type themselves in and out while nothing has been typed. */
  examples: readonly string[]
  /** What stands there once it has settled into the sum with nothing typed. */
  rest: string
  /** Whether it has settled into the sum, and whether its line of the sum is in full ink. */
  settled?: boolean
  lit?: boolean
  /** The sum has gone on from it: its line there is the way back to it, so the field lets a press through to that. */
  passed?: boolean
  /** Nothing moves: the first example, standing. */
  still?: boolean
  /** How large to set a text, as a share of a line of the sum (lib/idea's fitIdea, in the room the page has). */
  fit: (text: string) => number
  /** Enter, which a line of text has no other use for: on to what comes after. */
  onDone: () => void
  labelledBy: string
  describedBy: string
}

/**
 * The one thing the landing asks: a line to type an idea into, set as large as the sum it becomes
 * the first line of. It never asks for the focus. Until something is typed, examples type
 * themselves in and out where it would go; settled into the sum with nothing typed, the example is
 * taken back and the sum's own words typed in its place. With the focus in it an example stands
 * still, so there's one caret on the screen, the reader's.
 */
export function IdeaField({ ref, value, onChange, examples, rest, settled = false, lit = false, passed = false, still = false, fit, onDone, labelledBy, describedBy }: IdeaFieldProps) {
  const own = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const [shown, setShown] = useState({ text: still ? examples[0]! : '', of: examples[0]! })
  const typing = useRef({ text: '', example: 0 })
  const empty = value === ''
  const idle = still || !empty

  useEffect(() => {
    const field = own.current
    if (idle || !field) return
    const now = typing.current
    const run = { timer: 0, seen: false }
    const step = () => {
      run.timer = 0
      if (!run.seen) return
      // Typing over an example that's still coming would be a race: it's there, whole, at once.
      const want = settled ? rest : examples[now.example]!
      if (focused && !settled) now.text = want
      let wait = TYPE
      if (now.text === want) {
        setShown({ text: want, of: want })
        if (settled || focused) return
        wait = STAND
        now.example = (now.example + 1) % examples.length
      } else if (want.startsWith(now.text)) {
        now.text = want.slice(0, now.text.length + 1)
        setShown({ text: now.text, of: want })
      } else {
        now.text = now.text.slice(0, settled ? -2 : -1)
        setShown((was) => ({ text: now.text, of: was.of }))
        wait = TAKE_BACK
      }
      run.timer = window.setTimeout(step, wait)
    }
    // Only while it's on the screen.
    const sight = new IntersectionObserver(([entry]) => {
      run.seen = entry?.isIntersecting ?? false
      if (run.seen && !run.timer) run.timer = window.setTimeout(step, now.text ? TAKE_BACK : FIRST)
    })
    sight.observe(field)
    return () => {
      sight.disconnect()
      window.clearTimeout(run.timer)
    }
  }, [idle, settled, focused, examples, rest])

  const standing = still ? { text: examples[0]!, of: examples[0]! } : shown
  return (
    <div
      ref={(node) => {
        own.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      className={styles.field}
      data-typed={!empty || undefined}
      data-settled={settled || undefined}
      data-lit={lit || undefined}
      data-passed={passed || undefined}
      style={{ '--fit': fit(empty ? standing.of : value) } as CSSProperties}
    >
      <span className={styles.words} aria-hidden="true">
        {empty ? standing.text : `${value}​`}
        {empty && !still && <span className={styles.caret} />}
      </span>
      <textarea
        className={styles.input}
        rows={1}
        tabIndex={passed ? -1 : undefined}
        value={value}
        maxLength={IDEA_MAX}
        enterKeyHint="go"
        autoComplete="off"
        spellCheck={false}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onChange={(event) => onChange(tidyIdea(event.target.value))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.blur()
          onDone()
        }}
      />
      <span className={styles.rule} aria-hidden="true" />
    </div>
  )
}
