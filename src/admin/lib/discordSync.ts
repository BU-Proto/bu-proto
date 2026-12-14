import { useCallback, useState } from 'react'
import type { DiscordSyncResult } from '../../../shared/api'
import { api } from '../../lib/api'
import { messageFor, useAuthGuard } from './session'
import { useToast } from './toast'

// Sync to Discord's state, shared by its button and its report (components/DiscordSync.tsx).

export function useDiscordSync() {
  const guard = useAuthGuard()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<DiscordSyncResult | null>(null)
  const [error, setError] = useState('')

  const run = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const data = await api<DiscordSyncResult>('/admin/discord/sync', { method: 'POST' })
      setResult(data)
      toast(
        data.entries.length || data.skippedRoles.length
          ? { text: `Synced to Discord: ${data.counts.added} given a role`, detail: `${data.counts.matched} matched, ${data.counts.notFound} not found.` }
          : { text: 'Nothing to sync', detail: 'No role maps to a Discord role yet. Pick one on a role’s page.', tone: 'info' },
      )
    } catch (failure) {
      if (guard(failure)) return
      setResult(null)
      setError(messageFor(failure))
    } finally {
      setBusy(false)
    }
  }, [guard, toast])

  const clear = useCallback(() => {
    setResult(null)
    setError('')
  }, [])

  return { run, busy, result, error, clear }
}

export type DiscordSync = ReturnType<typeof useDiscordSync>

