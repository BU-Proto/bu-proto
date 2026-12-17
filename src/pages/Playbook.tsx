import { Byline } from '../components/Byline'
import { type ContentsEntry, PlaybookContents } from '../components/PlaybookContents'
import { CONTENTS_LABEL, GUIDE_PAGE, GUIDES, guidePath, PLAYBOOK_INTRO, type Guide } from '../content/resources'
import { PLAYBOOKS_CRUMB } from '../content/playbooks'

type Written = Guide & { slug: string; lead: NonNullable<Guide['lead']> }

const isWritten = (guide: Guide): guide is Written => Boolean(guide.slug && guide.lead)

const WRITTEN = GUIDES.filter(isWritten)
const ENTRIES: readonly ContentsEntry[] = WRITTEN.map((guide) => ({
  title: guide.title,
  line: guide.line,
  href: guidePath(guide) ?? '',
  image: guide.lead.image,
}))
const SOON = GUIDES.filter((guide) => !isWritten(guide))
const LEAD = WRITTEN[0]?.lead

const COPY = {
  featured: GUIDE_PAGE.featured,
  readGuide: GUIDE_PAGE.readGuide,
  stillWriting: GUIDE_PAGE.stillWriting,
  contents: CONTENTS_LABEL,
}

/** The hackathon playbook, /playbooks/hackathons: its guides as a magazine's contents. */
export function Playbook() {
  return (
    <PlaybookContents
      intro={PLAYBOOK_INTRO}
      crumb={PLAYBOOKS_CRUMB}
      guides={ENTRIES}
      soon={SOON}
      meta={LEAD && <Byline authors={LEAD.authors} updated={LEAD.updated} copy={GUIDE_PAGE} />}
      copy={COPY}
    />
  )
}
