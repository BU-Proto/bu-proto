import type { ProtoEvent } from '../../shared/api'
import { KIND_GROUP } from '../content/events'
import { groupInvite } from '../content/site'

/** A group's own night says whose it is, and that everyone else is welcome. Nothing for the rest. */
export function GroupLine({ event, className }: { event: ProtoEvent; className: string }) {
  const group = KIND_GROUP[event.kind]
  if (!group) return null
  return (
    <p className={className} data-fog-clear>
      {groupInvite(group)}
    </p>
  )
}
