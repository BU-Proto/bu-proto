import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { GROUP_TABS } from './groupTabs.ts'
import { GROUPS } from './groups.ts'
import { FOOTER, NAV_ITEMS } from './site.ts'

/** The routes the router really has, read from App.tsx so a link to anywhere else is a typo. */
const ROUTES = [...readFileSync(new URL('../App.tsx', import.meta.url), 'utf8').matchAll(/\bpath: '([^']+)'/g)].map(
  ([, path]) => new RegExp(`^/${path.replace(/:[^/]+/g, '[^/]+')}$`),
)
const resolves = (to: string) => {
  const path = to.split('#')[0] ?? ''
  return path === '/' || ROUTES.some((route) => route.test(path))
}

test('there are two groups, Engineering and Business', () => {
  assert.deepEqual(Object.keys(GROUPS), ['engineering', 'business'])
  assert.equal(GROUPS.engineering.name, 'Engineering')
  assert.equal(GROUPS.business.name, 'Business')
})

test('every group tab goes to a known route or a filtered wins page', () => {
  for (const { tabs } of Object.values(GROUP_TABS)) {
    for (const tab of tabs) assert.ok(resolves(tab.href) || tab.href.startsWith('/wins?kind='), tab.href)
  }
})

test('a group with no nights yet says so', () => {
  assert.ok(GROUPS.business.empty.length > 0)
})

test('every nav and footer link goes to a route', () => {
  const links = [
    ...NAV_ITEMS.flatMap((item) => [item.to, ...(item.children ?? []).map((child) => child.to)]),
    ...FOOTER.groups.flatMap((group) => group.links.map((link) => link.to)),
  ]
  for (const to of links) assert.ok(resolves(to), to)
})

test('the Groups menu offers Engineering and Business', () => {
  const groups = NAV_ITEMS.find((item) => item.label === 'Groups')
  assert.equal(groups?.to, '/engineering')
  assert.deepEqual(
    groups?.children?.map((child) => [child.label, child.to]),
    [
      ['Engineering', '/engineering'],
      ['Business', '/business'],
    ],
  )
})

test('the footer lists the groups, and keeps Hackathons and Grants', () => {
  const footer = FOOTER.groups.flatMap((group) => group.links.map((link) => link.to))
  for (const to of ['/engineering', '/business', '/hackathons', '/grants']) assert.ok(footer.includes(to), to)
})

test('every link into a section of the resources hub lands on one of its sections', () => {
  const hub = readFileSync(new URL('./resourcesHub.ts', import.meta.url), 'utf8')
  const hashes = NAV_ITEMS.flatMap((item) => item.children ?? [])
    .map((child) => child.to)
    .filter((to) => to.startsWith('/resources#'))
  assert.ok(hashes.includes('/resources#boston-wide'))
  for (const to of hashes) assert.ok(hub.includes(`id: '${to.split('#')[1]}'`), to)
})
