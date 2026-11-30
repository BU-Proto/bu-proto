import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GROUP_TABS } from './groupTabs.ts'
import { GROUPS } from './groups.ts'

/** The routes a group tab may point at; a tab to anywhere else is a typo. */
const ROUTE_PATHS = ['/engineering', '/business', '/hackathons', '/grants', '/wins', '/resources/playbook', '/pitch-competitions', '/business/playbook']

test('there are two groups, Engineering and Business', () => {
  assert.deepEqual(Object.keys(GROUPS), ['engineering', 'business'])
  assert.equal(GROUPS.engineering.name, 'Engineering')
  assert.equal(GROUPS.business.name, 'Business')
})

test('every group tab goes to a known route or a filtered wins page', () => {
  for (const { tabs } of Object.values(GROUP_TABS)) {
    for (const tab of tabs) assert.ok(ROUTE_PATHS.includes(tab.href) || tab.href.startsWith('/wins?kind='), tab.href)
  }
})

test('a group with no nights yet says so', () => {
  assert.ok(GROUPS.business.empty.length > 0)
})
