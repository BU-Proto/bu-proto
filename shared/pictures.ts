// The pictures the site prints in its own inks (src/lib/coverPrint.ts) come from other servers:
// project covers from Devpost's image server and event covers from Luma's. To print one, the page
// has to read its pixels, which a browser only allows for a picture from this site or from a
// server that says any site may (Luma's does; Devpost's does not). So the Worker fetches them for
// the page at PICTURE_ROUTE, but only from the servers listed here, and the page and the Worker
// both read this one list, so they agree on what may be asked for.

/** Where the Worker serves a picture from another server: `${PICTURE_ROUTE}?src=<its https address>`. */
export const PICTURE_ROUTE = '/api/picture'

/**
 * The servers a picture may be fetched from, each with the start of the paths it keeps its
 * pictures under. Nothing else is fetched, so the route can never be used to reach anything else.
 */
export const PICTURE_HOSTS: readonly { host: string; path: string }[] = [
  // Devpost's image server, where every project's cover and gallery lives.
  { host: 'd112y698adiu2z.cloudfront.net', path: '/photos/' },
  // Luma's image server, for event covers imported from Luma (its resizing path included).
  { host: 'images.lumacdn.com', path: '/' },
]

/** The longest address the route takes: real ones are well under it. */
export const PICTURE_SOURCE_MAX = 2048

/**
 * The address, if it is one the Worker may fetch: https on the default port, no name or password
 * in it, on one of PICTURE_HOSTS under its path. Null for anything else.
 */
export function allowedPicture(raw: string): URL | null {
  if (raw.length === 0 || raw.length > PICTURE_SOURCE_MAX) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return null
  const allowed = PICTURE_HOSTS.some(({ host, path }) => url.hostname === host && url.pathname.startsWith(path))
  return allowed ? url : null
}

/**
 * Where the page can read a picture's pixels from: a picture on this site as it is, one on a
 * listed server through PICTURE_ROUTE, and anything else as it is, which works only if its
 * server allows it (the print falls back to the plain picture if not).
 */
export function readablePicture(src: string): string {
  if (src.startsWith('/') && !src.startsWith('//')) return src
  const url = allowedPicture(src)
  return url ? `${PICTURE_ROUTE}?src=${encodeURIComponent(url.href)}` : src
}
