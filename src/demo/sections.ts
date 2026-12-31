// What the demo shows off, and what it leaves out.
//
// The five highlights are complete with sample data. The three locked designers
// keep their place in the navigation, so a visitor can see that they exist, but
// they open a page that says so instead of the designer.

export interface DemoHighlight {
  to: '/gridfinity' | '/cabinet' | '/library' | '/filaments' | '/maintenance'
  name: string
  makes: string
}

export const DEMO_HIGHLIGHTS: readonly DemoHighlight[] = [
  {
    to: '/gridfinity',
    name: 'Gridfinity',
    makes: 'Labelled bins, lids and baseplates, planned in the case they go in.',
  },
  {
    to: '/cabinet',
    name: 'Tray cabinet',
    makes: 'A dadoed case for finished trays, with its cut list and cut files.',
  },
  {
    to: '/library',
    name: 'Library',
    makes: 'Every print file you have kept, searchable, with its print history.',
  },
  {
    to: '/filaments',
    name: 'Filaments',
    makes: 'What is on the shelf, what is in the AMS, and what to reorder.',
  },
  {
    to: '/maintenance',
    name: 'Maintenance',
    makes: 'When each job on the printer is next due, on a calendar.',
  },
]

export interface DemoLockedSection {
  to: string
  name: string
  about: string
}

export const DEMO_LOCKED: readonly DemoLockedSection[] = [
  {
    to: '/shaper-designer',
    name: 'Shaper designer',
    about: 'Draws parts and their cut lines for the Shaper Origin, and exports SVG and DXF.',
  },
  {
    to: '/bambu-designer',
    name: 'Bambu designer',
    about: 'Builds solids from primitives and holes, and exports STL and 3MF for the printer.',
  },
  {
    to: '/playground',
    name: 'AI playground',
    about: 'Turns a description into geometry, and refines it as you keep talking.',
  },
  // Not in the demo's navigation, but a few pages link to it.
  {
    to: '/admin',
    name: 'Admin',
    about: 'Holds the accounts, the audit log and the printer’s own statistics.',
  },
]

/** The locked section an address belongs to, or null when the demo has it. */
export const demoLockedSection = (pathname: string): DemoLockedSection | null =>
  DEMO_LOCKED.find(section => pathname === section.to || pathname.startsWith(`${section.to}/`)) ?? null
