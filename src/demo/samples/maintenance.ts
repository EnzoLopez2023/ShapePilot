// A printer some four months in service, with one job overdue, one due today and a few coming up.
import type { MaintenanceRecord } from '../../features/maintenance/service.ts'
import { dayAgo, timeAgo } from './dates.ts'

const LOG: readonly [taskKey: string, daysAgo: number, note: string | null][] = [
  ['pei-plate-clean', 14, 'Dish soap and hot water'],
  ['extruder-quick-clean', 24, null],
  ['pei-plate-clean', 28, null],
  ['full-calibration', 52, 'After the axes'],
  ['xy-axes', 52, 'Wiped the rods first, then oiled'],
  ['chamber-clean', 63, null],
  ['z-axis', 81, null],
  ['camera-clean', 90, null],
]

export const maintenanceRecord = (): MaintenanceRecord => ({
  profile: {
    commissionedOn: dayAgo(131), usageTier: 'regular', filamentWear: 'standard', rollsUsed: 5,
  },
  events: LOG
    .map(([taskKey, daysAgo, note], index) => ({
      id: LOG.length - index, taskKey, performedOn: dayAgo(daysAgo), note, createdAt: timeAgo(daysAgo),
    }))
    .sort((a, b) => b.performedOn.localeCompare(a.performedOn)),
})
