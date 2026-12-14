# bu-proto

The site for **Proto** (working name), a BU-sponsored home base for students who make things, built with React, TypeScript, React Router and Vite. The concept behind every page is in [`docs/concept.md`](docs/concept.md).

The background is an ASCII field: the gradient from the reference design rendered as monospace characters that drift and shimmer on their own. The cursor's wind slides the characters around and rewrites the ones along its path into a Stable-Fluids trail of `○ > _` glyphs that dissolves within about a second. The gradient's colors never move with the cursor.

## Run it

Requires Node 20.19+ or 22.12+.

```bash
npm install
cp .dev.vars.example .dev.vars   # secrets for local dev; see Admin portal
npm run db:migrate               # create and seed the local D1
npm run dev                      # http://localhost:5173
```

`npm run dev` runs the site and the API together: the Cloudflare Vite plugin runs `worker/` in the Workers runtime with a local D1 (stored in `.wrangler/state`), so it behaves the way production does.

| Script | What it does |
| --- | --- |
| `npm run dev` | Site and API with hot reload, local D1 |
| `npm run build` | Typecheck (`tsc -b`) and production build of the site and the Worker |
| `npm run preview` | Build, then serve the production build locally |
| `npm run typecheck` | Typecheck only |
| `npm run lint` | Oxlint |
| `npm run db:migrate` | Apply `migrations/` to the local D1 |
| `npm run cf-typegen` | Regenerate `worker/worker-configuration.d.ts` after changing `wrangler.jsonc` or `.dev.vars` |
| `npm run discord:commands` | Register the Discord bot's slash commands in the Proto server (see *Setting up the Discord bot*) |
| `npm run deploy` | Build, migrate the production D1, deploy the Worker |

## Pages

| Route | Page |
| --- | --- |
| `/` | Home: hero, the three tracks, the rhythm, next event and build night, upcoming deadlines, latest wins, the Founders Circle, join |
| `/hackathons` | Upcoming hackathons as a departures board |
| `/grants` | The microgrant fund: coming soon, the plan, and an interest list (not an application) |
| `/founders` | The Founders Circle: the one part of Proto by application, for founders already building. The whole page is the field, full screen (a living floor of points with the Circle rising as a mint ring at its center, each run opening on the Proto mark, then Saturn, a trefoil knot, a galaxy, a double helix and a rocket, with a rare find now and then (`FINDS` in `src/components/field3d.ts`); drawn in 3D with three.js where the browser can, flat otherwise), with the name, a line and the status over it, its "By application." underlined as the way in. That and the ring go to `/founders/apply` |
| `/founders/apply` | The application: a smaller band of the same 3D field beside the title, and the form on a rounded dark sheet. Applications land in the admin portal, where each moves from new to interview to a decision |
| `/wins` | Win cards: photo, project, placement, team, Devpost |
| `/track-record` | Logo walls: where members have worked, sponsors, partners, other wins |
| `/resources` | The resources hub: a card each for the playbook, Spark! and Innovate@BU |
| `/resources/spark`, `/resources/innovate` | A BU program's page: what it is, where and when, what to go there for, its programs |
| `/resources/playbook` | The playbook index; each guide is at `/resources/playbook/<slug>` (old `/resources/<slug>` links redirect) |
| `/events` | Upcoming events with RSVP |
| `/board` | The board |
| `/roles` | The parts of Proto that need someone, as a sign-up sheet; each role's page (`/roles/<id>`) has its write-up and the application form |
| `/join` | What you get, the sign-up form and the Discord |

Anything else renders the 404 page. Every route is a client-side route; the Worker serves `index.html` for any path that isn't a file or under `/api` (`not_found_handling` in `wrangler.jsonc`), so deep links work on refresh.

The portal lives at `/admin`; see [Admin portal](#admin-portal).

## Admin portal

`/admin` is where the team edits events, hackathons, wins and roles (and who holds each); looks after members, the fund interest list and role applications; reads an event's RSVPs; emails people (lists from Compose, one person at a time from the Inbox, where Claude drafts the replies); asks people for things; and decides who else gets in. It's a separate, lazy-loaded part of the app with its own layout (no ASCII field), so none of it ships to public visitors.

**Who gets in.** Sign-in is Google only (any Google account: Gmail, or BU's Google Workspace). Emails in the `ADMIN_EMAILS` secret (comma-separated) are owners: always allowed, never removable in the portal. Owners and admins add everyone else on the Access page, by email; the new person gets an email with the sign-in link (*Resend email* in their row's dialog sends it again, at most every 10 minutes). They must sign in with a Google account whose verified address is exactly that email. Removing someone ends their sessions right away.

**Levels and areas.** Everyone signed in can read everything; their level decides what they can change. Owners and **admins** change everything (every admin added before levels existed is an admin). The **board** changes shared work plus its areas: *Partnerships* (the Pipeline, an org's logo-wall spot), *Fund* (fund requests), *Community* (events and their guests, hackathons, their imports, list email) and *Scouting* (wins, the Devpost import); someone holding two board roles gets both. The **team** (scouts, event helpers) changes shared work only: people, contacts, orgs, interactions, follow-ups, intros, asks, the Inbox, Proto facts, members' notes, sign-up triage, check-in and pictures. Roles, who holds them, applications and Access itself are for presidents, owners and admins. **Most access comes from roles** (below): holding one gives its tier's level and, for the board, its areas ([`effectiveAccess`](shared/access.ts)). The Access page sets a floor under that by hand (for someone helping without a role); nobody can change their own. The Worker checks every write ([`worker/lib/access.ts`](worker/lib/access.ts) maps each route to what it needs, and answers 403 otherwise), and the portal disables the buttons someone can't use, with a note on who can. Sessions are an HttpOnly cookie holding a random token (only its SHA-256 is stored) and last 14 days. Every state-changing API request must come from the site's own origin.

**Local sign-in.** Under `npm run dev`, on localhost, the Google button skips Google and signs you straight in as the first email in `ADMIN_EMAILS` (or `you@localhost` when that's empty). It's behind `import.meta.env.DEV`, which Vite compiles to `false` for production, so none of it ships.

**Roles are the one source of truth for positions.** Every position in Proto, from Co-President to Scout, is a row under Roles, and that's the only place its name is written: the board page, the Access page, the Team page, emails Claude drafts and the MCP tools all read it from there. Each role has a **tier**: *President* (full access, makes roles and puts people in them), *Board* (on `/board`, with the areas it looks after ticked on the role) or *Team* (shared work, not on `/board`). **People in this role**, under the role's editor, is who holds it: pick someone in the portal, add someone new by email (they're added to the portal as team and emailed), or type just a name for someone without an account yet (shown on the site, can't sign in; *Link to an account* later). Holding a role gives its access at once; taking someone out takes it away. Proto always keeps a president once it has one, and only an owner takes themselves off a president role. Board seats carry their pitch on the row too (headline, what you own, what you get, the first 30 days, who it suits), so renaming a role can't lose it. Presidents make new roles on the fly the same way: New role, pick the tier and areas, add people.

**Profiles and the Team page.** Everyone in the portal has a profile (sidebar → *Your profile*). The public half (name, photo, headline, links) is their card on `/board` while they hold a president or board role. The rest (BU email, personal email, phone, Discord, GitHub) is only on the **Team** page: the contact sheet of everyone in the portal and every role holder, filterable by board and team roles, with *Copy sign-in emails*, *Copy BU emails* and a CSV for adding people to a drive, an invite or a group. Presidents can fix someone's public half (their photo, say); how to reach someone is theirs to set.

**Posting a role.** A role is posted under Roles: a title, one or two lines, the time it takes, an optional apply-by day, the write-up, and optionally up to five questions of its own for applicants. Every application asks for a name, BU email, year, an optional link and a résumé (PDF). Published roles show on `/roles`; one past its apply-by day leaves the list and its form closes. Adding the first person to a role ticks **Filled** (or tick it yourself): it leaves `/roles`, and its page stays up saying it's filled, without the form. A president or board role is also an open seat on `/board` (and listed on `/about`) until it's filled, so posting, renaming or filling a seat is all done on the role. Applications land under Roles → Applications, each with the résumé to open, a status (new, reviewing, accepted, declined) and private notes, and can be downloaded as a CSV. Marking one accepted while its role is still open offers to put that person in the role (or just mark it filled). The applicant gets a confirmation email and the owners a note; nothing tells an applicant their status, so someone has to write to them. Applying again for the same role with the same email replaces the earlier answers.

**Email.** The Email page sends through [Resend](https://resend.com) to all members, one track, an event's RSVPs, or the fund list by status. Subject and body take variables (`{{name}}`, `{{fullName}}`, `{{email}}`, `{{track}}`, and `{{event}}`, `{{eventDate}}`, `{{eventTime}}`, `{{eventPlace}}` for event emails), and the live preview renders exactly what each real recipient will get. Member emails carry a one-click unsubscribe link. Every send is logged with its counts. Without `RESEND_API_KEY` nothing leaves: emails are printed to the dev server console and the campaign is marked *logged*.

**Inbox.** The Inbox (Email → Inbox, `/admin/email/inbox`) is one-to-one email, kept apart from Compose's list emails. Mail to any address at proto.boston arrives through Resend's webhook (`POST /api/inbound/resend`, [`worker/routes/inbox.ts`](worker/routes/inbox.ts)) and lands on its conversation: every email we send has a reply address of its own conversation (`reply-<id>-<token>@proto.boston`), and an email's In-Reply-To / References, or its sender and subject, are the fallbacks. Claude reads each email as it arrives: a line on what it says and asks, whether it needs a reply, whether it's automatic or spam (spam is filed under Done), and for a reply to an ask, whether it gives us what we asked for and what's still missing. Open a conversation and press **Draft with Claude**: it writes the reply from the conversation, Proto facts, the contact's notes and your *Notes for Claude*, asks what it doesn't know instead of guessing, and the draft stays on the conversation for any teammate. Edit it and press Send (⌘↵); it goes from "<your name> from Proto" in the same thread. Tabs sort conversations into To do, Waiting (on them) and Done; the sidebar counts the unread ones; the keys are j / k, Enter, r (reply), e (done) and / (search). Received files download through the portal (`Content-Disposition: attachment`, never shown inline), and an email's formatted original only ever renders in a sandboxed frame with remote images blocked. Until receiving is set up (see *Setting up Resend*), replies go to the teammate who sent the email instead.

**Asks.** Asks (Email → Asks, `/admin/email/asks`) are emails to one person or office we need something from: a room from Spark!, a form back from a sponsor, an answer from a BU office. Say who it's to and what's needed in a sentence or two. Claude ([`worker/lib/claude.ts`](worker/lib/claude.ts)) writes the email in Proto's voice from **Proto facts** (Email → Proto facts), the contact's notes, the events and board in D1, and what the teammate said. It never makes a fact up: what it doesn't know it asks under the draft, and an answer about Proto itself (its advisor, its address) is kept as a fact so it's never asked twice. Anyone can edit the draft, answer the questions, write *Notes for Claude* and press **Redraft**. **Nothing is sent until someone presses Send**: it goes from "<name> from Proto" at `EMAIL_FROM`'s address with the teammate who made the ask on Cc, and starts the ask's conversation in the Inbox. When a reply comes in, the ask shows it with Claude's take (gives us what we asked for, partly, or not yet), the teammate gets a short email saying so, and *Read and reply* opens it in the Inbox. If nobody replies within the ask's follow-up days (5 by default), the daily cron drafts a follow-up and emails the ask's owner that it's waiting; it never sends the follow-up itself. Send can't go out twice: the ask (or conversation) is held while it sends, and Resend's Idempotency-Key comes from the email's own content, so pressing Send again after an error never repeats an email Resend already took. Contacts (Email → Contacts) are saved as asks are made; what you write about each one, Claude reads. Without `ANTHROPIC_API_KEY` the live site can't draft, and `npm run dev` gives a stand-in draft (the request as typed) so the pages can be tried; `POST /api/admin/inbox/dev-receive` (local dev only) drops a made-up email into the Inbox.

**Writing with Claude.** Compose has a *Write it with Claude* box too: say what the email is about and Claude writes it for the list you picked, with that list's `{{variables}}`, from Proto's facts and events; what's already in the composer is what it rewrites, and the toast can undo it. Whatever it can't fill in (a room, a time) is listed under the box instead of guessed. Every email Claude writes (list emails, asks and replies alike) follows the human-writing rules in [`worker/lib/humanWriting.ts`](worker/lib/humanWriting.ts) (from Wikipedia's *Signs of AI writing*): no em dashes, no words like "crucial" or "vibrant", no "not just X, but Y", no "I hope this email finds you well", straight quotes. Claude is told the rules, and each draft is checked in code for the ones a program can see; a draft that breaks one goes back to Claude once with what it broke (`npm test` covers the check).

### Claude and other MCP clients

The portal is also an [MCP](https://modelcontextprotocol.io) server, so Claude Code, Claude Desktop or any MCP client can work in it: "what needs doing today?", "log a coffee with Jane from Acme and remind me to send the deck Friday", "move the Acme deal to talking", "draft a reply to the Spark thread".

**Connect.** In the portal, go to **Access → Claude** (`/admin/admins/claude`) and make a token. It's shown once, with the command for Claude Code:

```bash
claude mcp add --transport http proto https://proto.boston/api/mcp --header "Authorization: Bearer proto_mcp_…"
```

Any client that takes a remote server with headers works the same way: URL `https://proto.boston/api/mcp`, header `Authorization: Bearer <token>`.

**What a token can do.** It acts as the teammate who made it, with their level and areas *as they are at each request*, so it never does more than they could in the portal today, and removing someone from Access stops their tokens at once (and deletes them). A **read-only** token sees only the tools that change nothing. Tokens last 30, 90 or 365 days, up to ten per person, and are revoked on the same page. Only their SHA-256 is stored. Over MCP you can't change who has access or make tokens; that stays in the portal.

**How it works.** `POST /api/mcp` ([`worker/routes/mcp.ts`](worker/routes/mcp.ts)) speaks MCP's Streamable HTTP, stateless, with plain JSON answers (no sessions, no server-sent stream). Each of its ~100 tools ([`worker/mcp/tools.ts`](worker/mcp/tools.ts)) calls one of the portal's own `/api/admin` routes in-process as the token's teammate, so validation, the level-and-area checks in [`worker/lib/access.ts`](worker/lib/access.ts), Claude's drafting rules and the email guards all apply exactly as they do in the portal. The tools' input schemas are the same zod schemas the routes validate with (`shared/api.ts`, `shared/crm.ts`), so a new field shows up in both. The tools cover Today and the Inbox queue; people, members, orgs, the Pipeline, interactions, follow-ups and intros; events, hackathons, wins and roles (create, partial update, delete), who holds each role, RSVPs and guests; the Team contact sheet and profiles; the Discord server (channels, messages, members, roles, posting, Sync to Discord); fund requests, applications and board interest; list email (count, draft, preview, test, send), conversations, asks and Proto facts; the hackathon, event-page and Devpost imports; and who has access (read only).

**Email stays a person's call.** Only `send_list_email`, `send_reply`, `send_ask` and `send_test_email` send anything. They're marked destructive, and the server's instructions tell the model to show the exact recipients, subject and body and wait for a yes. Drafting (`draft_reply`, `draft_ask`, `draft_list_email`) saves a draft and sends nothing, as in the portal. Email and form text from outside Proto is handed to the model as data, and a received email's raw HTML is left out. The same goes for Discord: messages, names and nicknames are written by members of the server, and the tools say so. `send_discord_message` is marked destructive too, and the model is told to show the exact channel and text first.

To try it locally, run `npm run dev`, make a token at `http://localhost:5173/admin/admins/claude`, and point the client at `http://localhost:5173/api/mcp`.

### The Discord bot

The Proto bot lives in the Proto Discord server with no process of its own. The Worker calls Discord's REST API with the bot token ([`worker/lib/discord.ts`](worker/lib/discord.ts)) when someone asks, and answers the bot's slash commands at `POST /api/discord/interactions` ([`worker/routes/discordInteractions.ts`](worker/routes/discordInteractions.ts)). It only ever acts in the server `DISCORD_GUILD_ID` names.

- **From the portal and MCP** (`/api/admin/discord/*`, [`worker/routes/discord.ts`](worker/routes/discord.ts)): anyone signed in can list channels, read recent messages, list members and roles. Posting a message is for the board and up (plain text, and it never pings anyone: `allowed_mentions` is empty). Making a role (always with no permissions), giving or taking a role, mapping portal roles and syncing are for presidents, owners and admins. The portal won't hand out a Discord role with server-admin permissions or one an integration manages.
- **Roles.** On a role's page, *Discord role* picks the Discord role that goes with it (`roles.discord_role_id`). **Sync to Discord** (Team page, or Access → Discord) gives every holder of a mapped role that Discord role, finding them in the server by the Discord username on their profile (then their Discord display name or server nickname, if only one member has it). It reports who was matched, who was given the role and who couldn't be found. It only adds roles; it never takes one away.
- **Slash commands.** `/win url:<devpost project>` makes the project an unpublished win draft through the same code as the portal's Win import ([`worker/lib/devpostImport.ts`](worker/lib/devpostImport.ts)), with who sent it in on the draft. `/github username:<name>` saves it on the portal profile whose Discord username matches the sender; with no match it tells them to set their Discord username on Your profile. Replies are only seen by the sender.
- Without `DISCORD_BOT_TOKEN` or `DISCORD_GUILD_ID`, every Discord route answers 503 "Discord isn't connected yet", and Access → Discord shows what's missing. A 429 from Discord is waited out once, then reported.

### Setting up the Discord bot

1. In the [Discord Developer Portal](https://discord.com/developers/applications), make a New Application called Proto. From General Information copy the **Application ID** and the **Public Key**.
2. Under **Bot**: Reset Token and copy it; turn on **Server Members Intent** and **Message Content Intent**; turn off Public Bot.
3. Secrets: `npx wrangler secret put DISCORD_BOT_TOKEN` and `npx wrangler secret put DISCORD_PUBLIC_KEY`. The ids aren't secret: put the server id (Developer Mode on, right-click the server, Copy Server ID) in `DISCORD_GUILD_ID` and the Application ID in `DISCORD_APP_ID`, under `vars` in `wrangler.jsonc`, and merge to main.
4. **Invite the bot** with the link on Access → Discord (scope `bot applications.commands`, permissions View Channels, Send Messages, Read Message History, Add Reactions and Manage Roles, which is `268504128`). In Server Settings → Roles, drag the bot's role above every role it should hand out.
5. Under General Information, set the **Interactions Endpoint URL** to `https://proto.boston/api/discord/interactions` and save (Discord checks it on the spot, so the public key must be deployed first).
6. Register `/win` and `/github` in the server: **Access → Discord → Register slash commands** (it uses the Worker's own token), or from a checkout: `DISCORD_APP_ID=… DISCORD_GUILD_ID=… DISCORD_BOT_TOKEN=… npm run discord:commands` (Node 22.18+). Run it again whenever `SLASH_COMMANDS` in [`shared/discord.ts`](shared/discord.ts) changes.

Locally the four keys go in `.dev.vars` (empty by default, so the portal shows the not-connected states). A token there acts on the real server it names.

### Setting up Google sign-in

In the [Google Cloud Console](https://console.cloud.google.com/):

1. **Project:** create one (e.g. "Proto"), or pick an existing one.
2. **OAuth consent screen** (Google Auth Platform → Branding / Audience / Data access):
   - User type **External**.
   - App name **Proto**, a user support email, and a developer contact email.
   - Authorized domain `proto.boston`; homepage `https://proto.boston`; privacy policy `https://proto.boston/privacy`; terms of service `https://proto.boston/terms`.
   - Scopes: `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile` (`openid email profile`). These are non-sensitive, so no Google review is needed.
   - While the app is in **Testing**, only the test users you list can sign in. Either add every admin as a test user, or **Publish app** (Audience → In production) so any Google account can reach the sign-in; the admin list still decides who gets in.
3. **Credentials** (Clients → Create client): type **Web application**, with authorized redirect URIs
   - `https://proto.boston/api/auth/callback`
   - `http://localhost:5173/api/auth/callback`
4. **Secrets:** copy the client id and secret, then
   ```sh
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   npx wrangler secret put ADMIN_EMAILS     # e.g. you@gmail.com,cofounder@bu.edu
   ```
   For local dev the same keys go in `.dev.vars`. `npm run dev` never calls Google (see *Local sign-in*); to try the real flow locally, put the client id and secret in `.dev.vars` and run a production build on the port the redirect URI names: `npx vite build && npx vite preview --port 5173`.

The flow is OpenID Connect's authorization code flow with PKCE, `state` and `nonce`. The Worker reads the verified email from Google's ID token once and never stores Google's tokens.

### Setting up Resend

1. In Resend, add the sending domain and the DNS records it shows (SPF and DKIM, usually on a `send.` subdomain), and wait for *Verified*. Add a DMARC record (`_dmarc` TXT, e.g. `v=DMARC1; p=none;`) too; Gmail and Yahoo expect it from bulk senders.
2. `EMAIL_FROM` in `wrangler.jsonc` is `Proto <hello@proto.boston>`, so the domain to verify is `proto.boston`. `EMAIL_REPLY_TO` is optional.
3. Create an API key and `npx wrangler secret put RESEND_API_KEY` (the site already has one; the Inbox uses the same key). It needs **Full access** for the Inbox, which reads the email it receives; with a sending-only key, sending works and the webhook logs that it can't read the mail. Leave it empty in `.dev.vars`.
4. **Receiving, for the Inbox.** On the domain's page in Resend, turn on *Enable Receiving* and add the MX record it shows at the DNS host (Cloudflare). proto.boston has no other mail records, so it can go on the root domain, and every address at proto.boston then reaches Resend.
5. In Resend → Webhooks, add `https://proto.boston/api/inbound/resend` with the **email.received** event, copy its signing secret (`whsec_…`) and `npx wrangler secret put RESEND_WEBHOOK_SECRET`. From then on replies come back to the Inbox; without the secret the webhook answers 404 and replies go to whoever sent the email.

Sends go out in batches of 100 inside the request, which is fine for a few thousand recipients; a much bigger list would want a Queue.

### Setting up Claude

1. In the [Claude Console](https://platform.claude.com), make an API key for Proto (Settings → API keys). Every draft, and the reading of every email the Inbox receives, is billed to that key's account; a draft is a request to `claude-sonnet-5-5` ($2 per million tokens in, $10 out), about a cent or two, and a reading is a request to `claude-haiku-5-5` ($0.10 in, $0.50 out), a small fraction of a cent. Both are set at the top of [`worker/lib/claude.ts`](worker/lib/claude.ts). A spend limit on the workspace keeps it in check.
2. `npx wrangler secret put ANTHROPIC_API_KEY`, unless the site already has it under that name (`npx wrangler secret list` shows the names). Leave it empty in `.dev.vars` unless you want real drafts locally (they bill the same way).

## Content

Events, hackathons, wins and roles live in D1 and are edited in the portal at `/admin`. The pages load them from `GET /api/content/<resource>` (published rows only), and `/board` from `GET /api/board` (president and board roles with whoever holds them, public profile fields only, never an email) through route loaders in `src/App.tsx`. Every row has a **Sample content** box: while it's ticked the item renders with a small **sample** tag, so fake hackathons, wins or people can't ship unnoticed. Untick it only once the item is real and checked.

All other copy lives in `src/content/`, one typed file per page plus `site.ts` for the brand, the nav and build night's time and place. Copy that's made up there carries `placeholder: true` and gets the same tag. `trackRecord.ts` takes real, verified logos only and has no samples on purpose.

The forms post to the Worker: `/join` to `POST /api/join`, the `/grants` interest list to `POST /api/fund-interest`, a role's application (the board's open seats included: each seat's button on `/board` goes to its role page) to `POST /api/roles/:id/apply` (a multipart form, since it carries a résumé: a PDF of up to 5 MB, kept in D1 in 1 MB parts because D1 holds at most 2 MB in one value), and RSVPs on `/events` to `POST /api/events/:id/rsvp` (remembered in the browser, so the button stays "going"). The browser validates first; the server's per-field messages show under the matching field. Each form carries a hidden `website` honeypot.

## Using the field

- **Move the cursor.** The characters slide with the wind and ease back into place. Along your path they turn into `○ > _` and dissolve back into the field within about a second. The trail uses the background's own grid at whatever glyph size is set.
- **Click.** An expanding shockwave.
- **Leave it alone.** The field keeps breathing: the gradient sways slowly, glyphs shimmer, and every few seconds a patch of characters swells sideways and settles.
- With `prefers-reduced-motion`, the field renders once and the simulation stays off.

## Layout

```
src/
  App.tsx                the routes; every page renders inside Layout
  ascii-field/           background engine (plain TypeScript) and its React wrapper
    AsciiField.tsx       <AsciiField>: owns the canvas and the engine's lifecycle
    engine.ts            animation loop, input and resize handling; lays the trail into the grid
    fluid.ts             Stable-Fluids solver: the trail's fog and the wind that slides the characters
    renderer.ts          renderer interface, glyph atlas, WebGL2-or-Canvas-2D choice
    webglRenderer.ts     draws every pixel in one fragment shader (the normal path)
    canvasRenderer.ts    Canvas 2D fallback for browsers without WebGL2
    ambient.ts           the gradient's slow sway and the glyph tint
    gradient.ts          bilinear sampling of the colormap
    colormap.ts          48×30 gradient sampled from the reference design
    noise.ts             value noise that picks ○ or > inside the trail
    textClearing.ts      keeps the trail off text marked data-fog-clear
    settings.ts          settings type, defaults and every tuning constant
  admin/                 the portal at /admin: shell, sign-in, dashboard, editors, people and email pages
  components/
    Layout.tsx           mounts the field once, the top bar, the page and the footer
    TopBar, NavMenu, MenuSheet, Footer, Hero, ScheduleCard, PageIntro, SampleTag, Form, RouteStates, IconButton, icons
    ui.module.css        shared glass panels, buttons, the sample tag and the page intro
  content/               all copy, one typed file per page (see Content)
  lib/content.ts         fetches the D1 content for the route loaders
  lib/dates.ts           formatting and countdowns for the ISO dates in content
  pages/                 one component and CSS module per route
shared/
  api.ts                 the API contract: every endpoint's types, zod input schemas, the content field specs
  constants.ts           plain values (tracks, years, statuses) the public site can import without zod
worker/
  index.ts               the Hono app: same-origin check on /api, admin session check on /api/admin
  routes/                auth, admins, content, public forms, people (members, fund, role applications, stats), email, asks, inbox, team (role holders, profiles, the Team page, /api/board)
  lib/                   sessions, validation, content mapping, roles (holders, profiles, the board), Resend, the email template; asks and the inbox: Claude, threading, the webhook's signature
migrations/              D1 schema and the sample content seed
wrangler.jsonc           the Worker, its assets, D1, the form rate limiter, vars
```

`AsciiField` has no dependency on the rest of the page. Drop it into any layout:

```tsx
<AsciiField settings={DEFAULT_FIELD_SETTINGS} className="field" />
<h1 data-fog-clear>The trail fades out around this text</h1>
<a data-fog-clear="box">…and around this whole button</a>
<div data-fog-ignore>Clicks in here don't trigger the shockwave</div>
```

## How the field works

**Background.** Each cell of a monospace grid takes its character from the gradient's brightness at that cell, read bilinearly from a 48×30 colormap and mapped onto the ramp (default `.,:;'-~=+<>*xo%#@`). A column wave at the reference's rib spacing (about 67 ribs across) imitates its fluted glass. Glyphs are tinted with the gradient under them, lifted toward white so they read as texture over a wash of the same gradient on a dark ground.

**Ambient motion.** The gradient sways slowly (about 1% of the viewport, over roughly 20 seconds), each glyph shimmers faintly, and every couple of seconds a swell slides a patch of characters a few pixels and lets it settle. Two layers of value noise also roll through the field, pushing each character up or down the ramp, while the fluted-glass ribs slide sideways. These waves ease off behind elements marked `data-fog-clear`, and `DEFAULT_FIELD_SETTINGS.drift` sets their strength (0 turns them off).

**Trail.** The trail follows the reference fog's math. A Stable Fluids solver runs diffuse, project, advect and project each frame. Each pointer move adds the pointer's velocity as force and deposits fog with a smoothstep brush that grows with speed; the fog is laid every half brush along the move, so fast flicks and slow frames still leave an unbroken trail. A click starts four rings that ease outward together. Fog drifts with the wind and decays as `exp(−1.2·dt)`.

For each cell the fog covers, `luma = texture × min(density, 1)` runs through contrast, gamma, invert and quantize to give `○`, `>`, `_` or blank. Density decides whether a glyph exists at all, and a slowly scrolling noise texture decides which one. Those glyphs replace the background's characters in the same cells, at the same size, and a veil dims the characters beneath the fog by up to 60% so the trail reads clearly. The fluid grid and the brush scale with the glyph size (the reference uses 11px characters), so the trail keeps its proportions at any setting.

**Character push.** A fraction of the wind (the panel's *Character push*, 25% by default) carries a second field: where each character sits relative to its home. The shader slides every glyph by that amount, blurred over about 20px so the grid moves as one smooth sheet, and capped so a glyph never stretches by more than 40% and the grid never folds. Characters ease back home at 2.5/s, and the wind calms down half a second after the pointer stops. The colors are always the gradient at the pixel itself, so nothing about the gradient moves with the cursor.

**Rendering.** The CPU runs the fluid and writes 4 bytes per cell for the cells the fog touches, plus the slide field. One WebGL2 fragment shader then does the rest per pixel: the swaying gradient, which character has slid over the pixel, that character's glyph (picked from the brightness at its home), the trail glyph, the tint and the wash. Where WebGL2 isn't available, a Canvas 2D renderer draws the same field with the glyphs picked on the CPU and held in place. When nothing moves, the solver sleeps until the next stroke, click or swell.

**Readability.** Elements marked `data-fog-clear` (their text lines) or `data-fog-clear="box"` (their whole box) are rasterized onto the character grid and blurred, and the trail steps back from them. The engine re-measures on resize, scroll, font loads and when the marked elements change size.

## Tuning

Every constant lives in `src/ascii-field/settings.ts`. Start with these:

| Constant | Default | Effect |
| --- | --- | --- |
| `FOG.HOVER_RADIUS` | 13 | Brush radius in px at 11px glyphs (scales with glyph size); grows by up to `FOG.DRAG_MAX` with speed |
| `FOG.FORCE_SCALE` | 0.5 | How much of the pointer's velocity becomes wind |
| `FOG.DEN_DISSIP` | 1.2 | How fast the trail fades; lower lingers longer |
| `FOG.DIFFUSION` | 0.7 | Velocity diffusion per frame; higher keeps the trail closer to the path |
| `FOG.TEX_SHAPE` | 1.8 | Ratio of `○` to `>`; lower gives more `○` |
| `FOG.VEIL` | 0.6 | How much the characters under the trail are dimmed |
| `FOG.SPLASH_RANGE` | 170 | Shockwave reach in px at 11px glyphs |
| `FIELD.PUSH_RELAX` | 2.5 | How fast pushed characters return home, per second |
| `FIELD.WARP_BLUR` / `WARP_LIMIT` | 20 / 0.4 | Smoothness of the slide (px) and the most a glyph may stretch |
| `FIELD.GUST_SLIDE` / `GUST_EVERY` | 14 / 2.4 | Ambient swells: how far (px) and how often (s) |
| `FIELD.SWAY_X` / `SWAY_Y` | 0.01 / 0.008 | Ambient sway of the gradient, as a fraction of the viewport |
| `FIELD.DRIFT_AMOUNT` / `DRIFT_FLOW` | 0.16 / 0.22 | Character waves: how far they swing density, and how fast they travel |
| `FIELD.RIBS_ACROSS` | 67 | Fluted-glass ribs across the viewport |

The defaults behind the panel's controls are `DEFAULT_FIELD_SETTINGS` in the same file.

## Deploys

It's one Cloudflare Worker: Workers Static Assets serve the built site, and only `/api/*` (plus `/privacy`, `/terms` and the portal at `/admin`) runs the Worker.

**Deploys are automatic.** Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm ci`, lint, build, apply any new files in `migrations/` to the production D1, then `wrangler deploy`. If lint, the build or a migration fails, nothing is deployed. Deploys never overlap; a newer push waits for the running one. Pull requests run [`check.yml`](.github/workflows/check.yml) (lint and build, no deploy).

**One-time setup.**

1. In Cloudflare, go to **Manage account → Account API tokens → Create Token → Custom token**, and give it exactly these permissions:

   | Type | Permission | Access | Why |
   | --- | --- | --- | --- |
   | Account | Workers Scripts | Edit | Upload the Worker and its static assets, bindings, cron trigger, version status |
   | Account | D1 | Edit | Apply migrations to the `bu-proto` database |
   | Zone | Workers Routes | Edit | The `proto.boston` custom domain |

   Under **Account Resources** pick this account only (`0bda3a2560ca48711ef7336cc421abed`); under **Zone Resources** pick **Specific zone → proto.boston**. Nothing else is needed: the rate limit binding, the cron trigger and the assets all come with Workers Scripts.
2. In GitHub, go to **Settings → Secrets and variables → Actions → New repository secret** and add `CLOUDFLARE_API_TOKEN` with the token. Optionally add `CLOUDFLARE_ACCOUNT_ID` (as a secret or a variable); without it the workflow uses the account id above.

**Rerun a deploy:** **Actions → Deploy → Run workflow** (branch `main`), or **Re-run jobs** on a past run.

**Logs:** **Actions → Deploy →** the run. The migration step lists what's already applied and what it applies; the last step prints the deployed version (also in the run summary). Live Worker logs: `npx wrangler tail`, or **Workers & Pages → bu-proto → Logs** in Cloudflare.

**Runtime secrets stay in Cloudflare.** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `ANTHROPIC_API_KEY`, `DISCORD_BOT_TOKEN` and `DISCORD_PUBLIC_KEY` are set once with `npx wrangler secret put <NAME>` (see [Setting up Google sign-in](#setting-up-google-sign-in)); deploys keep them and CI never sees them. `EMAIL_FROM`, `DISCORD_GUILD_ID` and `DISCORD_APP_ID` are in `wrangler.jsonc`.

`0002_seed.sql` loads the sample content, all tagged *sample*; replace or delete it in the portal.

**Manual fallback:** `npx wrangler login`, then `CLOUDFLARE_ACCOUNT_ID=0bda3a2560ca48711ef7336cc421abed npm run deploy`.

## Form protection (Turnstile)

The public forms (join, fund interest, role application, RSVP) carry Cloudflare Turnstile, the "Verify you are human" check. It runs with `appearance: 'interaction-only'` on a **Managed** widget: most people never see it, and the checkbox only appears when Cloudflare wants a click. The Worker checks every token with Siteverify (`worker/lib/turnstile.ts`) after the rate limit and before anything is written, and also requires the token's action to match the form and its hostname to be `proto.boston`. The honeypot stays as a second line.

| Value | Where it lives | Notes |
| --- | --- | --- |
| Site key `VITE_TURNSTILE_SITE_KEY` | [`.env.production`](.env.production), committed | Public, it ships in the page. `vite build` reads it; `vite dev` doesn't, and uses Cloudflare's always-pass test key `1x00000000000000000000AA` |
| Secret `TURNSTILE_SECRET_KEY` | Worker secret | `CLOUDFLARE_ACCOUNT_ID=0bda3a2560ca48711ef7336cc421abed npx wrangler secret put TURNSTILE_SECRET_KEY` (paste it at the prompt). Locally leave it empty in `.dev.vars`: `vite dev` then uses the always-pass test secret |

**Without the secret the deployed site refuses every form submission** ("Form protection isn't set up yet", 503) rather than letting them through unchecked. The test secret only exists in dev builds. The widget (**Turnstile → BU Proto forms** in Cloudflare) lists `proto.boston` and `localhost` as hostnames. To see a refusal locally, set `TURNSTILE_SECRET_KEY=2x0000000000000000000000000000000AA` (always fails) in `.dev.vars` and restart `vite dev`.

## Notes

- Inter and JetBrains Mono load from Google Fonts (see `index.html`). The engine waits briefly for JetBrains Mono so its glyph grid starts with the right metrics.
- The seal (`public/proto-seal.svg`) is a filled flat mark, used as-is for the top bar and the favicon.
- Credits: the trail is modeled on the [Fluid ASCII technical note](https://vector-terminal-fluid-demo.pages.dev/), a Codex-style stable-fluids fog. The solver follows Jos Stam, *Stable Fluids* (SIGGRAPH 1999).
