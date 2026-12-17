import type { CSSProperties, ReactNode } from 'react'
import { useLoaderData } from 'react-router'
import type { BoardPerson } from '../../shared/api'
import { PageIntro } from '../components/PageIntro'
import { Picture } from '../components/Picture'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { BOARD_CONTACT, BOARD_HEADING, BOARD_INTRO } from '../content/board'
import { ROLES_JUMP } from '../content/roles'
import { PROTO_LINKEDIN } from '../content/site'
import type { BoardPageData } from '../lib/content'
import { roleIsOpen } from '../lib/roles'
import { OpenRoles } from './Roles'
import styles from './Board.module.css'

type MemberLink = BoardPerson['links'][number]

/** Someone on the board: the person, and the role they hold. */
type Member = BoardPerson & { role: string; placeholder: boolean }

/** This many or fewer stand with their words beside the portrait, so the wall still fills the page. */
const FEW = 2

/** A portrait's shape, width over height. */
const PORTRAIT = 0.8

type LinkKind = 'linkedin' | 'github' | 'devpost' | 'luma' | 'instagram'

// Admins type whatever label they like ("Profile", "linkedin"), so the URL decides too.
const LINK_KINDS: readonly { kind: LinkKind; label: RegExp; host: RegExp }[] = [
  { kind: 'linkedin', label: /linkedin/i, host: /(^|\.)linkedin\.com$/i },
  { kind: 'github', label: /github/i, host: /(^|\.)github\.com$/i },
  { kind: 'devpost', label: /devpost/i, host: /(^|\.)devpost\.com$/i },
  { kind: 'luma', label: /\blu\.?ma\b/i, host: /(^|\.)(luma\.com|lu\.ma)$/i },
  { kind: 'instagram', label: /instagram/i, host: /(^|\.)instagram\.com$/i },
]

const linkKind = (link: MemberLink): LinkKind | null => {
  let host = ''
  try {
    host = new URL(link.href).hostname
  } catch {
    // Not a full URL: only the label can say what it is.
  }
  return LINK_KINDS.find((k) => k.host.test(host) || k.label.test(link.label))?.kind ?? null
}

const isLinkedIn = (link: MemberLink) => linkKind(link) === 'linkedin'

/** The mark for each kind of link, drawn in the text colour so it follows the theme. */
function LinkGlyph({ kind }: { kind: LinkKind }) {
  const svg = (viewBox: string, children: ReactNode) => (
    <svg className={styles.glyph} viewBox={viewBox} aria-hidden="true" focusable="false">
      {children}
    </svg>
  )

  switch (kind) {
    case 'linkedin':
      return svg(
        '0 0 16 16',
        <path
          fill="currentColor"
          d="M2 0h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Zm1.6 6.1V13h2.2V6.1H3.6Zm1.1-3.4a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM7.3 6.1V13h2.2V9.4c0-1 .2-1.9 1.4-1.9s1.2 1.1 1.2 2V13h2.2V9.1c0-1.9-.4-3.2-2.6-3.2-1 0-1.8.5-2.1 1.1V6.1H7.3Z"
        />,
      )
    case 'github':
      return svg(
        '0 0 24 24',
        <path
          fill="currentColor"
          d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"
        />,
      )
    case 'devpost':
      return svg(
        '0 0 24 24',
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M6 1.6 0 12l6 10.4h12L24 12 18 1.6H6Zm1.6 4.1h3.9c3.6 0 6.3 1.7 6.3 6.3 0 4.4-3.2 6.3-6.5 6.3H7.6V5.7Zm2.5 2.4v7.7h1.2c2.7 0 3.9-1.5 3.9-3.8 0-2.6-1.1-3.9-3.8-3.9h-1.3Z"
        />,
      )
    case 'luma':
      // An events calendar: Luma is where Proto's events and RSVPs live.
      return svg(
        '0 0 24 24',
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
          <path d="M3 10h18M8 2.5v4M16 2.5v4" />
        </g>,
      )
    case 'instagram':
      return svg(
        '0 0 24 24',
        <>
          <g fill="none" stroke="currentColor" strokeWidth="2.2">
            <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
            <circle cx="12" cy="12" r="4.4" />
          </g>
          <circle cx="17.6" cy="6.4" r="1.4" fill="currentColor" />
        </>,
      )
  }
}

function MemberCard({ member }: { member: Member }) {
  // LinkedIn first: it's the link people come here for.
  const links = [...member.links].sort((a, b) => Number(isLinkedIn(b)) - Number(isLinkedIn(a)))

  const longestWord = Math.max(...member.name.split(/[\s-]+/).map((word) => word.length))

  return (
    <li className={styles.member} style={{ '--letters': longestWord } as CSSProperties}>
      <Picture src={member.photo} alt={`${member.name}, ${member.role}`} name={member.name} shape={PORTRAIT} />
      <div className={styles.text}>
        <h3 className={ui.name}>
          {member.name}
          <SampleTag show={member.placeholder} />
        </h3>
        <p className={styles.detail}>{member.role}</p>
        {member.headline && <p className={styles.detail}>{member.headline}</p>}
        {links.length > 0 && (
          <ul className={styles.links} aria-label={`${member.name}’s links`}>
            {links.map((link) => {
              const kind = linkKind(link)
              return (
                <li key={`${link.label}-${link.href}`}>
                  <a className={ui.textLink} href={link.href} target="_blank" rel="noreferrer">
                    {kind && <LinkGlyph kind={kind} />}
                    {kind === 'linkedin' ? 'LinkedIn' : link.label}
                  </a>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}

/** Who's on the board, as a wall of plain portraits, then the roles open now as a list of names. */
export function Board() {
  const { seats, roles } = useLoaderData<BoardPageData>()
  const openRoles = roles.filter(roleIsOpen).length
  // Everyone in a president or board role, presidents first, as the portal orders them.
  const members: Member[] = seats.flatMap((seat) =>
    seat.people.map((person) => ({ ...person, role: seat.role.title, placeholder: seat.role.placeholder })),
  )

  return (
    <div className={ui.page}>
      <PageIntro intro={BOARD_INTRO}>
        <div className={styles.contact} data-fog-clear>
          <p>
            {BOARD_CONTACT.lead}{' '}
            <a className={ui.textLink} href={`mailto:${BOARD_CONTACT.email}`}>
              {BOARD_CONTACT.email}
            </a>
          </p>
          {/* The roles open now are at the page's foot: said up top, so nobody misses them. */}
          <p className={styles.links}>
            <a className={ui.textLink} href="#roles">
              {ROLES_JUMP(openRoles)}
            </a>
            {PROTO_LINKEDIN && (
              <a className={ui.textLink} href={PROTO_LINKEDIN} target="_blank" rel="noreferrer">
                <LinkGlyph kind="linkedin" />
                {BOARD_CONTACT.linkedin}
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </p>
        </div>
      </PageIntro>

      {members.length > 0 && (
        <section aria-labelledby="board-members">
          <h2 id="board-members" className={ui.srOnly}>
            {BOARD_HEADING}
          </h2>
          <ul className={styles.wall} data-few={members.length <= FEW || undefined}>
            {members.map((member) => (
              <MemberCard key={member.id} member={member} />
            ))}
          </ul>
        </section>
      )}

      <OpenRoles roles={roles} />
    </div>
  )
}
