import { Fragment, type ReactNode } from 'react'
import type { BoardPerson, BoardSeat } from '../../shared/api'
import { leaders } from '../lib/roles'
import { SampleTag } from './SampleTag'
import styles from './AboutTeam.module.css'

/**
 * The component's own words: how the sentence opens and is joined up. Everything else it says (the
 * names, what each person is) is the portal's.
 */
const WORDS = {
  /** "Proto is run by Ada Lovelace and Grace Hopper, co-presidents, with Alan Turing on partnerships." */
  runBy: 'Proto is run by',
  with: 'with',
  and: 'and',
  /** Before what a "Head of …" looks after: "on partnerships". */
  on: 'on',
  /** Before any other title: "as treasurer". */
  as: 'as',
} as const

/** With more people than this the sentence is set a size smaller, so it stays a few lines. */
const MANY = 7

/** A title in the middle of a sentence: "Head of Community" → "head of community", "BU Liaison" → "BU liaison". */
const inSentence = (title: string) => title.replace(/\b[A-Z][a-z]/g, (start) => start.toLowerCase())

/** What a seat's holders do, as the sentence says it: "on partnerships" for a Head of Partnerships, "as treasurer" for a Treasurer. */
function doing(title: string): string {
  const looksAfter = /^head of (.+)$/i.exec(title.trim())
  return looksAfter ? `${WORDS.on} ${inSentence(looksAfter[1]!)}` : `${WORDS.as} ${inSentence(title.trim())}`
}

/** Where someone's name leads: their LinkedIn when they've given one (as on /board), else their first link. Only web addresses. */
function linkOf(person: BoardPerson): BoardPerson['links'][number] | undefined {
  const web = person.links.filter((link) => /^https?:\/\//i.test(link.href))
  return web.find((link) => /linkedin/i.test(link.label) || /^https?:\/\/([^/]+\.)?linkedin\.com\//i.test(link.href)) ?? web[0]
}

/** "A, B and C", as a sentence says a list, of anything that renders. */
function listed(items: readonly { key: number; node: ReactNode }[]) {
  return items.map((item, index) => (
    <Fragment key={item.key}>
      {index > 0 && (index === items.length - 1 ? ` ${WORDS.and} ` : ', ')}
      {item.node}
    </Fragment>
  ))
}

/** The people in a seat, by name: each a link when they have one, and marked when the seat is made-up sample content. */
function names(seat: BoardSeat) {
  return listed(
    seat.people.map((person) => {
      const link = linkOf(person)
      return {
        key: person.id,
        node: (
          <span className={styles.name}>
            {link ? (
              <a className={styles.link} href={link.href} target="_blank" rel="noreferrer">
                {person.name}
              </a>
            ) : (
              person.name
            )}
            <SampleTag show={seat.role.placeholder} />
          </span>
        ),
      }
    }),
  )
}

/**
 * Who runs Proto, said as one large sentence made from the board in the portal: whoever holds the
 * president roles first, by what they're called, then everyone on the board by what they look
 * after ("Proto is run by Ada Lovelace and Grace Hopper, co-presidents, with Alan Turing on
 * partnerships and Katherine Johnson on community."). The names are in full ink and the rest in
 * the soft ink, so the people are what's read first; a name with a link is ruled under and goes to
 * it.
 *
 * A sentence, not a roster or a wall of portraits, because /board is already that, a click away:
 * here the point is only that real people run it, and who. With nobody in a seat it renders
 * nothing. The seats still open aren't said here: the roles are listed where the page asks for
 * help running it.
 */
export function AboutTeam({ seats }: { seats: readonly BoardSeat[] }) {
  const held = seats.filter((seat) => seat.people.length > 0)
  const presidents = held.filter((seat) => seat.role.tier === 'president')
  const board = held.filter((seat) => seat.role.tier !== 'president')
  // What the presidents are called together ("co-presidents"), as the rest of the site says it.
  const title = leaders(seats)?.title
  const people = held.reduce((count, seat) => count + seat.people.length, 0)
  if (people === 0) return null

  // Presidents are named as one list under their one title; each board seat is its people and what they do.
  const leading = presidents.flatMap((seat) => seat.people.map((person) => ({ ...seat, people: [person] })))
  const others = listed(
    board.map((seat) => ({
      key: seat.role.id,
      node: (
        <>
          {names(seat)} {doing(seat.role.title)}
        </>
      ),
    })),
  )

  return (
    <p className={styles.sentence} data-long={people > MANY || undefined}>
      {WORDS.runBy}{' '}
      {leading.length > 0 && (
        <>
          {listed(leading.map((seat) => ({ key: seat.people[0]!.id, node: names(seat) })))}
          {title && `, ${title}`}
          {board.length > 0 && <>, {WORDS.with} </>}
        </>
      )}
      {others}.
    </p>
  )
}
