import type { Win } from '../../shared/api.ts'

export interface WinTally {
  wins: number
  hackathons: number
  builders: number
  firsts: number
  /** True when there are no real wins yet, so the numbers come from the sample rows. */
  sample: boolean
}

// "1st Place", "First place overall", "Grand prize": not "Best First-Time Hacker".
const FIRST = /\b(1st|first)[ -]place\b|\bgrand prize\b/i

/**
 * Proto's record so far, from the published wins. Real wins only: sample rows count just while
 * there are no real ones, so the site never shows made-up numbers as if they were true.
 */
export function tallyWins(published: readonly Win[]): WinTally {
  const real = published.filter((win) => !win.placeholder)
  const sample = real.length === 0
  const counted = sample ? published : real

  const hackathons = new Set(
    counted.filter((win) => win.kind === 'Hackathon').map((win) => win.event.trim().toLowerCase()),
  )
  // A builder who placed twice counts once. Sample teams are all "Sample Student", so for samples
  // every seat counts, which keeps the preview from reading "1 builder".
  // Two spellings of a name that link to one account are one builder, under the first.
  const builders = new Set<string>()
  const nameOf = new Map<string, string>()
  counted.forEach((win, index) =>
    win.team.forEach((person, seat) => {
      const name = person.name.trim().toLowerCase()
      const account = person.href?.trim().toLowerCase().replace(/\/+$/, '')
      if (account && !nameOf.has(account)) nameOf.set(account, name)
      builders.add(sample ? `${index}:${seat}` : ((account && nameOf.get(account)) ?? name))
    }),
  )

  return {
    wins: counted.length,
    hackathons: hackathons.size,
    builders: builders.size,
    firsts: counted.filter((win) => FIRST.test(win.placement)).length,
    sample: sample && counted.length > 0,
  }
}

/** The wall's rows, in turn. */
const ROWS = [2, 3, 4]

/** Wins set in rows of two, three and four, sharing them out so that no row is left with one. */
export function wallRows<T>(wins: readonly T[]): T[][] {
  const rows: T[][] = []
  for (let at = 0; at < wins.length; ) {
    const left = wins.length - at
    const size = ROWS[rows.length % ROWS.length]!
    const take = left - size === 1 ? (size < 4 ? size + 1 : size - 1) : size
    rows.push(wins.slice(at, at + take))
    at += take
  }
  return rows
}
