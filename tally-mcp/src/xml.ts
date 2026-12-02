// Just enough XML for TallyPrime: escaping what we send, and a small, forgiving parser for what it
// sends back. Workers have no DOMParser, and Tally's output is plain elements, attributes and text
// (now and then with a stray control character or an unclosed tag), so a little parser does.
//
// Plain TypeScript with no imports, so `npm test` loads it straight from Node.

export interface XmlElement {
  name: string
  attrs: Record<string, string>
  children: XmlElement[]
  /** The element's own text, entities decoded, not trimmed. */
  text: string
}

/** Escape text or an attribute value. Control characters XML can't carry are dropped. */
export function esc(value: string | number): string {
  return String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** `<NAME>value</NAME>`, or nothing when the value is undefined or empty. */
export function tag(name: string, value: string | number | undefined | null): string {
  if (value === undefined || value === null || value === '') return ''
  return `<${name}>${esc(value)}</${name}>`
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(text: string): string {
  const decoded = text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    }
    return NAMED[entity.toLowerCase()] ?? whole
  })
  // Tally writes things like &#4; into some fields. They mean nothing to anyone reading.
  // eslint-disable-next-line no-control-regex
  return decoded.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
}

const ATTR = /([^\s=/>]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g

/**
 * Parse a document into a tree under a `#document` root. Forgiving: a close tag with no open one
 * is ignored, and one that skips levels closes them.
 */
export function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#document', attrs: {}, children: [], text: '' }
  const stack: XmlElement[] = [root]
  let at = 0
  while (at < source.length) {
    const open = source.indexOf('<', at)
    const top = stack[stack.length - 1]
    if (open === -1) {
      top.text += decode(source.slice(at))
      break
    }
    if (open > at) top.text += decode(source.slice(at, open))

    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4)
      at = end === -1 ? source.length : end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open + 9)
      top.text += source.slice(open + 9, end === -1 ? source.length : end)
      at = end === -1 ? source.length : end + 3
      continue
    }
    if (source[open + 1] === '?' || source[open + 1] === '!') {
      const end = source.indexOf('>', open)
      at = end === -1 ? source.length : end + 1
      continue
    }

    const end = source.indexOf('>', open)
    if (end === -1) break
    const inner = source.slice(open + 1, end)
    at = end + 1

    if (inner[0] === '/') {
      const name = inner.slice(1).trim().toUpperCase()
      const index = stack.findLastIndex((element) => element.name.toUpperCase() === name)
      if (index > 0) stack.length = index
      continue
    }

    const selfClosing = inner.endsWith('/')
    const body = selfClosing ? inner.slice(0, -1) : inner
    const nameEnd = body.search(/\s|$/)
    const element: XmlElement = { name: body.slice(0, nameEnd), attrs: {}, children: [], text: '' }
    for (const match of body.slice(nameEnd).matchAll(ATTR)) {
      element.attrs[match[1]] = decode(match[2] ?? match[3] ?? match[4] ?? '')
    }
    top.children.push(element)
    if (!selfClosing) stack.push(element)
  }
  return root
}

/** Every element with this name (any case), depth first. */
export function findAll(element: XmlElement, name: string): XmlElement[] {
  const wanted = name.toUpperCase()
  const found: XmlElement[] = []
  const walk = (node: XmlElement) => {
    for (const child of node.children) {
      if (child.name.toUpperCase() === wanted) found.push(child)
      walk(child)
    }
  }
  walk(element)
  return found
}

/** The first element with this name (any case), depth first. */
export function find(element: XmlElement, name: string): XmlElement | undefined {
  return findAll(element, name)[0]
}

/** The trimmed text of the first element with this name, or ''. */
export function textOf(element: XmlElement, name: string): string {
  return find(element, name)?.text.trim() ?? ''
}

/**
 * An element as plain JSON for a model to read: keys lowercased, `.LIST` children as arrays under
 * the name without `.LIST`, repeated children as arrays, leaves as their trimmed text, and
 * empties and Tally's type annotations (TYPE="String") left out.
 */
export function toJson(element: XmlElement): unknown {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(element.attrs)) {
    const lower = key.toLowerCase()
    if (value === '' || lower === 'type' || lower.startsWith('xmlns')) continue
    out[lower] = value
  }
  if (element.children.length === 0) {
    const text = element.text.trim()
    return Object.keys(out).length === 0 ? text : text ? { ...out, value: text } : out
  }
  for (const child of element.children) {
    const isList = /\.LIST$/i.test(child.name)
    const key = child.name.replace(/\.LIST$/i, '').toLowerCase()
    const value = toJson(child)
    if (value === '' || (typeof value === 'object' && value !== null && Object.keys(value).length === 0)) continue
    if (isList) {
      // A .LIST of one plain value (NAME.LIST > NAME) reads better as that value's list.
      const items = Array.isArray(out[key]) ? (out[key] as unknown[]) : []
      const inner = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
      const only = inner && Object.keys(inner).length === 1 ? Object.values(inner)[0] : undefined
      if (only !== undefined && typeof only !== 'object') items.push(only)
      else if (Array.isArray(only)) items.push(...only)
      else items.push(value)
      out[key] = items
    } else if (key in out) {
      out[key] = Array.isArray(out[key]) ? [...(out[key] as unknown[]), value] : [out[key], value]
    } else {
      out[key] = value
    }
  }
  return out
}
