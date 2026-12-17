// npm test: the picture route's checks. Only the listed servers are ever fetched, and only a real
// picture is ever passed on, whatever the address or the other server's answer.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allowedPicture, PICTURE_ROUTE, readablePicture } from '../../shared/pictures.ts'
import { ApiError } from './http.ts'
import { fetchPicture, PICTURE_FETCH, readCapped, sniffPicture } from './pictures.ts'

const DEVPOST = 'https://d112y698adiu2z.cloudfront.net/photos/production/software_photos/005/692/792/datas/original.png'
const LUMA = 'https://images.lumacdn.com/uploads/0z/4cec8409-65c5-43af-b1ea-1dd497c9b8ae.png'
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])

test('addresses on the listed servers are allowed', () => {
  assert.equal(allowedPicture(DEVPOST)?.href, DEVPOST)
  assert.equal(allowedPicture(LUMA)?.href, LUMA)
  assert.ok(allowedPicture('https://images.lumacdn.com/cdn-cgi/image/format=auto,width=900/uploads/a.png'))
})

test('anything else is refused', () => {
  for (const raw of [
    '',
    'not a url',
    DEVPOST.replace('https:', 'http:'),
    'https://example.com/photos/a.png',
    'https://d112y698adiu2z.cloudfront.net.example.com/photos/a.png',
    'https://example.com/?https://d112y698adiu2z.cloudfront.net/photos/a.png',
    'https://d112y698adiu2z.cloudfront.net/other/a.png',
    'https://d112y698adiu2z.cloudfront.net/photos/../other/a.png',
    'https://d112y698adiu2z.cloudfront.net/photos/%2e%2e/other/a.png',
    'https://d112y698adiu2z.cloudfront.net:8443/photos/a.png',
    'https://someone:secret@images.lumacdn.com/uploads/a.png',
    'javascript:alert(1)',
    'data:image/png;base64,iVBORw0KGgo=',
    'file:///etc/passwd',
    `https://images.lumacdn.com/${'a'.repeat(2100)}`,
  ]) {
    assert.equal(allowedPicture(raw), null, raw)
  }
})

test('the page reads this site’s pictures as they are and the listed servers’ through the route', () => {
  assert.equal(readablePicture('/api/uploads/0123.png'), '/api/uploads/0123.png')
  assert.equal(readablePicture('/wins/pixx-ar.jpg'), '/wins/pixx-ar.jpg')
  assert.equal(readablePicture(DEVPOST), `${PICTURE_ROUTE}?src=${encodeURIComponent(DEVPOST)}`)
  assert.equal(readablePicture('https://upload.wikimedia.org/a.jpg'), 'https://upload.wikimedia.org/a.jpg')
  assert.equal(readablePicture('//example.com/a.jpg'), '//example.com/a.jpg')
})

test('a picture is known by its first bytes', () => {
  const bytes = (...values: number[]) => Uint8Array.from(values)
  assert.equal(sniffPicture(PNG), 'png')
  assert.equal(sniffPicture(bytes(0xff, 0xd8, 0xff, 0xe0)), 'jpg')
  assert.equal(sniffPicture(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50)), 'webp')
  assert.equal(sniffPicture(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)), 'gif')
  assert.equal(sniffPicture(bytes(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66)), 'avif')
  assert.equal(sniffPicture(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">')), null)
  assert.equal(sniffPicture(new TextEncoder().encode('<!doctype html><html>')), null)
  assert.equal(sniffPicture(bytes()), null)
})

test('a body is read to its end, or given up past the cap', async () => {
  const stream = (...sizes: number[]) => new Blob(sizes.map((size) => new Uint8Array(size))).stream()
  assert.equal((await readCapped(stream(10, 20), 30))?.byteLength, 30)
  assert.equal(await readCapped(stream(10, 21), 30), null)
  assert.equal((await readCapped(null, 30))?.byteLength, 0)
})

/** A stand-in for the other server, answering every fetch with `response`, and the fetches it was asked for. */
function server(response: () => Response) {
  const asked: { url: string; init: RequestInit }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    asked.push({ url, init })
    return response()
  }
  return { asked, fetcher }
}

const picture = (body: BodyInit | null, headers: Record<string, string> = { 'Content-Type': 'image/png' }, status = 200) => () =>
  new Response(body, { status, headers })

/** The status fetchPicture refused with, or 'ok'. */
async function outcome(raw: string, fetcher: (url: string, init: RequestInit) => Promise<Response>) {
  try {
    await fetchPicture(raw, fetcher)
    return 'ok'
  } catch (error) {
    assert.ok(error instanceof ApiError)
    return error.status
  }
}

test('a picture from a listed server is passed on, fetched without following redirects', async () => {
  const { asked, fetcher } = server(picture(PNG))
  const result = await fetchPicture(DEVPOST, fetcher)
  assert.equal(result.kind, 'png')
  assert.deepEqual([...result.bytes], [...PNG])
  assert.equal(asked.length, 1)
  assert.equal(asked[0]!.url, DEVPOST)
  assert.equal(asked[0]!.init.redirect, 'manual')
})

test('an address off the list is refused without fetching anything', async () => {
  const { asked, fetcher } = server(picture(PNG))
  assert.equal(await outcome('https://example.com/photos/a.png', fetcher), 400)
  assert.equal(asked.length, 0)
})

test('anything but the picture itself is refused', async () => {
  const html = new TextEncoder().encode('<html>')
  const cases: [string, () => Response][] = [
    ['a redirect', picture(null, { Location: 'https://example.com/a.png' }, 302)],
    ['an error', picture(PNG, { 'Content-Type': 'image/png' }, 404)],
    ['a page', picture(html, { 'Content-Type': 'text/html' })],
    ['a page that says it is a picture', picture(html)],
    ['an SVG, which can carry script', picture('<svg xmlns="http://www.w3.org/2000/svg"/>', { 'Content-Type': 'image/svg+xml' })],
    ['a picture said to be too big', picture(PNG, { 'Content-Type': 'image/png', 'Content-Length': String(PICTURE_FETCH.maxBytes + 1) })],
    ['a picture too big, whatever it says', picture(new Blob([PNG, new Uint8Array(PICTURE_FETCH.maxBytes)]))],
    ['no answer at all', () => { throw new TypeError('network down') }],
  ]
  for (const [what, response] of cases) {
    assert.equal(await outcome(LUMA, server(response).fetcher), 502, what)
  }
})
