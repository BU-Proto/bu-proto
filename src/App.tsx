import { createBrowserRouter, redirect, RouterProvider } from 'react-router'
import { adminRoutes } from './admin/routes'
import { Layout } from './components/Layout'
import { LoadError, PageLoading } from './components/RouteStates'
import { BUSINESS_PLAYBOOK_HREF } from './content/businessGuides'
import { PLAYBOOK_HREF } from './content/guides/links'
import { ORGS } from './content/resourcesHub'
import { fetchAbout, fetchBoardPage, fetchContent, fetchEventPage, fetchHome, fetchRolePage, fetchWinPage } from './lib/content'
import { eventPath, rolePath, winPath } from './lib/paths'
import { Board } from './pages/Board'
import { Compete } from './pages/Compete'
import { EventDetail, EventLoadError } from './pages/EventDetail'
import { Events } from './pages/Events'
import { Founders } from './pages/Founders'
import { FoundersApply } from './pages/FoundersApply'
import { BusinessGuide, BusinessPlaybook } from './pages/BusinessPlaybook'
import { Grants } from './pages/Grants'
import { Hackathons } from './pages/Hackathons'
import { Home } from './pages/Home'
import { Join } from './pages/Join'
import { NotFound } from './pages/NotFound'
import { OrgPage } from './pages/OrgPage'
import { PitchCompetitions } from './pages/PitchCompetitions'
import { Playbook } from './pages/Playbook'
import { Playbooks } from './pages/Playbooks'
import { Privacy } from './pages/Privacy'
import { Resources } from './pages/Resources'
import { RoleDetail, RoleLoadError } from './pages/RoleDetail'
import { Terms } from './pages/Terms'
import { Wins } from './pages/Wins'
import { TrackRecord } from './pages/TrackRecord'
import { WinDetail, WinLoadError } from './pages/WinDetail'

// Pages that read from the API. Layout has no loader, so on first load it (and the field) renders
// at once and only the page shows its fallback; the field never remounts when the data lands.
const dataRoute = { HydrateFallback: PageLoading, ErrorBoundary: LoadError }

/**
 * Event, win and role pages live at their name (/wins/sapling). Reached any other way, by an old
 * numbered link (/wins/13) or a name typed in other capitals, the page sends you on to its name.
 */
function onName<T>(slug: string | undefined, page: T, pathOf: (page: T) => string) {
  const path = pathOf(page)
  return path.endsWith(`/${slug}`) ? page : redirect(path)
}

// Every page renders inside Layout, so the field and the top bar mount once and stay put.
const router = createBrowserRouter([
  {
    Component: Layout,
    children: [
      { index: true, Component: Home, loader: ({ request }) => fetchHome(request.signal), ...dataRoute },
      // Compete: a landing that introduces it, then a page each for hackathons, the travel fund
      // and the wins.
      {
        path: 'compete',
        Component: Compete,
        loader: async ({ request }) => {
          const [hackathons, wins] = await Promise.all([
            fetchContent('hackathons', request.signal),
            fetchContent('wins', request.signal),
          ])
          return { hackathons, wins }
        },
        ...dataRoute,
      },
      {
        path: 'compete/hackathons',
        Component: Hackathons,
        loader: ({ request }) => fetchContent('hackathons', request.signal),
        ...dataRoute,
      },
      { path: 'compete/travel-fund', Component: Grants },
      { path: 'compete/wins', Component: Wins, loader: ({ request }) => fetchContent('wins', request.signal), ...dataRoute },
      // Each was a top-level page once; old links land on its page under Compete. Hackathons had
      // detail pages before that, and each card now opens the hackathon's own site.
      { path: 'hackathons', loader: () => redirect('/compete/hackathons'), HydrateFallback: PageLoading },
      { path: 'hackathons/:id', loader: () => redirect('/compete/hackathons'), HydrateFallback: PageLoading },
      { path: 'grants', loader: () => redirect('/compete/travel-fund'), HydrateFallback: PageLoading },
      // There were Engineering and Business group pages once; their links land on the calendar.
      { path: 'engineering', loader: () => redirect('/events'), HydrateFallback: PageLoading },
      { path: 'business', loader: () => redirect('/events'), HydrateFallback: PageLoading },
      { path: 'pitch-competitions', Component: PitchCompetitions },
      // The business playbook lived under the Business group; it's on the playbooks shelf now.
      { path: 'business/playbook', loader: () => redirect(BUSINESS_PLAYBOOK_HREF), HydrateFallback: PageLoading },
      { path: 'business/playbook/:slug', loader: ({ params }) => redirect(`${BUSINESS_PLAYBOOK_HREF}/${params.slug ?? ''}`), HydrateFallback: PageLoading },
      { path: 'founders', Component: Founders },
      { path: 'founders/apply', Component: FoundersApply },
      { path: 'wins', loader: () => redirect('/compete/wins'), HydrateFallback: PageLoading },
      {
        path: 'wins/:slug',
        Component: WinDetail,
        loader: async ({ params, request }) => onName(params.slug, await fetchWinPage(params.slug, request.signal), (page) => winPath(page.win)),
        HydrateFallback: PageLoading,
        // Detail pages: like LoadError, but a missing or unpublished row gets a not-found state.
        ErrorBoundary: WinLoadError,
      },
      // The wins are its last line; without them the page still stands.
      {
        path: 'track-record',
        Component: TrackRecord,
        loader: ({ request }) => fetchContent('wins', request.signal).catch(() => []),
        HydrateFallback: PageLoading,
      },
      // The playbooks shelf, then each playbook and its guides.
      { path: 'playbooks', Component: Playbooks },
      { path: 'playbooks/hackathons', Component: Playbook },
      {
        path: 'playbooks/hackathons/:slug',
        // Lazy, so the guides' long text loads only when someone opens one.
        lazy: { Component: async () => (await import('./pages/Guide')).Guide },
        HydrateFallback: PageLoading,
      },
      { path: 'playbooks/startups', Component: BusinessPlaybook },
      { path: 'playbooks/startups/:slug', Component: BusinessGuide },
      // It was the business playbook first.
      { path: 'playbooks/business', loader: () => redirect(BUSINESS_PLAYBOOK_HREF), HydrateFallback: PageLoading },
      { path: 'playbooks/business/:slug', loader: ({ params }) => redirect(`${BUSINESS_PLAYBOOK_HREF}/${params.slug ?? ''}`), HydrateFallback: PageLoading },
      // The hub: BU's programs for builders, and a way to the playbooks.
      { path: 'resources', Component: Resources },
      // The hackathon playbook lived under the hub; old links follow it to the shelf.
      { path: 'resources/playbook', loader: () => redirect(PLAYBOOK_HREF), HydrateFallback: PageLoading },
      { path: 'resources/playbook/:slug', loader: ({ params }) => redirect(`${PLAYBOOK_HREF}/${params.slug ?? ''}`), HydrateFallback: PageLoading },
      // A BU program's page (/resources/spark, /resources/innovate). Anything else here is a guide
      // from before the playbook had its own page, so old links follow it there.
      {
        path: 'resources/:slug',
        loader: ({ params }) => (ORGS.some((org) => org.slug === params.slug) ? null : redirect(`${PLAYBOOK_HREF}/${params.slug ?? ''}`)),
        Component: OrgPage,
        HydrateFallback: PageLoading,
      },
      { path: 'events', Component: Events, loader: ({ request }) => fetchContent('events', request.signal), ...dataRoute },
      {
        path: 'events/:slug',
        Component: EventDetail,
        loader: async ({ params, request }) =>
          onName(params.slug, await fetchEventPage(params.slug, request.signal), (page) => eventPath(page.event)),
        HydrateFallback: PageLoading,
        ErrorBoundary: EventLoadError,
      },
      {
        path: 'about',
        // Who runs Proto and the roles open now come from the board page's data, and the next
        // night from the events. If those can't load, the page still shows, just without them:
        // it's mostly its own words, so a failed fetch shouldn't cost the whole page.
        loader: ({ request }) => fetchAbout(request.signal).catch(() => null),
        lazy: { Component: async () => (await import('./pages/About')).About },
        HydrateFallback: PageLoading,
      },
      { path: 'board', Component: Board, loader: ({ request }) => fetchBoardPage(request.signal), ...dataRoute },
      // The open roles are at the board page's foot now; each still has its own page with its application.
      { path: 'roles', loader: () => redirect('/board#roles'), HydrateFallback: PageLoading },
      {
        path: 'roles/:slug',
        Component: RoleDetail,
        loader: async ({ params, request }) => onName(params.slug, await fetchRolePage(params.slug, request.signal), (page) => rolePath(page.role)),
        HydrateFallback: PageLoading,
        ErrorBoundary: RoleLoadError,
      },
      { path: 'join', Component: Join },
      { path: 'privacy', Component: Privacy },
      { path: 'terms', Component: Terms },
      { path: '*', Component: NotFound },
    ],
  },
  ...adminRoutes,
])

export default function App() {
  return <RouterProvider router={router} />
}
