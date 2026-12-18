import { Link } from 'react-router'
import type { Role } from '../../shared/api'
import { RoleList } from '../components/RoleList'
import ui from '../components/ui.module.css'
import { ROLES_ELSE, ROLES_EMPTY, ROLES_SECTION } from '../content/roles'
import { roleIsOpen } from '../lib/roles'
import styles from './Roles.module.css'

/**
 * The parts of Proto that need someone, at the foot of the board page. Each line opens the role's
 * own page, where the application is. A role past its apply-by day drops off on its own.
 */
export function OpenRoles({ roles: all }: { roles: readonly Role[] }) {
  const roles = all.filter(roleIsOpen)

  return (
    <section id={ROLES_SECTION.id} className={styles.roles} aria-labelledby="open-roles">
      <header className={styles.spread}>
        <h2 id="open-roles" className={ui.sectionTitle}>
          {ROLES_SECTION.title}
        </h2>
        <p className={styles.lede}>{ROLES_SECTION.lede}</p>
      </header>

      {roles.length > 0 ? (
        <RoleList roles={roles} />
      ) : (
        <div className={`${styles.spread} ${styles.empty}`}>
          <h3 className={ui.name}>{ROLES_EMPTY.title}</h3>
          <div className={styles.side}>
            <p className={styles.text}>{ROLES_EMPTY.text}</p>
            <p className={styles.actions}>
              <Link className={ui.primary} to={ROLES_EMPTY.join.href}>
                {ROLES_EMPTY.join.label}
              </Link>
              <Link className={ui.textLink} to={ROLES_EMPTY.events.href}>
                {ROLES_EMPTY.events.label}
              </Link>
            </p>
          </div>
        </div>
      )}

      <div className={styles.spread}>
        <h3 className={ui.name}>{ROLES_ELSE.title}</h3>
        <div className={styles.side}>
          <p className={styles.text}>{ROLES_ELSE.text}</p>
          <a className={ui.textLink} href={`mailto:${ROLES_ELSE.email}`}>
            {ROLES_ELSE.email}
          </a>
        </div>
      </div>
    </section>
  )
}
