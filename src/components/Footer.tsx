import { NavLink } from 'react-router'
import type { FieldGeometry } from '../dither-field'
import { CONTACT_EMAIL, LEGAL_LINKS } from '../content/legal'
import { BRAND, FOOTER, PROTO_INSTAGRAM, PROTO_LINKEDIN } from '../content/site'
import { FooterHorizon } from './FooterHorizon'
import styles from './Footer.module.css'

/**
 * Over the horizon: the page goes out into the night and the landing's planet rises in it
 * (FooterHorizon), and on its dark face, at the page's two margins, who we are and the site's pages,
 * then the ways to reach us and the legal pages under a hairline. Each link to a page of the site marks itself current on that
 * page (exactly that page, not the pages under it).
 *
 * `simple` (the landing): the last screen is the ask on its own dawn, so the footer is only its
 * links, in two quiet rows at the foot of that screen, on the field, with no horizon.
 */
export function Footer({
  watchFieldGeometry,
  simple = false,
}: {
  watchFieldGeometry?: (listener: (geometry: FieldGeometry) => void) => () => void
  simple?: boolean
}) {
  const pages = FOOTER.groups.flatMap((group) => group.links)
  return (
    <footer className={simple ? styles.simple : styles.footer}>
      {!simple && <FooterHorizon watchFieldGeometry={watchFieldGeometry} />}
      <div className={styles.face}>
        {!simple && (
          <div className={styles.about}>
            <p className={styles.brand}>
              <img src={BRAND.seal} alt="" width={24} height={24} />
              {BRAND.name}
            </p>
            <p className={styles.line}>{FOOTER.line}</p>
          </div>
        )}

        <nav aria-label="Footer">
          <ul className={styles.pages}>
            {pages.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.foot}>
          <ul className={styles.contact}>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </li>
            {PROTO_LINKEDIN && (
              <li>
                <a href={PROTO_LINKEDIN} target="_blank" rel="noreferrer">
                  LinkedIn <span aria-hidden="true">↗</span>
                </a>
              </li>
            )}
            {PROTO_INSTAGRAM && (
              <li>
                <a href={PROTO_INSTAGRAM} target="_blank" rel="noreferrer">
                  Instagram <span aria-hidden="true">↗</span>
                </a>
              </li>
            )}
            {LEGAL_LINKS.map((item) => (
              <li key={item.href} className={styles.legal}>
                <NavLink to={item.href} end>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  )
}
