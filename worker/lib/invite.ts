import type { Context } from 'hono'
import type { InviteEmail } from '../../shared/api'
import type { AppEnv } from '../types'
import { randomToken } from './crypto'
import { renderEmail } from './emailTemplate'
import { sendEmails } from './resend'

/**
 * Tell a new admin they're in, and that only this exact Google account works. Awaited rather
 * than left to waitUntil so the portal can say whether it went; never throws, so a Resend outage
 * can't undo the add.
 */
export async function sendInvite(c: Context<AppEnv>, email: string): Promise<InviteEmail> {
  const adder = c.var.admin.name ?? c.var.admin.email
  const origin = new URL(c.req.url).origin
  const body = [
    'You’re a Proto admin!',
    'Proto is a home in Boston for anyone who makes things, started by BU students: weekly build nights, group trips to hackathons, firesides and demo nights, across three tracks (Start, Build and Launch) for first-timers through founders, in any major. Nobody needs to code to belong.',
    `${adder} added you as an admin of the Proto portal, where the team updates the site and looks after members, the fund list and email.`,
    `${origin}/admin`,
    `Sign in with Google using this exact address: ${email}. Any other Google account won’t get in.`,
    'If you weren’t expecting this, you can ignore it, or reply and let us know.',
  ].join('\n\n')
  try {
    const rendered = renderEmail({
      subject: 'You’re in! Welcome to the Proto portal',
      body,
      recipient: { email, name: '' },
      reason: { kind: 'admin' },
      origin,
    })
    const result = await sendEmails(c.env, [{ to: email, ...rendered }], `admin-invite-${randomToken(12)}`)
    return result.logged ? 'logged' : result.sent === 1 ? 'sent' : 'failed'
  } catch (error) {
    console.error('[email] admin invite failed:', error)
    return 'failed'
  }
}

