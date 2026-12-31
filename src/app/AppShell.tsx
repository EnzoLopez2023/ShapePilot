import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useMsal } from '@azure/msal-react'
import {
  Avatar, Badge, Box, Drawer, IconButton, Stack, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import type { SvgIconComponent } from '@mui/icons-material'
import MenuRoundedIcon from '@mui/icons-material/MenuRounded'
import MenuOpenRoundedIcon from '@mui/icons-material/MenuOpenRounded'
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded'
import KeyboardRoundedIcon from '@mui/icons-material/KeyboardRounded'
import HandymanRoundedIcon from '@mui/icons-material/HandymanRounded'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import WarehouseRoundedIcon from '@mui/icons-material/WarehouseRounded'
import ArchitectureRoundedIcon from '@mui/icons-material/ArchitectureRounded'
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded'
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded'
import TuneRoundedIcon from '@mui/icons-material/TuneRounded'
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded'
import CollectionsBookmarkRoundedIcon from '@mui/icons-material/CollectionsBookmarkRounded'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { EASE_IOS, glassFor, SHADOW } from '../theme/theme.ts'
import { PageBackdrop } from '../components/PageBackdrop.tsx'
import { AppMenuBar, AppMenuProvider } from '../components/menu/AppMenu.tsx'
import DemoBanner from '../demo/DemoBanner.tsx'
import DemoNotice from '../demo/DemoNotice.tsx'
import { exitDemo, isDemoMode } from '../demo/demoMode.ts'
import { demoLockedSection } from '../demo/sections.ts'
import { TourProvider } from '../tour/Tour.tsx'
import { FirstVisitOffer, HelpMenu } from '../tour/TourLaunchers.tsx'
import { getSettings } from '../features/settings/preferences.ts'
import type { AccountProfile } from '../features/settings/preferences.ts'
import { AUTH_ENABLED } from '../auth/msal.ts'
import { formatBuildStamp, useBuildStamp } from './buildStamp.ts'
import { getFilamentUsage, getOrders } from '../features/filaments/service.ts'
import { ledgerOf } from '../../lib/contracts/filamentOrders.ts'
import { stockOf } from '../../lib/contracts/filamentStock.ts'

interface NavItem {
  to: string
  label: string
  icon: SvgIconComponent
  /** `/` matches every route without it, so Home would always read as active. */
  end?: boolean
  adminOnly?: boolean
  /** A count to show on the row, e.g. colours to reorder. Hidden at zero. */
  badge?: number
  /** Shown but not open here: the demo leaves this section out. */
  locked?: boolean
}

const NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: HomeRoundedIcon, end: true },
  { to: '/keycap-tray', label: 'Keycap tray', icon: GridViewRoundedIcon },
  { to: '/switch-tray', label: 'Switch tray', icon: KeyboardRoundedIcon },
  { to: '/tool-tray', label: 'Tool tray', icon: HandymanRoundedIcon },
  { to: '/gridfinity', label: 'Gridfinity', icon: AppsRoundedIcon },
  { to: '/cabinet', label: 'Tray cabinet', icon: WarehouseRoundedIcon },
  { to: '/shaper-designer', label: 'Shaper designer', icon: ArchitectureRoundedIcon },
  { to: '/bambu-designer', label: 'Bambu designer', icon: ViewInArRoundedIcon },
  { to: '/playground', label: 'AI playground', icon: AutoAwesomeRoundedIcon },
  { to: '/library', label: 'Library', icon: CollectionsBookmarkRoundedIcon },
  { to: '/filaments', label: 'Filaments', icon: Inventory2RoundedIcon },
  { to: '/maintenance', label: 'Maintenance', icon: BuildCircleRoundedIcon },
  { to: '/settings', label: 'Settings', icon: TuneRoundedIcon },
  { to: '/admin', label: 'Admin', icon: AdminPanelSettingsRoundedIcon, adminOnly: true },
]

/** Read by a screen reader, drawn nowhere: the badge itself is only a number. */
const visuallyHidden = {
  position: 'absolute', width: 1, height: 1, p: 0, m: '-1px',
  overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0,
} as const

const SIDEBAR_WIDTH = 260
const SIDEBAR_WIDTH_COLLAPSED = 76
const COLLAPSE_KEY = 'shapepilot:nav-collapsed'

// The two screens that orient rather than get worked in carry a full-bleed
// photograph under a matched veil. Matched on the exact path: an open tray
// (`/keycap-tray/:id`) is a working surface and keeps its plain ground.
const PAGE_BACKDROPS: Record<string, string> = {
  '/': 'home',
  '/keycap-tray': 'keycap-tray',
}

const readCollapsed = (): boolean => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * A floating, rounded left sidebar in the native-iOS idiom: frosted glass over
 * the page wash, squircle rows, a lifting shadow, an Apple-timed hover fade.
 * On `md` and up it collapses to an icon rail (choice persisted); below `md`
 * the same nav slides in as a temporary drawer from a glass top bar. The nav
 * is real routes throughout — the back button and a copied URL both work.
 */
export function AppShell() {
  return (
    <AppMenuProvider>
      <TourProvider>
        <AppShellFrame />
      </TourProvider>
    </AppMenuProvider>
  )
}

function AppShellFrame() {
  const theme = useTheme()
  const { instance } = useMsal()
  const { pathname } = useLocation()
  const backdrop = PAGE_BACKDROPS[pathname]
  const glass = glassFor(theme)
  const shadow = SHADOW[theme.palette.mode]
  // `defaultMatches: true` keeps the permanent sidebar (and its single
  // "Sections" landmark) present when `matchMedia` is unavailable, e.g. jsdom.
  const permanent = useMediaQuery(theme.breakpoints.up('md'), {
    defaultMatches: true,
    noSsr: true,
  })
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const role = profile?.role ?? null
  const [demo] = useState(isDemoMode)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)

  useEffect(() => {
    let cancelled = false
    void getSettings()
      .then(result => { if (!cancelled) setProfile(result.profile) })
      // A shell that cannot read the profile still has to render the app; the
      // account block is simply absent and admin rows stay hidden.
      .catch(() => { if (!cancelled) setProfile(null) })
    return () => { cancelled = true }
  }, [])

  // How many colours need reordering, for administrators -- the only accounts
  // that can see printer stock, bar the demo with its invented one. Counted on load and again whenever you leave
  // Filaments or its Orders page, since that is where the counts behind it change. A
  // failure is silent: a missing badge is not worth an error in the shell.
  const [reorderCount, setReorderCount] = useState(0)
  const onFilaments = pathname === '/filaments' || pathname.startsWith('/filaments/')
  useEffect(() => {
    if ((role !== 'admin' && !demo) || onFilaments) return
    let cancelled = false
    void Promise.all([getOrders(), getFilamentUsage()])
      .then(([book, usage]) => {
        if (cancelled) return
        // The shelf exactly as the page derives it, so the badge never disagrees.
        const used = new Map((usage?.colors ?? []).map(color => [color.key, color.grams]))
        const ledgers = ledgerOf(book.orders, used, book.adjustments)
        setReorderCount(stockOf(
          usage?.ams ?? null,
          key => ledgers.get(key)?.rollsOnHand ?? 0,
          key => ledgers.get(key),
          key => ledgers.get(key)?.onOrder.length ?? 0,
        ).filter(entry => entry.status === 'reorder').length)
      })
      .catch(() => { if (!cancelled) setReorderCount(0) })
    return () => { cancelled = true }
  }, [role, demo, onFilaments])

  // A permanent sidebar and a temporary drawer are never mounted at once, so
  // there is exactly one `navigation` landmark named "Sections" on the page.
  useEffect(() => {
    if (permanent) setDrawerOpen(false)
  }, [permanent])

  const toggleCollapsed = useCallback(() => {
    setCollapsed(prev => {
      const next = !prev
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
  }, [])

  const items = NAV
    .filter(item => !item.adminOnly || role === 'admin')
    .map(item => (item.to === '/filaments' ? { ...item, badge: reorderCount } : item))
    .map(item => (demo && demoLockedSection(item.to) ? { ...item, locked: true } : item))
  const signOut = () => {
    if (demo) { exitDemo(); return }
    // Redirect, matching how signing in works: ending the session only in this
    // browser would leave the next sign-in silently reusing the same account.
    void instance.logoutRedirect({ account: instance.getActiveAccount() })
  }

  const glassSurface = {
    background: glass.fill,
    backdropFilter: glass.backdrop,
    WebkitBackdropFilter: glass.backdrop,
    '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))': {
      background: theme.palette.background.paper,
    },
  } as const

  return (
    <Box sx={{ height: '100dvh', display: 'flex', overflow: 'hidden' }}>
      <Box
        component="a"
        href="#main"
        sx={{
          position: 'absolute',
          left: -9999,
          top: 0,
          zIndex: theme.zIndex.drawer + 2,
          p: 1,
          borderRadius: '14px',
          bgcolor: 'background.paper',
          '&:focus': { left: 8, top: 8 },
        }}
      >
        Skip to content
      </Box>

      {permanent ? (
        <Box
          component="aside"
          sx={{
            ...glassSurface,
            mt: `calc(${theme.spacing(1.5)} + var(--sp-safe-top))`,
            mb: `calc(${theme.spacing(1.5)} + var(--sp-safe-bottom))`,
            ml: `calc(${theme.spacing(1.5)} + var(--sp-safe-left))`,
            mr: 1.5,
            width: collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH,
            flexShrink: 0,
            borderRadius: '14px',
            border: `1px solid ${glass.border}`,
            boxShadow: shadow,
            overflow: 'hidden',
            transition: `width 0.25s ${EASE_IOS}`,
          }}
        >
          <SidebarBody
            profile={profile}
            onSignOut={signOut}
            items={items}
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
          />
        </Box>
      ) : (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          PaperProps={{
            sx: {
              ...glassSurface,
              width: SIDEBAR_WIDTH,
              border: 'none',
              borderRight: `1px solid ${glass.border}`,
              borderRadius: '0 14px 14px 0',
              backgroundImage: 'none',
              boxShadow: shadow,
              pt: 'var(--sp-safe-top)',
              pb: 'var(--sp-safe-bottom)',
              pl: 'var(--sp-safe-left)',
            },
          }}
        >
          <SidebarBody
            items={items}
            profile={profile}
            onSignOut={signOut}
            onNavigate={() => setDrawerOpen(false)}
          />
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {!permanent && (
          <Box
            component="header"
            sx={{
              ...glassSurface,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              // The status bar sits on top of this bar, so the hamburger has to
              // start below it; without this it is unreachable on a notched phone.
              pt: `calc(${theme.spacing(1)} + var(--sp-safe-top))`,
              pb: 1,
              pl: `calc(${theme.spacing(1.5)} + var(--sp-safe-left))`,
              pr: `calc(${theme.spacing(1.5)} + var(--sp-safe-right))`,
              borderBottom: `1px solid ${glass.border}`,
            }}
          >
            <IconButton
              aria-label="Open navigation"
              data-tour="nav-open"
              onClick={() => setDrawerOpen(true)}
              sx={{ borderRadius: '14px' }}
            >
              <MenuRoundedIcon />
            </IconButton>
            <Typography
              component="span"
              sx={{ fontWeight: 650, letterSpacing: '-0.01em', fontSize: '0.9375rem', flex: 1 }}
            >
              ShapePilot
            </Typography>
            <HelpMenu compact />
          </Box>
        )}

        {demo && <DemoBanner />}
        <AppMenuBar />

        <Box
          component="main"
          id="main"
          sx={{
            position: 'relative',
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            // Below md the header covers the top and nothing covers the left;
            // at md and up there is no header, and the sidebar holds the left.
            pt: { xs: 1.5, md: `calc(${theme.spacing(2)} + var(--sp-safe-top))` },
            pb: {
              xs: `calc(${theme.spacing(1.5)} + var(--sp-safe-bottom))`,
              md: `calc(${theme.spacing(2)} + var(--sp-safe-bottom))`,
            },
            pl: { xs: `calc(${theme.spacing(1.5)} + var(--sp-safe-left))`, md: 2 },
            pr: {
              xs: `calc(${theme.spacing(1.5)} + var(--sp-safe-right))`,
              md: `calc(${theme.spacing(2)} + var(--sp-safe-right))`,
            },
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {backdrop && <PageBackdrop name={backdrop} />}
          <Box
            sx={{
              position: 'relative',
              zIndex: 1,
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Outlet />
          </Box>
        </Box>
      </Box>
      {demo && <DemoNotice />}
      {demo && <FirstVisitOffer />}
    </Box>
  )
}

function SidebarBody({
  items,
  profile,
  onSignOut,
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
}: {
  items: NavItem[]
  profile: AccountProfile | null
  onSignOut: () => void
  collapsed?: boolean
  onToggleCollapsed?: () => void
  onNavigate?: () => void
}) {
  const theme = useTheme()
  const glass = glassFor(theme)
  const stamp = useBuildStamp()
  const [demo] = useState(isDemoMode)

  return (
    <Stack sx={{ height: '100%', px: collapsed ? 1 : 1.5, py: 2, gap: 2 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          minHeight: 36,
        }}
      >
        {!collapsed && (
          <Typography
            component="span"
            sx={{
              pl: 1,
              fontWeight: 700,
              letterSpacing: '-0.01em',
              fontSize: '1.0625rem',
            }}
          >
            ShapePilot
          </Typography>
        )}
        {onToggleCollapsed && (
          <Tooltip title={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
            <IconButton
              size="small"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              aria-expanded={!collapsed}
              sx={{ borderRadius: '14px' }}
            >
              {collapsed
                ? <MenuRoundedIcon fontSize="small" />
                : <MenuOpenRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
      </Box>

      <Stack component="nav" aria-label="Sections" data-tour="nav" sx={{ gap: 0.5 }}>
        {items.map(item => {
          const Icon = item.icon
          const row = (
            <Box
              key={item.to}
              component={NavLink}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              data-tour={item.locked ? 'nav-locked' : undefined}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                gap: collapsed ? 0 : 1.25,
                px: collapsed ? 0 : 1.5,
                py: 1.25,
                borderRadius: '14px',
                fontSize: '0.9375rem',
                lineHeight: 1.2,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                color: 'text.secondary',
                transition: 'background 0.2s ease-in-out, color 0.2s ease-in-out',
                '& .MuiSvgIcon-root': { fontSize: '1.25rem', flexShrink: 0 },
                '&:hover': { background: glass.fillHover, color: 'text.primary' },
                '&.active': {
                  background: glass.fillActive,
                  color: 'text.primary',
                  fontWeight: 600,
                },
                ...(item.locked && { '& > :not(:last-child)': { opacity: 0.62 } }),
              }}
            >
              <Badge
                color="warning"
                badgeContent={item.badge}
                invisible={!item.badge}
                overlap="circular"
                slotProps={{ badge: { 'aria-hidden': true } as object }}
              >
                <Icon />
              </Badge>
              <Box
                component="span"
                sx={{
                  opacity: collapsed ? 0 : 1,
                  width: collapsed ? 0 : 'auto',
                  transition: `opacity 0.15s ${EASE_IOS}`,
                }}
              >
                {item.label}
                {item.badge ? (
                  <Box component="span" sx={visuallyHidden}>
                    {`, ${item.badge} to reorder`}
                  </Box>
                ) : null}
                {item.locked && <Box component="span" sx={visuallyHidden}>, not in the demo</Box>}
              </Box>
              {item.locked && !collapsed && (
                <LockOutlinedIcon aria-hidden sx={{ ml: 'auto', '&&': { fontSize: '1rem' } }} />
              )}
            </Box>
          )

          return collapsed ? (
            <Tooltip key={item.to} title={item.locked ? `${item.label} · not in the demo` : item.label} placement="right">
              {row}
            </Tooltip>
          ) : row
        })}
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0 }} />

      <HelpMenu collapsed={collapsed} onPick={onNavigate} />

      {/* Who is signed in, and the way out. Above the build stamp because it
          is about the person rather than the deployment, and one hairline
          apart so the two do not read as one block. */}
      {profile && (
        <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 1.25, mb: 0.5 }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start' }}
          >
            <Tooltip
              title={collapsed ? (profile.displayName ?? profile.email ?? 'Signed in') : ''}
              placement="right"
              disableHoverListener={!collapsed}
            >
              <Avatar
                sx={{
                  width: 28,
                  height: 28,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  bgcolor: 'action.selected',
                  color: 'text.primary',
                }}
              >
                {initialsOf(profile)}
              </Avatar>
            </Tooltip>
            {!collapsed && (
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                  {profile.displayName ?? 'Signed in'}
                </Typography>
                {profile.email && (
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {profile.email}
                  </Typography>
                )}
              </Box>
            )}
            {!collapsed && (
              <Tooltip title={demo ? 'Exit demo' : AUTH_ENABLED
                ? 'End this session'
                : 'No session to end: this build runs with the development bypass'}
              >
                <span>
                  <IconButton
                    size="small"
                    aria-label={demo ? 'Exit demo' : 'Sign out'}
                    disabled={!AUTH_ENABLED && !demo}
                    onClick={onSignOut}
                    sx={{ borderRadius: '14px' }}
                  >
                    <LogoutRoundedIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </Stack>
          {collapsed && (
            <Tooltip title={demo ? 'Exit demo' : 'Sign out'} placement="right">
              <span>
                <IconButton
                  size="small"
                  aria-label={demo ? 'Exit demo' : 'Sign out'}
                  disabled={!AUTH_ENABLED && !demo}
                  onClick={onSignOut}
                  sx={{ borderRadius: '14px', display: 'flex', mx: 'auto', mt: 0.5 }}
                >
                  <LogoutRoundedIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          )}
        </Box>
      )}

      {/* Which build is live, answerable at a glance without opening a console
          or asking the API. Absent until it loads, and absent for good if it
          never does: a stamp is a convenience and must never look like a
          failure. */}
      {stamp && (
        <Tooltip
          title={`ShapePilot ${formatBuildStamp(stamp)}`}
          placement={collapsed ? 'right' : 'top'}
        >
          <Typography
            variant="body2"
            component="p"
            sx={{
              px: collapsed ? 0 : 1.5,
              color: 'text.secondary',
              fontSize: '0.6875rem',
              textAlign: collapsed ? 'center' : 'left',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {collapsed ? (stamp.buildNumber || stamp.build) : formatBuildStamp(stamp)}
          </Typography>
        </Tooltip>
      )}
    </Stack>
  )
}

/** Two letters from the name, or one from the sign-in address. */
function initialsOf(profile: AccountProfile): string {
  const name = profile.displayName?.trim()
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean)
    return (parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`
      : parts[0].slice(0, 2)).toUpperCase()
  }
  return (profile.email?.trim()[0] ?? '?').toUpperCase()
}
