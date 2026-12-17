import { Link } from 'react-router'
import type { Role } from '../../shared/api'
import { ROLES_LIST } from '../content/roles'
import { rolePath } from '../lib/paths'
import { deadlineOf, roleLine } from '../lib/roles'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'
import styles from './RoleList.module.css'

/**
 * Roles by name, one ruled line each: its name, what it's for, and what it takes at the right
 * margin. The whole line opens the role's page.
 */
export function RoleList({ roles }: { roles: readonly Role[] }) {
  return (
    <ul className={ui.rows}>
      {roles.map((role) => (
        <RoleRow key={role.id} role={role} />
      ))}
    </ul>
  )
}

function RoleRow({ role }: { role: Role }) {
  const deadline = deadlineOf(role, ROLES_LIST.untilFilled)
  // A seat leads with its pitch's headline; any other role with its summary. Both from the portal.
  const line = roleLine(role)

  return (
    <li className={styles.role}>
      <h3 className={ui.name}>
        {/* Stretched over the whole line, so a click anywhere on it opens the role. */}
        <Link className={styles.link} to={rolePath(role)}>
          {role.title}
        </Link>
        <SampleTag show={role.placeholder} />
      </h3>
      {line && <p className={styles.line}>{line}</p>}
      <p className={`${ui.small} ${styles.terms}`}>
        {role.team && <span>{role.team}</span>}
        {role.commitment && <span>{role.commitment}</span>}
        <span className={deadline.soon ? styles.soon : undefined}>{deadline.text}</span>
      </p>
    </li>
  )
}
