// The guided tours, as data. One full tour and one per section, built from the
// same steps so the two can never describe a page differently.
//
// A step points at part of a page with a `data-tour` mark or a label the page
// already carries. Copy says what the thing is for and what to try, in a couple
// of sentences: somebody is reading it with the real page behind it.
import { DEMO_BIN_ID, DEMO_MODEL_ID, DEMO_PLATE_ID } from '../demo/ids.ts'

export interface TourStep {
  title: string
  body: string[]
  /** CSS selector; every visible match is inside the spotlight. None: a card in the middle. */
  target?: string
  /** The page the step is on. Without one, it stays where the last step was. */
  route?: string
  /** `click`: a hands-on step, which moves on when its target is clicked. */
  action?: 'click'
  /** Finishes "Try it: …". */
  hint?: string
  /** Only makes sense against the demo's sample data. */
  demoOnly?: true
}

export type TourId = 'app' | 'gridfinity' | 'cabinet' | 'library' | 'filaments' | 'maintenance'

export interface Tour {
  title: string
  description: string
  steps: TourStep[]
}

const GRIDFINITY: TourStep[] = [
  {
    route: `/gridfinity/${DEMO_BIN_ID}`,
    target: '[data-tour="gridfinity-canvas"]',
    title: 'A bin from a few numbers',
    body: [
      'Gridfinity bins snap onto a 42 mm grid. This one is built in your browser from its settings, and you can turn it around by dragging.',
      'The line at the bottom estimates the filament and time it will take.',
    ],
    demoOnly: true,
  },
  {
    target: '[data-tour="gridfinity-options"]',
    title: 'Size, label, lid',
    body: ['Set the size in grid cells, then add a scoop, a printed label, compartments or a lid that clicks in. Change anything here and the model rebuilds.'],
    demoOnly: true,
  },
  {
    target: '[data-tour="gridfinity-side"]',
    title: 'One bin per label',
    body: ['Keep lists of what you store. Pick one and export a labelled bin for every item on it, in one file, sized to fit each label if you like.'],
    demoOnly: true,
  },
  {
    route: `/gridfinity/${DEMO_PLATE_ID}`,
    target: '[data-tour="gridfinity-canvas"]',
    title: 'Plan the whole case',
    body: ['This is a baseplate cut to a Systainer’s outline, with saved bins placed on it. Stacks that are too tall or overlap are flagged before you print anything.'],
    demoOnly: true,
  },
  {
    target: '[aria-label="Baseplate view"] button[value="3d"]',
    title: 'See the plate',
    body: ['The plan is for arranging. The 3D view shows the parts that will print.'],
    action: 'click',
    hint: 'press 3D',
    demoOnly: true,
  },
]

const CABINET: TourStep[] = [
  {
    route: '/cabinet',
    target: '[data-tour="cabinet-canvas"]',
    title: 'A case for finished trays',
    body: ['Tray cabinet designs a wooden case with a slot for every tray. Everything in the drawing is worked out from the tray’s size and how many you have.'],
  },
  {
    target: '[data-tour="cabinet-options"]',
    title: 'Change the number of trays',
    body: ['Edit Trays, the stock thickness or the French cleat, and the drawing and the cut list below follow. Lengths can be in millimetres or fractional inches.'],
  },
  {
    target: '[aria-label="Canvas view"] button[value="3d"]',
    title: 'Look at it assembled',
    body: ['The 3D view shows the case with its trays seated.'],
    action: 'click',
    hint: 'press 3D',
  },
  {
    target: '[aria-label="Cut list"]',
    title: 'Ready for the saw',
    body: ['The cut list gives every panel’s finished size and the blank to saw it from. The File menu has cut files for each panel and a printable build guide, and both work here.'],
  },
]

const LIBRARY: TourStep[] = [
  {
    route: '/library',
    target: '[data-tour="library-models"]',
    title: 'Every model you have kept',
    body: ['One card per model. The files stay on your own computer; the Library indexes them, with thumbnails, print estimates and how often each has been printed.'],
  },
  {
    target: '[data-tour="library-filters"]',
    title: 'Find the one you mean',
    body: ['Search titles, tags, file names and notes, or narrow by status, category and format. Try typing “drill”.'],
  },
  {
    target: '[aria-label="Collections"]',
    title: 'Collections',
    body: ['Group models by hand, or save a search as a collection that keeps itself up to date.'],
  },
  {
    route: `/library/${DEMO_MODEL_ID}`,
    target: '[data-tour="model-filaments"]',
    title: 'Can I print it today?',
    body: ['A model’s page checks the filaments it was set up with against your shelf and the printer. Anything missing gets the closest colour you do have.'],
    demoOnly: true,
  },
]

const FILAMENTS: TourStep[] = [
  {
    route: '/filaments',
    target: '[aria-labelledby="reorder-heading"]',
    title: 'What to reorder',
    body: ['A colour is listed here when its loaded spool is low and there is no spare behind it. If a spare is on the shelf, or an order is on its way, it stays quiet.'],
  },
  {
    target: '[aria-labelledby="ams-heading"]',
    title: 'What is loaded',
    body: ['Each tray in the AMS, with how much the printer says is left on it. Press a spool for its price, its rolls and what it has printed.'],
  },
  {
    target: '[aria-labelledby="usage-heading"]',
    title: 'Where it went',
    body: ['Grams printed in each colour, from the printer’s own job history. This is what the shelf is counted down by.'],
  },
  {
    route: '/filaments/orders',
    target: '[data-tour="filament-orders"]',
    title: 'It starts with an order',
    body: ['Log what you buy and the shelf fills itself in. Bambu Lab invoices are read from the PDF, on your device. Orders still in the post wait at the top until you mark them delivered.'],
  },
]

const MAINTENANCE: TourStep[] = [
  {
    route: '/maintenance',
    target: '[data-tour="maintenance-due"]',
    title: 'What the printer needs',
    body: ['The jobs due today or already overdue, most overdue first. When nothing is due, it says when the next one is.'],
  },
  {
    target: '[data-tour="maintenance-calendar"]',
    title: 'The month ahead',
    body: ['Each job lands on the day it falls due, counted from the last time you did it. Pick a day to see what is on it.'],
  },
  {
    target: '[data-tour="maintenance-jobs"]',
    title: 'How to do each one',
    body: ['Every job has its steps and a place to log it. Each also says whose interval it is: some are Bambu Lab’s, and the rest are ShapePilot’s own suggestion.'],
  },
]

export const TOURS: Record<TourId, Tour> = {
  app: {
    title: 'ShapePilot tour',
    description: 'All five sections, in about four minutes.',
    steps: [
      {
        route: '/',
        title: 'Welcome to ShapePilot',
        body: [
          'A workbench for one workshop: design the organisers, keep the models, and look after the printer.',
          'Step with the buttons or the arrow keys. The page stays usable underneath, and Esc ends the tour.',
        ],
      },
      {
        target: '[data-tour="nav"], [data-tour="nav-open"]',
        title: 'Everything is in here',
        body: ['Each section has its own page and its own address, so the back button and links work as you expect.'],
      },
      {
        // On a phone the links are inside the menu, so it is the menu button that shows.
        target: '[data-tour="nav-locked"], [data-tour="nav-open"]',
        title: 'Three sections are switched off',
        body: ['The Shaper designer, Bambu designer and AI playground need an account. Their links stay so you can see where they are.'],
        demoOnly: true,
      },
      ...GRIDFINITY, ...CABINET, ...LIBRARY, ...FILAMENTS, ...MAINTENANCE,
      {
        target: '[data-tour="help"]',
        title: 'That is the tour',
        body: ['It is always here, along with a short one for each section. Look around for as long as you like.'],
      },
    ],
  },
  gridfinity: { title: 'Gridfinity', description: 'Bins, labels and a planned case.', steps: GRIDFINITY },
  cabinet: { title: 'Tray cabinet', description: 'From tray count to cut list.', steps: CABINET },
  library: { title: 'Library', description: 'Finding a model and checking you can print it.', steps: LIBRARY },
  filaments: { title: 'Filaments', description: 'The shelf, the AMS and what to reorder.', steps: FILAMENTS },
  maintenance: { title: 'Maintenance', description: 'What is due, and when.', steps: MAINTENANCE },
}

export const TOUR_IDS = Object.keys(TOURS) as TourId[]

/** A tour's steps here: outside the demo, the ones about sample data are left out. */
export const stepsFor = (id: TourId, demo: boolean): TourStep[] =>
  TOURS[id].steps.filter(step => demo || !step.demoOnly)

/** The tours worth offering: outside the demo, one can have no steps left. */
export const toursFor = (demo: boolean): TourId[] => TOUR_IDS.filter(id => stepsFor(id, demo).length > 0)
