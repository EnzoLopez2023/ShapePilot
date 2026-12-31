// Where a page remembers its working state in this browser.
//
// Outside the demo these are localStorage and sessionStorage. In the demo both
// are one in-memory store, gone on the next page load: a visitor's changes must
// not turn up in the workspace of whoever signs in here next, and that person's
// remembered state must not turn up in the demo.
import { isDemoMode } from '../demo/demoMode.ts'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const memory = new Map<string, string>()

const demoStore: Store = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => { memory.set(key, value) },
  removeItem: key => { memory.delete(key) },
}

/** Reading either real store can throw (private mode); callers already catch. */
export const deviceStore = (): Store => (isDemoMode() ? demoStore : localStorage)
export const tabStore = (): Store => (isDemoMode() ? demoStore : sessionStorage)
