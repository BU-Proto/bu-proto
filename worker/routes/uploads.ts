import { Hono } from 'hono'
import { UPLOAD_MAX_BYTES } from '../../shared/constants'
import { ApiError, bodyFields } from '../lib/http'
import { sniffPicture } from '../lib/pictures'
import { blobBytes, movePicture, pictureKey, UPLOAD_TYPES, type UploadExtension } from '../lib/uploads'
import type { AppEnv } from '../types'

// Pictures uploaded from the portal: board portraits, event covers, win photos. The portal
// shrinks them first; here each one is checked to be a real JPEG, PNG or WebP, kept in R2 (see
// lib/uploads), and served back at /api/uploads/<key>.<ext> for good (its address never changes,
// so it caches forever). D1 keeps a row for each as a record: who uploaded what, and when.

const app = new Hono<AppEnv>()

const TOO_BIG = `That picture is over ${UPLOAD_MAX_BYTES / 1024 / 1024} MB, even after shrinking. Try a smaller one.`
const NOT_A_PICTURE = 'That isn’t a JPEG, PNG or WebP picture.'

/** Served with every picture: cached for good, and never run as anything but a picture. */
const PICTURE_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
}

/** A random key for the address: 16 bytes as hex. */
function newKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

// POST /api/admin/uploads, a multipart form with the picture as `file` → 201 { url }.
app.post('/api/admin/uploads', async (c) => {
  const length = Number(c.req.header('Content-Length') ?? 0)
  if (length > UPLOAD_MAX_BYTES + 64 * 1024) {
    await c.req.raw.body?.cancel().catch(() => {})
    throw new ApiError(413, TOO_BIG, { file: TOO_BIG })
  }
  const fields = await bodyFields(c)
  const file = fields?.file
  if (!(file instanceof File) || file.size === 0) throw new ApiError(400, 'Choose a picture to upload.', { file: 'Choose a picture' })
  if (file.size > UPLOAD_MAX_BYTES) throw new ApiError(413, TOO_BIG, { file: TOO_BIG })

  const buffer = await file.arrayBuffer()
  const kind = sniffPicture(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)))
  const extension = kind && kind in UPLOAD_TYPES ? (kind as UploadExtension) : null
  if (!extension) throw new ApiError(415, NOT_A_PICTURE, { file: NOT_A_PICTURE })

  const key = newKey()
  await c.env.UPLOADS.put(pictureKey(key, extension), buffer, { httpMetadata: { contentType: UPLOAD_TYPES[extension] } })
  // The record only: the bytes are in R2.
  await c.env.DB.prepare("INSERT INTO uploads (key, content_type, bytes, size, name, uploaded_by) VALUES (?, ?, X'', ?, ?, ?)")
    .bind(key, UPLOAD_TYPES[extension], buffer.byteLength, file.name.slice(0, 200), c.var.admin.email)
    .run()
  return c.json({ url: `/api/uploads/${key}.${extension}` }, 201)
})

// GET /api/uploads/<key>.<ext> → the picture. Public: these show on the site.
app.get('/api/uploads/:name', async (c) => {
  const match = /^([0-9a-f]{32})\.(jpg|png|webp)$/.exec(c.req.param('name'))
  if (!match) throw new ApiError(404, 'Not found.')
  const key = match[1]!
  const extension = match[2] as UploadExtension
  const contentType = UPLOAD_TYPES[extension]

  const object = await c.env.UPLOADS.get(pictureKey(key, extension))
  if (object) {
    return new Response(object.body, { headers: { 'Content-Type': contentType, ETag: object.httpEtag, ...PICTURE_HEADERS } })
  }

  // Uploaded before R2 and not moved yet: serve it from D1, and move it while we're here.
  const row = await c.env.DB.prepare('SELECT key, content_type, bytes FROM uploads WHERE key = ? AND length(bytes) > 0')
    .bind(key)
    .first<{ key: string; content_type: string; bytes: ArrayBuffer | number[] }>()
  if (!row || row.content_type !== contentType) throw new ApiError(404, 'Not found.')
  c.executionCtx.waitUntil(movePicture(c.env, row))
  return c.body(blobBytes(row.bytes), 200, { 'Content-Type': contentType, ...PICTURE_HEADERS })
})

export default app
