import { useState } from 'react'
import { Link } from 'react-router'
import { BOT_PERMISSIONS, type DiscordStatus } from '../../../shared/api'
import { api } from '../../lib/api'
import ui from '../admin.module.css'
import { DiscordSyncButton, DiscordSyncReport } from '../components/DiscordSync'
import { ArrowOutIcon } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { useDiscordSync } from '../lib/discordSync'
import { messageFor, useAuthGuard } from '../lib/session'
import { useToast } from '../lib/toast'
import claude from './Claude.module.css'
import styles from './Discord.module.css'
import shared from './people/people.module.css'
import { useApi } from './people/useApi'

// Access → Discord: whether the Proto bot is connected, and how to set it up. The bot has no
// process of its own: the Worker calls Discord's API with its token (worker/lib/discord.ts) and
// answers its slash commands (worker/routes/discordInteractions.ts).

const DEVELOPER_PORTAL = 'https://discord.com/developers/applications'

const SETTINGS: { key: keyof DiscordStatus['configured']; name: string; kind: string; what: string }[] = [
  { key: 'botToken', name: 'DISCORD_BOT_TOKEN', kind: 'Secret', what: 'The bot’s token. Everything the portal does in Discord needs it.' },
  { key: 'guildId', name: 'DISCORD_GUILD_ID', kind: 'Var', what: 'The Proto server’s id. The bot only ever acts in this server.' },
  { key: 'appId', name: 'DISCORD_APP_ID', kind: 'Var', what: 'The app’s id, for the invite link and the slash commands.' },
  { key: 'publicKey', name: 'DISCORD_PUBLIC_KEY', kind: 'Secret', what: 'The app’s public key, to check slash commands come from Discord.' },
]

/** Registers the slash commands with the Worker's own token, so nobody handles it by hand. */
function RegisterCommands({ connected }: { connected: boolean }) {
  const toast = useToast()
  const guard = useAuthGuard()
  const [busy, setBusy] = useState(false)
  const register = async () => {
    setBusy(true)
    try {
      const { registered } = await api<{ registered: string[] }>('/admin/discord/commands', { method: 'POST' })
      toast(`Registered ${registered.join(' and ')} in the server`)
    } catch (failure) {
      if (guard(failure)) return
      toast({ text: 'Couldn’t register the commands', detail: messageFor(failure), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className={`${ui.button} ${ui.small}`} onClick={register} disabled={!connected || busy}>
      {busy ? 'Registering…' : 'Register slash commands'}
    </button>
  )
}

export function Component() {
  const toast = useToast()
  const { data: status, error, loading, reload } = useApi<DiscordStatus>('/admin/discord/status')
  const sync = useDiscordSync()
  const endpoint = `${location.origin}/api/discord/interactions`

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${what} copied`)
    } catch {
      toast('Couldn’t copy. Select it and copy it yourself.')
    }
  }

  const snippet = (text: string, what: string) => (
    <div className={claude.snippet}>
      <code className={claude.code}>{text}</code>
      <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => copy(text, what)}>
        Copy
      </button>
    </div>
  )

  return (
    <div className={shared.page}>
      <PageHeader
        title="Discord"
        tabTitle="Discord bot"
        lede={
          <>
            The Proto bot, in the Proto Discord server. The portal and Claude (over MCP) can read channels, post as the bot, and give people the Discord role
            that goes with their role here. In the server, <code className={styles.inline}>/win</code> sends in a Devpost project as a win draft and{' '}
            <code className={styles.inline}>/github</code> puts someone’s GitHub on their profile. It runs inside this site, with nothing else to host.
          </>
        }
        actions={
          <button type="button" className={ui.ghost} onClick={reload} disabled={loading}>
            {loading ? 'Checking…' : 'Check again'}
          </button>
        }
      />
      <p className={shared.error} role="alert" hidden={!error}>
        {error?.message}
      </p>

      <section className={shared.panel} aria-labelledby="discord-status">
        <div className={claude.stack}>
          <div className={styles.statusHead}>
            <h2 id="discord-status" className={ui.panelTitle}>
              Status
            </h2>
            {!status ? (
              <span className={ui.skeleton} style={{ width: 160 }} aria-hidden="true" />
            ) : status.connected ? (
              <span className={ui.state} data-tone="live">
                Connected to {status.guildName}
              </span>
            ) : (
              <span className={ui.state} data-tone="draft">
                Not connected
              </span>
            )}
          </div>
          {status?.reason && <p className={styles.reason}>{status.reason}</p>}
          {status && (
            <ul className={styles.settings}>
              {SETTINGS.map((setting) => (
                <li key={setting.key}>
                  <span className={ui.state} data-tone={status.configured[setting.key] ? 'live' : 'draft'}>
                    <code className={styles.inline}>{setting.name}</code>
                  </span>
                  <span className={ui.dim}>
                    {status.configured[setting.key] ? 'Set.' : `${setting.kind}, not set.`} {setting.what}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className={shared.panel} aria-labelledby="discord-roles">
        <div className={claude.stack}>
          <div className={styles.statusHead}>
            <h2 id="discord-roles" className={ui.panelTitle}>
              Roles in Discord
            </h2>
            <DiscordSyncButton
              sync={sync}
              className={`${ui.button} ${ui.small}`}
              offline={status && !status.connected ? 'Connect the bot first: see Status above.' : null}
            />
          </div>
          <p className={styles.reason}>
            On a role’s page (
            <Link className={ui.link} to="/admin/roles">
              Roles
            </Link>
            ), pick the Discord role it goes with. Sync to Discord then gives that Discord role to everyone holding the role here, found by the Discord username on
            their profile. It only adds roles: it never takes one away, so a role someone was given by hand stays. The bot’s own role must sit above the roles it
            gives, in Server Settings → Roles.
          </p>
        </div>
      </section>

      <DiscordSyncReport sync={sync} />

      <section className={shared.panel} aria-labelledby="discord-setup">
        <div className={claude.stack}>
          <h2 id="discord-setup" className={ui.panelTitle}>
            Setting it up
          </h2>
          <ol className={styles.steps}>
            <li>
              <h3>Make the app</h3>
              <p>
                In the{' '}
                <a className={ui.link} href={DEVELOPER_PORTAL} target="_blank" rel="noreferrer">
                  Discord Developer Portal <ArrowOutIcon />
                </a>
                , make a New Application called Proto. Under General Information, copy the Application ID and the Public Key.
              </p>
            </li>
            <li>
              <h3>Make the bot</h3>
              <p>
                Under Bot, press Reset Token and copy the token. Turn on <strong>Server Members Intent</strong> and <strong>Message Content Intent</strong>, and turn
                off Public Bot so only the board can add it anywhere.
              </p>
            </li>
            <li>
              <h3>Give the site the settings</h3>
              <p>The token and the public key are Worker secrets:</p>
              {snippet('npx wrangler secret put DISCORD_BOT_TOKEN', 'Command')}
              {snippet('npx wrangler secret put DISCORD_PUBLIC_KEY', 'Command')}
              <p>
                The ids go in <code className={styles.inline}>wrangler.jsonc</code> under vars, as <code className={styles.inline}>DISCORD_GUILD_ID</code> (in
                Discord, turn on Developer Mode, then right-click the server and Copy Server ID) and <code className={styles.inline}>DISCORD_APP_ID</code>. They
                aren’t secret. Merge that to main and it deploys.
              </p>
            </li>
            <li>
              <h3>Invite the bot</h3>
              {status?.inviteUrl ? (
                <>
                  <p>Open this as someone who can manage the Proto server:</p>
                  {snippet(status.inviteUrl, 'Invite link')}
                </>
              ) : (
                <p>Once DISCORD_APP_ID is set, the invite link shows here.</p>
              )}
              <p>
                It asks for the bot and slash commands, with exactly these permissions (
                <code className={styles.inline}>{status?.permissions.value ?? '…'}</code>):
              </p>
              <ul className={styles.perms}>
                {BOT_PERMISSIONS.map((permission) => (
                  <li key={permission.name}>
                    <strong>{permission.label}</strong> <span className={ui.dim}>to {permission.why}</span>
                  </li>
                ))}
              </ul>
              <p>
                Then, in Server Settings → Roles, drag the bot’s role above every role it should hand out. Discord won’t let it give a role that sits above its
                own.
              </p>
            </li>
            <li>
              <h3>Turn on the slash commands</h3>
              <p>Under General Information, paste this as the Interactions Endpoint URL and save. Discord checks it straight away, so the public key must be set first.</p>
              {snippet(endpoint, 'Endpoint URL')}
              <p>Then register /win and /github in the Proto server. Run it again whenever the commands change.</p>
              <RegisterCommands connected={!!status?.connected} />
            </li>
          </ol>
        </div>
      </section>
    </div>
  )
}
