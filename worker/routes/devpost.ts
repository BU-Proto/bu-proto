import { Hono } from 'hono'
import { DEVPOST_MAX_PROJECTS, devpostUrlsInput, type DevpostLookupItem } from '../../shared/api'
import { collectProjects, existingWins, importDevpost, readProjects, tooMany, type Failure } from '../lib/devpostImport'
import { readBody } from '../lib/http'
import { headline, projectToWin } from '../lib/importers/devpostProject'
import type { AppEnv } from '../types'

// Turns Devpost projects into unpublished win drafts. Lookup shows what an import would make;
// import reads each project from Devpost again rather than trusting what the portal sends back
// (lib/devpostImport.ts, which the Discord bot's /win uses too). Images stay on Devpost's
// CloudFront and are linked, not copied.

const app = new Hono<AppEnv>()

app.post('/api/admin/devpost/lookup', async (c) => {
  const { urls } = await readBody(c, devpostUrlsInput)
  const { projects, failures } = await collectProjects(urls)
  const existing = await existingWins(c.env.DB)
  const items: DevpostLookupItem[] = []
  const blank = (failure: Failure): DevpostLookupItem => ({
    url: failure.url,
    project: '',
    tagline: '',
    event: '',
    placement: '',
    track: '',
    won: false,
    team: [],
    imageCount: 0,
    thumbnail: null,
    existingWinId: existing.get(failure.url) ?? null,
    error: failure.error,
  })
  await readProjects(projects.slice(0, DEVPOST_MAX_PROJECTS), (url, result) => {
    if ('error' in result) return void items.push(blank(result))
    const win = projectToWin(result)
    items.push({
      url,
      project: win.project,
      tagline: win.blurb,
      event: headline(result).submission?.hackathon ?? '',
      placement: win.placement,
      track: win.track,
      won: headline(result).won,
      team: win.team.map((person) => person.name),
      imageCount: result.images.length,
      thumbnail: result.thumbnail,
      existingWinId: existing.get(url) ?? null,
    })
  })
  items.push(...tooMany(projects.slice(DEVPOST_MAX_PROJECTS)).map(blank), ...failures.map(blank))
  return c.json({ items })
})

app.post('/api/admin/devpost/import', async (c) => {
  const { urls } = await readBody(c, devpostUrlsInput)
  const result = await importDevpost(c.env.DB, urls)
  return c.json(result, result.created.length ? 201 : 200)
})

export default app
