// The emails the public forms send back: a welcome for a new member, and a confirmation for an
// RSVP, the fund list, a board seat, an application for a role and one for the Founders Circle.
// Each is sent from waitUntil after the form has answered, and never
// throws, so a slow or failing Resend can't hold up or undo a sign-up. The portal previews and
// test-sends them through the same builders, so what it shows is what people get.

import type { AutomaticEmailKey, BoardInterestValues } from '../../shared/api'
import { bostonToday } from './dates'
import { type EventDetails, formatEventDate, renderEmail, type EmailReason, type Recipient, type RenderedEmail } from './emailTemplate'
import { randomToken } from './crypto'
import { sendEmails, type SendResult } from './resend'
import { owners } from './session'

/** What each track is for, said back to someone who just picked it. */
const TRACK_LINES: Record<string, string> = {
  Start: 'You picked Start: workshops and first-hackathon squads, so your first weekend isn’t a solo one.',
  Build: 'You picked Build: build nights and teams for the hackathons on our list, aiming to place.',
  Launch: 'You picked Launch: for startup ideas and projects you want to keep going after the weekend, whether you code or not.',
  'Not sure yet': 'You haven’t picked a track yet, which is fine. Come to a build night and see what fits.',
}

/** One automatic email before rendering: who it's for, what it says and why they get it. */
interface Draft {
  recipient: Recipient
  subject: string
  body: string
  reason: EmailReason
}

/** The next published event anyone can RSVP to, for the welcome email's "come to" line. */
export async function nextEvent(env: Env): Promise<EventDetails | null> {
  return env.DB.prepare(
    `SELECT title, date, time, place FROM events
     WHERE published = 1 AND placeholder = 0 AND invite_only = 0 AND date >= ? ORDER BY date, id LIMIT 1`,
  )
    .bind(bostonToday())
    .first<EventDetails>()
}

export function welcomeDraft(
  origin: string,
  member: { name: string; email: string; track: string; unsubscribeToken: string },
  event: EventDetails | null,
): Draft {
  const body = [
    'Welcome to Proto, {{name}}',
    'You’re on the list. Proto is for anyone in Boston who builds things, at any school or none, and from now on you’ll hear about our build nights, firesides, hackathon trips and demo nights here.',
    TRACK_LINES[member.track] ?? TRACK_LINES['Not sure yet'],
    ...(event
      ? [
          'The next thing on the calendar, no experience needed:',
          [event.title, `${formatEventDate(event.date)}, ${event.time}`, event.place].filter((line) => line.trim()).join('\n'),
          `RSVP on the events page: ${origin}/events`,
        ]
      : [`Nothing’s on the calendar yet; we’ll email you when it is. Until then, the playbook is the best place to start: ${origin}/resources/playbook`]),
    'Questions? Just reply to this email.',
  ].join('\n\n')
  return { recipient: member, subject: 'Welcome to Proto', body, reason: { kind: 'member' } }
}

export function rsvpDraft(rsvp: { name: string; email: string }, event: EventDetails): Draft {
  const body = [
    'You’re going, {{name}}',
    'You’re on the list for {{event}} on {{eventDate}}. The details are below.',
    'Plans changed? Reply to this email and we’ll take you off the list.',
  ].join('\n\n')
  return { recipient: rsvp, subject: 'You’re going: {{event}}', body, reason: { kind: 'event', event } }
}

export function fundDraft(person: { name: string; email: string }): Draft {
  const body = [
    'You’re on the grants list, {{name}}',
    'Thanks for telling us about your trip. Proto’s hackathon travel fund is coming soon, and nobody can apply yet. You’re on the list, so you’ll hear first when it opens.',
    'If you want to tell us more in the meantime, reply to this email.',
  ].join('\n\n')
  return { recipient: person, subject: 'You’re on the Proto grants list', body, reason: { kind: 'fund' } }
}

export function renderDraft(draft: Draft, origin: string): RenderedEmail {
  return renderEmail({ ...draft, origin })
}

/** Send one draft. Throws on nothing: a failure is logged and counted in the result. */
export async function sendDraft(env: Env, draft: Draft, origin: string, key: AutomaticEmailKey | 'test'): Promise<SendResult> {
  try {
    const email = renderDraft(draft, origin)
    const result = await sendEmails(env, [{ to: draft.recipient.email, ...email }], `${key}-${randomToken(12)}`)
    if (result.failed) console.error(`[email] ${key} to ${draft.recipient.email} failed`)
    return result
  } catch (error) {
    console.error(`[email] ${key} failed:`, error)
    return { sent: 0, failed: 1, logged: false }
  }
}

export async function sendWelcome(
  env: Env,
  origin: string,
  member: { name: string; email: string; track: string; unsubscribeToken: string },
): Promise<void> {
  const event = await nextEvent(env).catch(() => null)
  await sendDraft(env, welcomeDraft(origin, member, event), origin, 'welcome')
}

export async function sendRsvpConfirmation(env: Env, origin: string, rsvp: { name: string; email: string }, event: EventDetails) {
  await sendDraft(env, rsvpDraft(rsvp, event), origin, 'rsvp')
}

export async function sendFundConfirmation(env: Env, origin: string, person: { name: string; email: string }) {
  await sendDraft(env, fundDraft(person), origin, 'fund')
}

type BoardInterest = Omit<BoardInterestValues, 'website'>

export function boardDraft(person: BoardInterest): Draft {
  const seat = person.role === 'Not sure yet' ? 'a seat on the board' : `the ${person.role} seat`
  const body = [
    'Thanks for throwing your hat in, {{name}}',
    `We've got your note about ${seat}. Andres and Jose read every one, and we'll reach out if it's a fit.`,
    'In the meantime, the best way to get a feel for Proto is to come to a build night.',
    'Anything to add? Just reply to this email.',
  ].join('\n\n')
  return { recipient: person, subject: 'We got your board note', body, reason: { kind: 'board' } }
}

/** Tells the owners (ADMIN_EMAILS) someone put their hand up, with what they wrote. */
function boardNoticeDrafts(env: Env, origin: string, person: BoardInterest): Draft[] {
  const body = [
    `${person.name} wants a board seat`,
    `${person.name} (${person.email}, ${person.year}) put their hand up for: ${person.role}.`,
    person.note.trim() ? `What they'd take on:\n${person.note.trim()}` : 'They didn’t add a note.',
    `Everyone who's applied: ${origin}/admin/board/interest`,
  ].join('\n\n')
  return [...owners(env)].map((email) => ({
    recipient: { email, name: '' },
    subject: `Board interest: ${person.name}, ${person.role}`,
    body,
    reason: { kind: 'board' },
  }))
}

export async function sendBoardInterest(env: Env, origin: string, person: BoardInterest) {
  await sendDraft(env, boardDraft(person), origin, 'board')
  for (const notice of boardNoticeDrafts(env, origin, person)) await sendDraft(env, notice, origin, 'board')
}

/** An application as the emails need it: who sent it, for which role, and what they wrote. */
export interface ApplicationNotice {
  name: string
  email: string
  year: string
  roleTitle: string
  link: string
  answers: { question: string; answer: string }[]
}

export function applicationDraft(person: { name: string; email: string }, roleTitle: string): Draft {
  const body = [
    'We’ve got your application, {{name}}',
    `Thanks for putting your name down for ${roleTitle}. Everyone who runs Proto is a student doing it around class, so give us a little time: we read every application, and we’ll write to your BU email if it’s a fit.`,
    'In the meantime, the best way to get a feel for Proto is to come to a build night.',
    'Want to send a newer résumé? Send the form again with the same email and we’ll keep the newer one, or just reply to this email.',
  ].join('\n\n')
  return { recipient: person, subject: `We got your application: ${roleTitle}`, body, reason: { kind: 'role' } }
}

/** Tells the owners (ADMIN_EMAILS) an application came in, with what it says. */
function applicationNoticeDrafts(env: Env, origin: string, application: ApplicationNotice): Draft[] {
  const body = [
    `${application.name} applied for ${application.roleTitle}`,
    `${application.name} (${application.email}, ${application.year}) applied for ${application.roleTitle}.`,
    ...application.answers.map(({ question, answer }) => `${question}\n${answer}`),
    ...(application.link ? [`Their link: ${application.link}`] : []),
    `Their résumé and every other application: ${origin}/admin/roles/applications`,
  ].join('\n\n')
  return [...owners(env)].map((email) => ({
    recipient: { email, name: '' },
    subject: `Application: ${application.name}, ${application.roleTitle}`,
    body,
    reason: { kind: 'role' },
  }))
}

export async function sendApplicationEmails(env: Env, origin: string, application: ApplicationNotice) {
  await sendDraft(env, applicationDraft(application, application.roleTitle), origin, 'application')
  for (const notice of applicationNoticeDrafts(env, origin, application)) await sendDraft(env, notice, origin, 'application')
}

/** A Founders Circle application as the confirmation needs it: who sent it, and for what. */
export interface FounderNotice {
  name: string
  email: string
  company: string
}

export function foundersDraft(person: FounderNotice, origin: string): Draft {
  const body = [
    'We got your application, {{name}}',
    `Thanks for telling us about ${person.company.trim()}. Founders Circle is a small group inside Proto for founders who are already building something real.`,
    "We read every application, and we invite some applicants to a short call to hear more. If we'd like to talk, we'll write to this address.",
    `In the meantime, the rest of Proto is open to anyone. What's coming up: ${origin}/events`,
    'Anything to add? Just reply to this email.',
  ].join('\n\n')
  return { recipient: person, subject: 'We got your Founders Circle application', body, reason: { kind: 'founders' } }
}

export async function sendFounderConfirmation(env: Env, origin: string, person: FounderNotice) {
  await sendDraft(env, foundersDraft(person, origin), origin, 'founders')
}
