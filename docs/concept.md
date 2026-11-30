# Proto concept

Proto (working name) is a home in Boston for anyone who wants to build and make things: founders, engineers, CS people, designers, business students, and people with an idea and no team yet. Any school, or none. It started at BU and is run by BU students. It's free with no application, and meant to feel relaxed and social.

Proto isn't an accelerator and doesn't run a startup program. It's where people meet, find someone to build with, and get their work in front of others. Don't call it a "club" anywhere on the site.

Nobody needs to code to belong. "Making things" includes the business side: the pitch, the users, the market, the design. Measure people by what they bring (code, design, business, an idea), not by how much they code; the join form asks exactly that.

## Who it's for

People who make things, or want to. Investors are where good work can lead, and firesides bring them in, but Proto isn't a place to collect VC contacts for a job or an internship. The copy and the events speak to people building something, and the fireside format keeps it that way (see firesides below). Business students are as welcome as engineers; what counts is wanting to make something.

## One community, with groups inside it

First comes one community on one calendar. Groups come after that, each with nights of its own:

- CS, the first group. Hackathons, CS build nights, hackathon trips, the playbook, wins and the travel fund all live here: everything Proto did as a hackathon group.
- Business: pitch nights, finding customers, pricing and raising money, and teams for pitch competitions.

Every event is open to everyone. Some are for the whole community (build nights, firesides, demo night). A group's own nights say whose they are and that everyone else is welcome too, and that's how they're promoted: "CS group, everyone welcome".

On the site, each group has a page (/cs and /business) under Groups in the nav.

## Founders Circle (by application)

The one part of Proto with an application, and it's kept low-key on purpose: no hype, a place people work for, and the record does the talking. It's a small group for founders who are already building something real: a product people use, customers, revenue, a pilot or a working prototype, with real time going into it. Any school or none, any field.

The way in: apply on /founders, a short call if it looks like a fit, then a decision either way. Members get an email invite to every Circle event. The plans for its first semester are invite-only dinners, closed firesides, office hours and warm introductions; none of them is booked yet, so the site marks them as plans.

The page is the field, full screen: a living floor of points rolling to the horizon, everyone at Proto, open to anyone, and at its center a ring of the same points rising and lit mint, the Circle: part of the same ground, standing apart by application. It's drawn in 3D (three.js), with the name, one line, the status and an Apply button set over it at the left, and it builds things: a sphere, a torus, a double helix, a cube, and last the Proto mark itself, read from the logo file and turned to face you. It answers you: the points rise under the pointer, holding charges a column that lets go as a shockwave, a scan line sweeps the field, dragging spins it the way your hand moves (a flick keeps it spinning, slowing to a stop), and clicking the ring goes to the application. A still, flat version stands in for anyone who asked for less motion. The home page's row uses a small field with its mint ring as the Circle's mark. Mint, the site's colour for what's yours, means the Circle everywhere.

The application has its own page, /founders/apply, in the same look: a shorter band of the same 3D field, to the right of "Apply" and smaller, with nothing above the title, how it works as three steps on a line (apply, a short call, a decision; the first lit), and the form on a dark sheet with mono labels and hairline fields.

Everything else stays open to everyone. Invite-only events show on the public calendar, marked "Invite only" with a link to how to get in, and the site takes no RSVPs for them; admins invite people through the event's guest list. The home page's "Next up" skips them, so the top of the page always points at something anyone can come to.

"Founders Circle" is a working name, set once in src/content/founders.ts.

## Three ways in

The tracks are stages, not groups, and anyone in any group can be on any of them. Their names are stored with each member, so the names stay.

- Start: wants to make something and hasn't started. Any school, any major. Build nights with people who will help, and people with the skills they don't have yet.
- Build: making something, alone or with friends. Co-founders and teammates, feedback from people a step ahead, hackathon trips with the CS group.
- Launch: turning it into a company. Firesides with founders and investors, and a path into startup programs such as BU's Spark! and Innovate@BU.

## Rhythm

- Weekly: build night (was hack night). Open to anyone, with food. It opens with a quick round: what you're working on and what you need, so "I have an idea and need someone technical" is a normal thing to say. Code, a deck, customer interviews or a landing page all count. Room and time not booked yet.
- Every two weeks (the goal): a fireside. A founder or investor talks about how companies get built, then takes questions from people building their own.
- About monthly: a group night, one group's own (CS: CS build nights and hackathon trips; Business: pitch nights). Everyone else is welcome.
- Each semester: demo night. Anyone can show anything, finished or not.
- Later: our own hackathon (CS) and our own pitch competition (Business).

## Firesides

Two so far, both at BU and free with approval: Kent Bennett of Bessemer Venture Partners (Nov 17, 2026, with J and BU Cybersecurity Association) and Eric Silver, co-founder of Mass Magnetics (YC) (Nov 20, 2026, with Rionium). Each was a 45-minute conversation and 30 minutes of questions, with builders invited from BU, Wellesley, Tufts, BC and the rest of Boston.

To keep them builder-first (proposed, see docs/marketing-plan.md): the RSVP asks what you're building, seats go first to people with something to show, and investors come to see work, not to collect résumés.

## The fund (coming soon, not funded yet)

Planned microgrants of $50 to $500 for hackathon travel, registration, API credits or hardware, run with the CS group. The only ask is you demo what you built. We're still finding funding, so the site explains the plan and collects interest. The interest list is also how we show sponsors there's demand. No one can apply for money yet.

## The home page film

The home page plays the Boston montage in its own section, "Built in Boston", after the map of where Boston's companies began: what started here, cut with each company's own footage where we have it, ending on Proto. Today it's a basic cut made from the footage on hand; the full cut replaces it at the same paths. The shot list, sources, permissions and licences are in docs/hero-montage.md.

## Fits with BU and Boston

We're the community layer that feeds BU's programs (Spark!, Innovate@BU), not a competitor, and nothing is official with them yet. Proto is open to every school in Boston, and partners with groups at other schools on events, as the firesides already did.

## Not settled yet

- The two firesides in production are filed as "Panel". Once this branch is live, refile them as "Fireside" in the portal so they show in the firesides section by kind.
