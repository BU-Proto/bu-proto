import { useEffect, useState } from 'react'
import { TRANSITIONS, type Transition } from '../lib/pixelGlobe'
import { chooseTransition, onTransition, pickerShown, transitionNow } from '../lib/transitionChoice'
import styles from './TransitionPicker.module.css'

const KEYS = Object.keys(TRANSITIONS) as Transition[]

/**
 * A small card at the screen's lower right, in the top bar's material, for comparing the ways the
 * landing's first screen turns into the cover (lib/transitionChoice). It shows on the dev server
 * and where the address names a transition, never otherwise. A choice shows at once: scroll back
 * up and through again to see it.
 */
export function TransitionPicker() {
  const [shown] = useState(() => typeof window !== 'undefined' && pickerShown())
  const [current, setCurrent] = useState<Transition>(() => transitionNow())
  useEffect(() => onTransition(setCurrent), [])
  if (!shown) return null
  return (
    <div className={styles.card} role="radiogroup" aria-label="Transition">
      <span className={styles.title}>Transition</span>
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={current === key}
          className={styles.option}
          onClick={() => chooseTransition(key)}
        >
          <span className={styles.key}>{key.toUpperCase()}</span>
          {TRANSITIONS[key]}
        </button>
      ))}
    </div>
  )
}
