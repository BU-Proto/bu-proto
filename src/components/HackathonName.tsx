import type { Hackathon } from '../../shared/api'
import { CARD } from '../content/hackathons'
import { SampleTag } from './SampleTag'
import ui from './ui.module.css'

/** A hackathon's name, out to its own site when it has one. `className` is the link's. */
export function HackathonName({ hackathon, className }: { hackathon: Hackathon; className?: string }) {
  return (
    <>
      {hackathon.href ? (
        <a className={className} href={hackathon.href} target="_blank" rel="noopener noreferrer">
          {hackathon.name}
          <span className={ui.srOnly}> {CARD.newTab}</span>
        </a>
      ) : (
        hackathon.name
      )}
      <SampleTag show={hackathon.placeholder} />
    </>
  )
}
