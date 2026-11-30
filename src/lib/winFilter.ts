import type { WinKind } from '../../shared/constants.ts'
import { WIN_FILTERS } from '../content/wins.ts'

/** The wins a `?kind=` value asks for. An unknown value, or none, shows every win. */
export function filterWins<T extends { kind: WinKind }>(wins: readonly T[], param: string | null): T[] {
  const kinds = WIN_FILTERS.find((filter) => filter.param !== null && filter.param === param)?.kinds
  return kinds ? wins.filter((win) => kinds.includes(win.kind)) : [...wins]
}
