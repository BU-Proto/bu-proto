# bu-proto

The site for **Proto** (working name), a BU-sponsored home base for students who make things, built with React, TypeScript, React Router and Vite. The concept behind every page is in [`docs/concept.md`](docs/concept.md).

The background is a dithered field: a picture for each page (on the landing, a night sky over currents of light rolling across the lower half of the screen, red and white-hot over blue) drawn in fine flat squares of ink, 1.5 px a side, on a grid tilted 14.9°, by the ordered-dither rule measured on the print the look is taken from, with the print's streaked cloud through it. The cursor's wind (a Stable-Fluids simulation) pushes the printed squares themselves along its path, inks and all, and they ease back into place: nothing is lit or dimmed, the dots that are there are only moved.

## Run it

Requires Node 20.19+ or 22.12+.

```bash
npm install
cp .dev.vars.example .dev.vars   # secrets for local dev; see Admin portal
npm run db:migrate               # create and seed the local D1
npm run dev                      # http://localhost:5173
```

`npm run dev` runs the site and the API together: the Cloudflare Vite plugin runs `worker/` in the Workers runtime with a local D1 (stored in `.wrangler/state`), so it behaves the way production does.

The landing's first screen is a night sky over the field's currents, rolling across its lower half (the `swell` picture), with "Anyone can build anything" along the foot in the print's headline face. The cursor stirs it, as on every page: a wind along the pointer's path (a Stable-Fluids simulation, `dither-field/fluid.ts`) pushes the printed cells, inks and all, as one soft sheet, and they ease back home within about a second; nothing is lit or dimmed, and a click sends rings of it out. Scrolling on is one continuous print in the field's own cells, and the first screen is reassembled into the planet over a screen of scroll (transition f, `lib/reassemble.ts`): the line at the foot goes a letter at a time, and the swell's own cells, each in its ink, travel across the lattice and settle into the cover, its lit edge across the top third of the screen and home up its face under it. As the scroll starts the field's cells are read exactly as drawn (the field picture's `read`, copied by the GPU while it goes on drawing), and every lit one becomes a particle; a worker (`lib/reassemble.worker.ts`) matches them, ahead of time for the planet and at once for the swell, down thin lanes fanning out from the planet's middle, the farthest out first, so the red air goes to the planet's air, the crest to its crest and the sea to its face, neighbours stay neighbours and nothing crosses the screen. The top of the swell sets off first and the colour pours down into the shape, each particle a whole cell at every frame, taking on the ink of the cell it lands in on the second half of its way; the field brings the planet's own cell on as each lands (the field picture's `assemble` take), from the air down to the screen's foot, so the end is the cover exactly and the hero's canvas takes it over with the same cells while the field goes to its night. Scrolled back, every particle goes back the way it came. Five other ways stay behind a picker at the lower right for comparison, on the dev server and wherever the address names one (`?transition=a` to `f`, kept in localStorage, switched at once without a reload): a, the swell drawn into a square in the middle that rounds off into a small planet and swells into the cover; b, the swell bent onto the planet's edge as the camera draws back, the planet coming in behind a line running down from its edge; c, the cover opening out of Boston in a hard circle; d, the swell rolling up into the planet's sky like a blind; e, each cell's light passing from the swell's to the planet's as shares of cells (`inkBetween` in `dither.ts`). Without WebGL2 the hero prints the planet over the swell instead, coming in from its edge down behind a front dithered by the matrix. The globe settles on Boston, home, then draws back over the copy and turns east, the light swinging round in front of it and a faint current of weather coming up behind it, while arcs run out from Boston one after another to the cities our builders come from (`WORLD_PLACES` in `src/content/places.ts`, the list to put members' real home cities in), each as the turn brings it into view: great circles lifted off the ground like flights, white lines cased in the night, each flown by a square of the first screen's light in a ring of the ground that lands as the city's pin comes in. Each name sits beside its pin, clear of the pins, of each other and of the copy: home's and the last three cities' (on a phone, the last one's), and the light is let down under the top bar so its name reads. Scrolling on again takes the copy and the arcs away, drains the weather, and turns the globe back west to Boston as night falls on it, the light swinging round behind the planet as it does at the cover. Then the globe comes down on the city (`lib/pixelCity.ts`), its scale growing by equal ratios with the scroll, eased at both ends and quicker through the dark: the region's town lights go out as Boston's own come up in their place, a patch of light with Route 128's ring round it (`METRO` in `lib/bostonMap.ts`) that grows into streets, the river, the bridges and the blocks, until the blocks stand up as buildings. The city is drawn on a sphere of its own seen exactly as the globe is seen, at first the Earth itself, so it lands where the globe has Boston and its light mixes into the globe's sample by sample, in place; then that sphere shrinks to a dome a few kilometres across and the camera leans out over it from a height, so the horizon curves round under the copy, the near buildings are large and lean out, and the far skyline is small and dark along the horizon. Boston is built from coordinates, with no map file (`lib/bostonMap.ts`): the Charles between Cambridge and Back Bay with the Harvard, Longfellow, BU and Zakim bridges, Storrow and Memorial Drives tracing its banks in lights, Back Bay's grid with Commonwealth Avenue's mall, the Prudential and 200 Clarendon over it, downtown's towers, the Common, the Fens and Fenway's lit field, Kenmore's Citgo sign, MIT's Great Dome on the far bank and Harvard Yard up the river, each district on its own street grid. It is printed as the globe is (`lib/cityLight.ts`): buildings in night, dusk and royal with a cyan line where their tops catch the light, the river darker than anything and glinting, and single cells over it: windows lit a floor at a time in white, cyan and a little yellow, the avenues' gold streetlights, and red on the towers' roofs. The four campuses come in one after another, nearest first, each a pin like the globe's with its full name beside it (`CITY_PLACES` in `src/content/places.ts`): Northeastern, Boston University, MIT and Harvard, and the copy comes up in the sky over the city. Settled, the city is painted once and lives slowly, a few windows going off and on, the towers blinking, the river glinting, only its cells printed again a few times a second. Under the screen the night thins out cell by cell into the page. Every mark of it, the globe, its arcs and pins, the traveller, the city and the seam, is a square cell 1.5 px a side on the field's own tilted lattice, in one of the print's inks: the painters (`lib/globeLight.ts`, `lib/travellerLight.ts`, `lib/cityLight.ts`) paint light, and `dither-field/printLayer.ts` prints each canvas's frame in one go by the field's own rule, at the field's own density, on the GPU where it can and on the CPU where it can't; marks of a single cell (the city's windows and lights) go to it as cells, not as pictures. Once the field has drained to the night it stops working out its currents, and draws only its ground. Painting is most of what the held screen costs, so the globe, its night, the route, the traveller and the city are painted off the page's thread (`lib/heroPaint.worker.ts`, a frame's job at a time, `lib/heroPaintClient.ts`), which also makes the globe's maps and the city as the page loads and hands the page a copy of the maps; the page prints what comes back, and lets the field's picture go in the same frame as the first print of the story lands, so the two hand over as one. Without workers it paints everything itself, as before. Type over the print comes and goes a whole letter or line at a time, never in a fade: the line at the foot, which is the page's heading, the copy under the globe and the copy over the city. Under reduced motion nothing is held: the first screen as it stands, then the finished globe with its copy, then the finished city with its campuses and copy, a screen each.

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

Before a release that touches the landing's print, check the GPU and CPU printers against each other in a real browser: with the dev server up and a Chrome started with `--remote-debugging-port`, run `SITE=<dev url> CDP=<devtools url> node scripts/print-smoke.mjs` (it prints the same pictures and single cells both ways at 1, 2 and 3 device px per CSS px, moves them, and loses and restores the GPU context; exit 0 is a pass).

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
| `/events` | Upcoming events: the next one set large, then a month calendar (each day's events beside it, with RSVP, and the whole list under it), then the firesides |
| `/board` | The board |
| `/roles` | The parts of Proto that need someone, as a sign-up sheet; each role's page (`/roles/<id>`) has its write-up and the application form |
| `/join` | What you get, the sign-up form and the Discord |

Anything else renders the 404 page. Every route is a client-side route; the Worker serves `index.html` for any path that isn't a file or under `/api` (`not_found_handling` in `wrangler.jsonc`), so deep links work on refresh.

The portal lives at `/admin`; see [Admin portal](#admin-portal).

## Admin portal

`/admin` is where the team edits events, hackathons, wins and roles (and who holds each); looks after members, the fund interest list and role applications; reads an event's RSVPs; emails people (lists from Compose, one person at a time from the Inbox, where Claude drafts the replies); asks people for things; and decides who else gets in. It's a separate, lazy-loaded part of the app with its own layout (no dithered field), so none of it ships to public visitors.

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

The forms post to the Worker: `/join` to `POST /api/join`, the `/grants` interest list to `POST /api/fund-interest`, a role's application (the board's open seats included: each seat's button on `/board` goes to its role page) to `POST /api/roles/:id/apply` (a multipart form, since it carries a résumé: a PDF of up to 5 MB, kept in the `bu-proto-uploads` R2 bucket), and RSVPs on `/events` to `POST /api/events/:id/rsvp` (remembered in the browser, so the button stays "going"). The browser validates first; the server's per-field messages show under the matching field. Each form carries a hidden `website` honeypot.

## Using the field

- **Move the cursor.** The squares along your path are pushed with the wind and ease back into place within about a second. Nothing lights up or goes dark: the dots that are there move.
- **Click.** An expanding shockwave.
- **Leave it alone.** The field keeps moving: its grain streams one way along the picture's cloud, the picture sways slowly, the landing's currents ripple and weather drifts through them, and a few stars twinkle.
- With `prefers-reduced-motion`, the field renders once and the simulation stays off.

## Layout

```
src/
  App.tsx                the routes; every page renders inside Layout
  dither-field/          background engine (plain TypeScript) and its React wrapper
    DitherField.tsx      <DitherField>: owns the canvas and the engine's lifecycle
    engine.ts            animation loop, input and resize handling; turns the wind into the slide that pushes the print
    dither.ts            the rules: the inks, the 8×8 Bayer matrix, red, green and blue read against it, the sky, the tilted lattice
    shapes.ts            the pictures the field dithers, as light, one per ground (the landing's is swell); shapes.worker.ts paints the moving ones ahead
    fluid.ts             Stable-Fluids solver: the wind that pushes the squares
    renderer.ts          renderer interface, WebGL2-or-Canvas-2D choice
    webglRenderer.ts     draws every pixel in one fragment shader (the normal path)
    canvasRenderer.ts    Canvas 2D fallback for browsers without WebGL2
    detail.ts            the fine cloud every picture is weathered with: one repeating tile, drawn out in streaks
    ambient.ts           the picture's slow sway and the cloud's drift
    gradient.ts          bilinear sampling of a picture
    textClearing.ts      dims the field behind text marked data-fog-clear
    printLayer.ts        prints pictures of light and single cells in the field's own cells, on its lattice, on any canvas, a frame at a time (the landing's hero)
    settings.ts          settings type, defaults and every tuning constant
  admin/                 the portal at /admin: shell, sign-in, dashboard, editors, people and email pages
  components/
    Layout.tsx           mounts the field once, the top bar, the page and the footer
    PixelHero.tsx        the landing's held screens: the swell turning into the globe, the route, and the dive down onto Boston and its four campuses, printed (painters in lib/globeLight, lib/travellerLight, lib/cityLight, run off the page's thread by lib/heroPaint; timing in lib/pixelHero, lib/pixelGlobe, lib/pixelCity; the city itself in lib/bostonMap)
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

`DitherField` has no dependency on the rest of the page. Drop it into any layout:

```tsx
<DitherField settings={DEFAULT_FIELD_SETTINGS} className="field" />
<h1 data-fog-clear>The field dims behind this text</h1>
<a data-fog-clear="box">…and behind this whole button</a>
<div data-fog-ignore>Clicks in here don't trigger the shockwave</div>
<div data-field-floor>The field goes out to plain ground just above this element</div>
<section data-field-cover>An opaque band as wide as the screen: while covers fill it, the field rests</section>
```

## How the field works

**Background.** The screen is a lattice of square cells (`grain` px each), tilted 14.9°, and every cell is one flat ink. The picture under the cells is not a colour but three amounts of light: red, green and blue, each 0 to 1. A cell reads each of the three at its middle against its own rank in the standard 8×8 Bayer matrix: red is on in the cell when the picture's red is over the cell's threshold, green the same, and blue climbs three steps (night, dusk, royal) the same way. What is on picks the ink: red alone is red, red and green yellow, green and blue cyan, all three white. The three share the one matrix, so they nest, which is the print's grain: red with dark gaps and yellow sparks, white with pink sparks and a few dark cells, cyan in royal in dusk. Tone is never a blend, only the share of cells that are on. At the very bottom the matrix is scattered (`TAIL_RANKS`, `TAIL_FLOOR` in `dither-field/dither.ts`): each block's lowest 8 ranks take thresholds of their own, at random between 0.006 and 8/64, so the faintest light thins out as scattered cells down to none, and the edge of a light dissolves into the dark instead of ending on a grid of lone dots. Empty sky is the ground with a little dust: its two lowest ranks, and a fifth and a tenth of the next two, are lit one step up (`SKY.dustRanks`, `SKY.dustStray` in `dither-field/dither.ts`), which is all the texture the dark has; and about one cell in 6000 is a star (`SKY.stars`), each lit for a few seconds and dimmed a step on its own beat.

**Top bar.** The seal and name at the left, the nav pill centred on the screen, Join at the right, all on one centre line and all as tall as the bar (`--bar-h`), so the pill's top and bottom are Join's. The seal is pulled left by its drawing's own margin, so the mark starts on the bar's edge as Join ends on it. The pill's labels and Join's are one size (13px): only Join's fill and weight set it above the links. In the pill one liquid blob marks the page you're on and follows the mouse from item to item (`lib/liquidPill.ts`, drawn by `components/useLiquidPill.ts`): a solid white shape in a layer of its own under a gooey SVG filter (blurred, then its alpha cut off hard), behind the labels. Each frame the nav is told where the blob shows (`--pill-l`, `--pill-r`), and the labels' text is filled navy between the two and light outside, so a word inverts exactly where the white is under it, a letter at a time, the words it passes on its way included. Its two ends are sprung apart, the end ahead on a quick, nearly critical spring and the end behind on a softer one, so it stretches as it travels and gathers itself as it lands, held inside the pill. From nothing it wells up out of a drop too small for the filter to show and swells into the pill; let go with no current page, it shrinks back into one and is gone, with no fade. Keyboard focus and resizes move it at once, touch only ever shows it on the current page, and with reduced motion it is placed, never travels. The chevrons turn over on the same kind of spring (`--spring` in `index.css`, sampled into CSS `linear()`), and Join sinks a little when pressed.

**The pill's menus.** About, Groups and Resources each open a menu (`components/NavMenu.tsx`), drawn after a reference design: a column of separate cards hanging 10px under the pill, in the pill's own material, its translucent navy, hairline edge and blur (`--bar-fill`, `--bar-edge`, `--bar-blur`, set on the pill). The pill's fill and blur sit on its `::before` rather than on the pill itself, because a blur on the pill makes it the backdrop of everything in it, and the cards below it would have nothing to blur. The column is 82% as wide as the pill (the reference's is 74%; this lets the longest page line fit on one line) and lines up with the pill's right end, or with its left end under an item that stands left of where the column would start (About), so a menu is always under its own item. Its first card is the item's `feature` in `content/site.ts`: a few words in small mono capitals at the top, a link with a chevron at the foot, and at the right a crop of the landing's field at its own pixels (`public/nav/`, cut from a screenshot of the landing at 900 by 560 and 2x; without a picture, or if it fails to load, the card is its words alone). Then comes a card for each page under the item, with its name, its line and a chevron. The measures are the reference's scaled to this pill's height, with the type kept at the pill's 13px: cards rounded 12px and 10px apart, the large card 128px tall and the others 48px and up. A card under the pointer or keyboard focus comes up a step lighter, and the page you're on has the accent dot. The column comes down out of the pill as one piece in 200ms on the strong ease-out, a few px and from 97% size with its cards fading in, and goes back in 130ms. A menu opened from the keyboard, or in place of another that is still open, comes at once; with reduced motion the cards only fade. Only one is open at a time, and on a screen too short for it the column scrolls.

The rule was read off the print cell by cell: fed the print's own tone, it gives back the print's red in 98 cells of 100, its green in 98, and its blue step in 82 (98 within one step).

**Pictures.** Each ground has its own picture (`shapes.ts`), painted as light along two ramps taken from the print: a warm one (red, then yellow, then white-hot) and a cool one (night, dusk, royal, cyan, white). The tides are the field's first picture: four currents spread down the left edge that draw into one bundle at the right, on one arc they all sweep along, low on the left and risen clear of the middle, the way the print's bands round its planet; they are also the default, behind the portal's sign-in. The landing's picture is `swell`, the tides as the print has them under a night sky: the whole picture let down into the lower half of the screen and pressed (`sky`), on a flatter arc, the currents rolling in waves all the way across, the blue patched with deep navy (`shadows`), the sea reaching further down before it goes out (`foot`). On a screen taller than it is wide the landing shows the right-hand half of that picture (`span`), not the whole of it pressed narrow. From the top they are the print's order of light, red air thinning into the sky, white-hot, ice and cyan, royal, over a sea that goes out at the foot of the screen, with weather drifting through all of it. Red and blue never touch; white is between them. The other pages keep their light to the right, off the side the copy stands on, and go out to plain ground under the page's intro (`data-field-floor`).

**Grain and cloud.** A picture painted in smooth gradients dithers into the matrix's own regular weave and reads as a grid of squares. The print doesn't: its tone moves at every scale down to a few cells, in streaks drawn out along its bands. So every picture is weathered before it is dithered (`detail.ts`): one 256-texel tile of gradient noise, repeated, read twice at two scales, stretched four to one along a line that rises 10° to the right. It swells and thins light that is part on and leaves alone what is fully on or off, and never changes which of two amounts is the greater, so what nests still nests. It moves light along the scale 1/(1 − light) − 1/light, on which light that is half on moves as far as the cloud says and faint light moves by about the square of itself, so the red air going out into the empty sky falls off at the same pace across the whole screen instead of throwing dots high in one place and going dark early in another. Its strength per channel is set to the print's measure (tone eight cells across against tone thirty-two across: about 0.07 for red, 0.04 for green and blue). The cells are 1.5 CSS px, the size the print's are seen at.

**Ambient motion.** The cloud drifts along its line at 7 cells a second, its finer reading faster, so the grain streams one way and slowly changes shape; because each cell has its own threshold, a swell passing over lights its cells one at a time, in rank order. Under it the picture sways slowly (about 1% of the viewport, over roughly 20 seconds). A moving picture is painted 12 times a second and the renderers blend each painting into the next, so it changes every frame; the paintings are made two ahead in a worker (`shapes.worker.ts`), and only one that isn't back in time is painted on the page's thread. Every couple of seconds a swell slides a patch of cells a few pixels and lets it settle. `DEFAULT_FIELD_SETTINGS.drift` sets the cloud's strength (0 turns it off).

**Wind.** A Stable Fluids solver runs diffuse, project, advect and project each frame. Each pointer move adds the pointer's velocity as force with a smoothstep brush that grows with speed, laid every half brush along the move, so fast flicks and slow frames still push along an unbroken path. A click starts four rings that ease outward together. The print's cells are carried with a share of the wind (`push`, a quarter by default) and ease home at `FIELD.PUSH_RELAX` a second; the slide is blurred over about 20 px so they move as one soft sheet, and scaled back where the wind shears hard so the lattice stretches by at most 40% and never folds. The renderer moves each pixel back to where what it shows sits at rest, so the dots themselves travel: none is lit, dimmed or put out on the way.

**Push.** A fraction of the wind (`push`, 25% by default) carries a second field: where each cell sits relative to its home. The shader slides the lattice by that amount, blurred over about 20px so it moves as one sheet, and capped so it never folds. Cells ease back home at 2.5/s, and the wind calms down half a second after the pointer stops.

**Reveal.** A page can show only part of the field: `setReveal({ level, x, y })` draws the cells nearest a point first, with a ragged edge; past it, the empty sky and its own stars. The landing uses it to bring the field up on load and, once the swell has turned into the planet, to drain it to the night the globe and the city are printed on. Drained all the way, the field skips its wind and its currents and draws only that ground, the stars on their beat. What prints over the field takes its density from it (`watchGeometry` on the field's handle, `watchFieldGeometry` in the layout's outlet, `PrintLayer.setField`), so its cells stay the field's on any screen, and after a move to a screen of another density.

**Rendering.** The CPU runs the fluid and writes 4 bytes per cell of the wake's grid (how much light the cell keeps, how open the sky is, two spare), plus the slide field. One WebGL2 fragment shader does the rest per pixel. Where WebGL2 isn't available, a Canvas 2D renderer draws the same field one pixel per cell, up to 30 times a second, without the slide: it reads the picture's light at nodes eight cells apart, weathers it a block of four cells at a time, and gives each cell its own threshold. When nothing moves, the solver sleeps until the next stroke, click or swell.

**Readability.** Elements marked `data-fog-clear` (their text lines) or `data-fog-clear="box"` (their whole box) are rasterized onto the wake's grid and blurred, and the picture's light behind them comes down to `FIELD.TEXT_LIGHT`. The engine reads where the marked text, the floor and any covers lie on the page when the layout may have changed (a resize, font loads, new content, one of them changing size), and on a scroll only takes away how far the page has scrolled (from Lenis, where the page has it), so scrolling makes it read no layout. Text more than a quarter-screen off the screen isn't measured, and the mask is worked out again only when the cells the text covers change. Elements marked `data-field-cover` are opaque bands as wide as the screen laid over the field (the landing's harbor): while they and the floor cover the whole screen, with a quarter-screen to spare at either end, the field rests, and draws again at once when they don't.

**Art.** Pictures elsewhere on the site are set in a ramp of characters (`lib/glyphArt.ts`) and drawn as blocks of dither squares: by the art font for text (`--font-dither`, built by `node scripts/dither-font.mjs`) and by the canvas sheet for scenes (`lib/glyphAtlas.ts`). Both follow `lib/ditherGlyph.ts`.

## Tuning

Every constant lives in `src/dither-field/settings.ts`; the inks and the dither's rule are in `dither.ts`, the pictures' ramps in `shapes.ts`. Start with these:

| Constant | Default | Effect |
| --- | --- | --- |
| `FOG.HOVER_RADIUS` | 13 | Brush radius in px (at the reference cell); grows with speed |
| `FOG.FORCE_SCALE` | 0.5 | How much of the pointer's velocity becomes wind |
| `FOG.DIFFUSION` | 0.7 | Velocity diffusion per frame; higher keeps the wind closer to the path |
| `push` (a page's setting) | 0.25 | The share of the wind that carries the print's cells; 0 keeps them still |
| `FOG.SPLASH_RANGE` | 170 | Shockwave reach in px |
| `FIELD.PUSH_RELAX` | 2.5 | How fast pushed cells return home, per second |
| `FIELD.WARP_BLUR` / `WARP_LIMIT` | 20 / 0.4 | Smoothness of the slide (px) and the most the lattice may stretch |
| `FIELD.GUST_SLIDE` / `GUST_EVERY` | 14 / 2.4 | Ambient swells: how far (px) and how often (s) |
| `FIELD.SWAY_X` / `SWAY_Y` | 0.01 / 0.008 | Ambient sway of the picture, as a fraction of the viewport |
| `FIELD.DRIFT_AMOUNT` / `DRIFT_FLOW` / `DRIFT_SHEAR` | 0.8 / 7 / 1.6 | The cloud: how far it swings light that is half on, how fast it drifts (cells a second), and how much faster its finer reading goes |
| `DETAIL.lie` / `stretch` / `gain` (`detail.ts`) | −10° / 4 / 1, 0.8, 0.4 | The cloud's line on screen, how far it is drawn out along it, and how much of it red, green and blue take |
| `FIELD.TEXT_LIGHT` | 0.22 | The share of the picture's light left behind marked text |
| `FIELD.FLOOR_FADE` | 260 | The height (px) over which the field goes out above a page's floor |

The defaults behind a ground's settings are `DEFAULT_FIELD_SETTINGS` in the same file; each page's ground is in `src/lib/pageGround.ts`.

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
2. Create the two R2 buckets uploaded files live in (portal pictures and résumés, see `worker/lib/uploads.ts`): `npx wrangler r2 bucket create bu-proto-uploads` for production and `npx wrangler r2 bucket create bu-proto-uploads-preview` for branch previews, or **R2 Object Storage → Create bucket** in Cloudflare. A deploy fails while they're missing. R2 has to be turned on for the account first (**R2 Object Storage** in the sidebar); Cloudflare asks for a payment method then, but Proto's use stays inside the free tier (10 GB stored, 1 million writes and 10 million reads a month).
3. In GitHub, go to **Settings → Secrets and variables → Actions → New repository secret** and add `CLOUDFLARE_API_TOKEN` with the token. Optionally add `CLOUDFLARE_ACCOUNT_ID` (as a secret or a variable); without it the workflow uses the account id above.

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

- Inter and JetBrains Mono load from Google Fonts (see `index.html`). The line along the foot of the landing is set in Helvetica Neue, the print's headline face, from the system (macOS and iOS have it; elsewhere Helvetica or Arial stands in). The art font, Proto Dither, ships with the site (`src/assets/fonts/proto-dither.ttf`).
- The seal (`public/proto-seal.svg`) is a filled flat mark, used as-is for the top bar and the favicon.
- Credits: the wake is modeled on the [Fluid ASCII technical note](https://vector-terminal-fluid-demo.pages.dev/), a Codex-style stable-fluids fog. The solver follows Jos Stam, *Stable Fluids* (SIGGRAPH 1999).
