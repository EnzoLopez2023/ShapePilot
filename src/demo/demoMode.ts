// The read-only demo workspace, entered from the signed-out landing page.
//
// The demo never talks to the server. Reads are answered in this browser from
// invented sample data (backend.ts) and everything else is refused here, so an
// anonymous visitor needs no access to the API and cannot see, or change, any
// account's designs, orders or printer.
//
// The flag lives in sessionStorage: it is this tab's, and it goes when the tab
// does. Entering and leaving are full page loads, so nothing read in one mode
// is still in memory in the other.
import { ApiRequestError } from '../services/errors.ts'

const DEMO_KEY = 'shapepilot:demo'

export function isDemoMode(): boolean {
  try {
    return sessionStorage.getItem(DEMO_KEY) === '1'
  } catch {
    return false
  }
}

/** Demo-only keys, so a second visit starts as fresh as the first. */
export const DEMO_TOURS_SEEN_KEY = 'shapepilot:demo:tours-seen'

export function enterDemo(): void {
  try {
    sessionStorage.setItem(DEMO_KEY, '1')
    sessionStorage.removeItem(DEMO_TOURS_SEEN_KEY)
  } catch {
    // Without storage there is no demo to enter; the landing page stays put.
    return
  }
  window.location.assign('/')
}

export function exitDemo(): void {
  try {
    sessionStorage.removeItem(DEMO_KEY)
    sessionStorage.removeItem(DEMO_TOURS_SEEN_KEY)
  } catch { /* nothing was stored, so there is nothing to clear */ }
  window.location.assign('/')
}

export const DEMO_BLOCKED_MESSAGE = 'The demo is read-only, so that was not saved or sent. Sign in to use your own workspace.'

/** What a page sees when it tries to save in the demo; it reports it like any failed save. */
export class DemoBlockedError extends ApiRequestError {
  constructor() {
    super(403, 'demo_read_only', DEMO_BLOCKED_MESSAGE)
    this.name = 'DemoBlockedError'
  }
}

export const DEMO_BLOCKED_EVENT = 'shapepilot:demo-blocked'

const NOTICE_GAP_MS = 1500
let lastNotice = -Infinity

/**
 * The refusal, announced once to the shell's notice. Some pages show a failed
 * save in place and some drop it, so the notice is what guarantees nobody
 * leaves thinking a change was kept. Throttled, because one action can be
 * several requests.
 */
export function blockedInDemo(): DemoBlockedError {
  const now = Date.now()
  if (now - lastNotice > NOTICE_GAP_MS) {
    lastNotice = now
    window.dispatchEvent(new CustomEvent(DEMO_BLOCKED_EVENT))
  }
  return new DemoBlockedError()
}
