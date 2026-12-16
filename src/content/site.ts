// Copy shared by every page: the brand, the navigation and build night's time and place.

import type { GroupName } from './events.ts'
import type { Sampleable } from './types.ts'

export const BRAND = {
  /** The short name, on the site itself: the top bar, the footer, the menu. */
  name: 'Proto',
  /**
   * The name with the city, for anything read away from the site: tab titles, search results,
   * link previews. "Proto" alone is a crowded word; "Proto Boston" is what people search for.
   */
  fullName: 'Proto Boston',
  seal: '/proto-seal.svg',
} as const

export interface NavItem {
  label: string
  to: string
  /** Shown in the centered pill; everything is always in the menu sheet. */
  inPill?: boolean
  /**
   * Pages grouped under this item. In the pill it becomes a button that opens them as a menu of
   * cards; in the menu sheet they're listed under it. Each has a short line saying what's there,
   * which the menu's card shows under its name.
   */
  children?: readonly NavChild[]
  /** The first, larger card of its menu in the pill, over the cards for its pages (NavMenu). */
  feature?: NavFeature
}

export interface NavChild {
  label: string
  to: string
  line: string
}

/**
 * The large card at the top of a menu in the pill: a few words set small at its top, a link at its
 * foot, and a picture at its right. The pictures are crops of the landing's own field, cut from a
 * screenshot of the landing at 900 by 560 and 2x, so each sits in the menu at one pixel of the
 * field to one pixel of the screen; swap in a photo of the real thing when there is one. The picture
 * is decoration (the link's words say where it goes), and without one the card is its words alone.
 */
export interface NavFeature {
  /** A few words set small in mono capitals at the card's top: a welcome, or what's in here. */
  eyebrow: string
  /** The link at the card's foot. */
  label: string
  to: string
  /** The picture at the card's right, 224 by 216 px (shown at half that). */
  image?: string
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', to: '/' },
  {
    label: 'About',
    to: '/about',
    inPill: true,
    feature: { eyebrow: 'Hi, we’re Proto', label: 'About us', to: '/about', image: '/nav/about.webp' },
    children: [
      { label: 'What we offer', to: '/about#offer', line: 'Build nights, hackathon trips and firesides' },
      { label: 'The board', to: '/board', line: 'Who runs Proto, and the open seats' },
      { label: 'Roles', to: '/roles', line: 'The roles open now, and how to apply' },
      { label: 'Founders Circle', to: '/founders', line: 'By application, for founders already building' },
    ],
  },
  { label: 'Events', to: '/events', inPill: true },
  {
    label: 'Groups',
    to: '/engineering',
    inPill: true,
    // Its own page is the Engineering group's, which the first card under it already opens; the
    // large card leads to the calendar instead, where both groups' nights are marked.
    feature: { eyebrow: 'Everyone welcome', label: 'Group nights', to: '/events', image: '/nav/groups.webp' },
    children: [
      { label: 'Engineering', to: '/engineering', line: 'Code and hardware, hackathons and hack nights' },
      { label: 'Business', to: '/business', line: 'Pitching, customers and funding' },
    ],
  },
  { label: 'Wins', to: '/wins', inPill: true },
  {
    label: 'Resources',
    to: '/resources',
    inPill: true,
    feature: { eyebrow: 'Guides and programs', label: 'All resources', to: '/resources', image: '/nav/resources.webp' },
    children: [
      { label: 'The playbook', to: '/resources/playbook', line: 'Our guides to hackathons, start to finish' },
      { label: 'Around Boston', to: '/resources#boston-wide', line: 'Events across the city, open to anyone' },
      { label: 'Spark!', to: '/resources/spark', line: 'BU’s lab for building things, with mentors' },
      { label: 'Innovate@BU', to: '/resources/innovate', line: 'Funding and mentors to launch a venture' },
    ],
  },
  { label: 'Track Record', to: '/track-record' },
  { label: 'Join', to: '/join' },
]

/** Whether the page at `pathname` is one of an item's own pages (a child's hash doesn't count). */
export const navItemHolds = (item: NavItem, pathname: string) =>
  [item, ...(item.children ?? [])].some((child) => child.to.split('#')[0] === pathname)

/** The name of the section a path is in (Events for /events/12), for a page still loading. */
export function sectionName(pathname: string): string | undefined {
  const section = `/${pathname.split('/')[1] ?? ''}`
  for (const item of NAV_ITEMS) {
    if (item.to === pathname || item.to === section) return item.label
    const child = item.children?.find((c) => c.to === pathname || c.to === section)
    if (child) return child.label
  }
  return undefined
}

export interface ScheduleSlot {
  day: string
  level: string
  start: string
  end: string
  duration: string
}

/** The group's own night: whose it is, and that everyone is welcome. */
export const groupInvite = (group: GroupName) => `${group} group, everyone welcome`

/** Build night's room and times aren't booked yet. */
export const SCHEDULE: { location: string; slots: readonly ScheduleSlot[] } & Sampleable = {
  placeholder: true,
  location: 'CDS, 665 Commonwealth Ave, Boston',
  slots: [
    { day: 'Thursdays', level: 'All levels', start: '7:00 PM', end: '10:00 PM', duration: '3h' },
    { day: 'Nov 12', level: 'All tracks', start: '6:30 PM', end: '8:30 PM', duration: '2h' },
  ],
}

/**
 * Proto's LinkedIn page. While it's null, the board page and the footer leave the link out.
 */
export const PROTO_LINKEDIN: string | null = 'https://linkedin.com/company/proto-boston'

/** Proto's Instagram. While it's null, the footer leaves the link out. */
export const PROTO_INSTAGRAM: string | null = 'https://instagram.com/protoboston'

export interface FooterGroup {
  title: string
  links: readonly { label: string; to: string }[]
}

export const FOOTER = {
  line: 'Build nights, hackathon trips and demo nights for anyone in Boston who makes things. Started at BU, open to everyone.',
  note: 'Proto is a working name. We’re affiliated with Spark!; nothing here is official with Innovate@BU yet.',
  /** The site, sorted into columns. Legal links come from LEGAL_LINKS, the email from CONTACT_EMAIL. */
  groups: [
    {
      title: 'Explore',
      links: [
        { label: 'About Proto', to: '/about' },
        { label: 'Events', to: '/events' },
        { label: 'Engineering', to: '/engineering' },
        { label: 'Business', to: '/business' },
        { label: 'Hackathons', to: '/hackathons' },
      ],
    },
    {
      title: 'Our record',
      links: [
        { label: 'Wins', to: '/wins' },
        { label: 'Track record', to: '/track-record' },
      ],
    },
    {
      title: 'Get involved',
      links: [
        { label: 'Join Proto', to: '/join' },
        { label: 'Roles', to: '/roles' },
        { label: 'Grants', to: '/grants' },
        { label: 'Founders Circle', to: '/founders' },
      ],
    },
  ] satisfies readonly FooterGroup[],
} as const

/** What a page shows while its content loads, or when it couldn't. */
export const ROUTE_STATES = {
  loading: 'Loading…',
  error: {
    title: 'Couldn’t load this right now',
    text: 'Something went wrong on our end or the connection dropped. Give it another try in a moment.',
    retry: 'Try again',
  },
} as const

/** The photo viewer every gallery opens into. */
export const LIGHTBOX = {
  label: 'Photo viewer',
  close: 'Close',
  previous: 'Previous photo',
  next: 'Next photo',
  scrollBack: 'Scroll back through the photos',
  scrollOn: 'Scroll on through the photos',
} as const
