// The demo's dates count back from today, so its schedule and its "3 days ago"
// never go stale.
import { addDays, todayLocal } from '../../features/maintenance/model/schedule.ts'

/** `YYYY-MM-DD`, in the reader's own time zone. */
export const dayAgo = (days: number): string => addDays(todayLocal(), -days)

/** The same moment as an ISO timestamp. `hours` counts further back within the day. */
export const timeAgo = (days: number, hours = 1): string =>
  new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString()

/** As SQLite writes `datetime('now')`: UTC, with no zone marker. */
export const storedAgo = (days: number, hours = 1): string =>
  timeAgo(days, hours).slice(0, 19).replace('T', ' ')
