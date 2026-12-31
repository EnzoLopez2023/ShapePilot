import { createContext, useContext } from 'react'
import { DEMO_TOURS_SEEN_KEY, isDemoMode } from '../demo/demoMode.ts'
import type { TourId } from './tours.ts'

export interface TourApi {
  start: (id: TourId) => void
  /** The tour that is running, if any. */
  active: TourId | null
}

export const TourContext = createContext<TourApi>({ start: () => {}, active: null })

export const useTour = (): TourApi => useContext(TourContext)

/** Whether the demo has already offered the tour in this tab. */
export function tourOffered(): boolean {
  try { return !isDemoMode() || sessionStorage.getItem(DEMO_TOURS_SEEN_KEY) === '1' } catch { return true }
}

export function markTourOffered(): void {
  if (!isDemoMode()) return
  try { sessionStorage.setItem(DEMO_TOURS_SEEN_KEY, '1') } catch { /* it is offered again; no harm */ }
}
