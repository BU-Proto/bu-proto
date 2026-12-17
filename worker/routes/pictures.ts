import { Hono } from 'hono'
import { PICTURE_ROUTE } from '../../shared/pictures'
import { fetchPicture, PICTURE_TYPES } from '../lib/pictures'
import type { AppEnv } from '../types'

// A picture from Devpost's or Luma's servers, passed through this site so the page can read its
// pixels and print it in the site's inks (src/lib/coverPrint.ts). Only the servers in
// shared/pictures.ts are ever fetched, and only a real picture is ever sent back (lib/pictures.ts):
// it is not a way to reach anything else.

const app = new Hono<AppEnv>()

/** How long a browser keeps one, in seconds: an address on those servers never changes its picture. */
const BROWSER_SECONDS = 30 * 24 * 60 * 60

// GET /api/picture?src=<https address on an allowed server> → the picture.
app.get(PICTURE_ROUTE, async (c) => {
  const { bytes, kind } = await fetchPicture(c.req.query('src') ?? '')
  return c.body(bytes, 200, {
    'Content-Type': PICTURE_TYPES[kind],
    'Cache-Control': `public, max-age=${BROWSER_SECONDS}, immutable`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    // Only this site's own pages may show it, so it can't be used to host other sites' pictures.
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
})

export default app
