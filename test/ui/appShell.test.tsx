// @vitest-environment jsdom
//
// Real URL routing: each section is its own address, the browser's history
// works, and an unknown path lands on a recoverable page rather than a blank
// screen or a silently swapped global view.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MsalProvider } from '@azure/msal-react'
import { AppShell } from '../../src/app/AppShell.tsx'

// The repo's own .env.local sets VITE_AUTH_MODE=development, which correctly
// disables sign-out -- the dev bypass has no session to end. The behaviour
// worth pinning is the deployed one, so auth is forced on here.
vi.mock('../../src/auth/msal.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  AUTH_ENABLED: true,
}))
import { ThemeModeProvider } from '../../src/theme/ThemeModeProvider.tsx'

const settingsResponse = (role: 'user' | 'admin') => ({
  preferences: { themeMode: 'system', units: 'mm', reducedMotion: 'system' },
  profile: {
    tenantId: 't', oid: 'o', displayName: 'Test', email: 't@example.invalid',
    role, authSource: 'entra',
  },
})

const logger = {
  clone: () => logger,
  verbose: () => {}, info: () => {}, warning: () => {}, error: () => {}, trace: () => {},
}

let logoutCalls: unknown[] = []
/** Extra JSON bodies by URL fragment, checked before the defaults. */
let responses: Record<string, unknown> = {}

/** Only what the shell touches: an active account and a redirect sign-out. */
const stubMsal = () => ({
  getActiveAccount: () => ({ homeAccountId: 'a', environment: 'e', tenantId: 't',
    username: 'maker@example.invalid', localAccountId: 'o' }),
  logoutRedirect: (request: unknown) => { logoutCalls.push(request); return Promise.resolve() },
  addEventCallback: () => null,
  removeEventCallback: () => {},
  initialize: () => Promise.resolve(),
  getAllAccounts: () => [],
  setActiveAccount: () => {},
  enableAccountStorageEvents: () => {},
  disableAccountStorageEvents: () => {},
  getLogger: () => logger,
  initializeWrapperLibrary: () => {},
})

const renderAt = (path: string, role: 'user' | 'admin' = 'user') => {
  logoutCalls = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : String(input)
    // Longest fragment first, so /api/filaments/usage is not answered as /api/filaments.
    const extra = Object.keys(responses).sort((a, b) => b.length - a.length)
      .find(fragment => url.includes(fragment))
    if (extra) return Response.json(responses[extra])
    if (url.includes('/api/settings')) {
      return new Response(JSON.stringify(settingsResponse(role)), {
        status: 200, headers: { 'content-type': 'application/json' },
      })
    }
    if (url.includes('/version.json')) {
      return new Response(JSON.stringify({
        app: 'shapepilot', version: '2.5.3', build: '33410527399-1', buildNumber: '4',
        commit: 'a1b2c3d4e5f6',
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 202, headers: { 'content-type': 'application/json' },
    })
  })

  return render(
    <ThemeModeProvider initialPreference="light">
      <MsalProvider instance={stubMsal() as never}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<h1>Home stub</h1>} />
            <Route path="/projects" element={<h1>Projects stub</h1>} />
            <Route path="/keycap-tray" element={<h1>Designer stub</h1>} />
            <Route path="/shaper-designer" element={<h1>Shaper stub</h1>} />
            <Route path="/bambu-designer" element={<h1>Bambu stub</h1>} />
            <Route path="/playground" element={<h1>Playground stub</h1>} />
            <Route path="/settings" element={<h1>Settings stub</h1>} />
            <Route path="/admin" element={<h1>Admin stub</h1>} />
            <Route path="*" element={<h1>Page not found</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
      </MsalProvider>
    </ThemeModeProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  responses = {}
})

test('the shell renders a real navigation region with a skip link', async () => {
  renderAt('/keycap-tray')
  assert.ok(screen.getByRole('navigation', { name: 'Sections' }))
  assert.ok(screen.getByRole('main'))
  assert.ok(screen.getByRole('link', { name: 'Skip to content' }))
  assert.ok(screen.getByRole('heading', { name: 'Designer stub' }))
})

test('navigating changes the URL and the rendered section', async () => {
  const user = userEvent.setup()
  renderAt('/keycap-tray')
  await user.click(screen.getByRole('link', { name: 'Settings' }))
  assert.ok(await screen.findByRole('heading', { name: 'Settings stub' }))
  assert.equal(screen.queryByRole('heading', { name: 'Designer stub' }), null)
})

test('the admin link only appears for an administrator', async () => {
  renderAt('/keycap-tray', 'user')
  await waitFor(() => expect(screen.getByRole('link', { name: 'Keycap tray' })).toBeTruthy())
  assert.equal(screen.queryByRole('link', { name: 'Admin' }), null)

  cleanup()
  renderAt('/keycap-tray', 'admin')
  assert.ok(await screen.findByRole('link', { name: 'Admin' }))
})

test('an unknown address renders the not-found page inside the shell', async () => {
  renderAt('/does-not-exist')
  assert.ok(screen.getByRole('heading', { name: 'Page not found' }))
  assert.ok(screen.getByRole('navigation', { name: 'Sections' }))
})

test('the active section is marked for assistive technology and sighted users', async () => {
  renderAt('/settings')
  const active = screen.getByRole('link', { name: 'Settings' })
  assert.ok(active.className.includes('active'))
})

test('every designer has its own nav entry and its own address', async () => {
  const sections: [string, string][] = [
    ['/', 'Home'],
    ['/keycap-tray', 'Keycap tray'],
    ['/shaper-designer', 'Shaper designer'],
    ['/bambu-designer', 'Bambu designer'],
    ['/playground', 'AI playground'],
  ]
  for (const [path, label] of sections) {
    renderAt(path)
    await waitFor(() => expect(screen.getByRole('link', { name: label })).toBeTruthy())
    // Real routing, not a view switch: the nav link points at the address.
    assert.equal(screen.getByRole('link', { name: label }).getAttribute('href'), path)
    cleanup()
  }
})

test('the nav marks only the current section as current', async () => {
  renderAt('/bambu-designer')
  await waitFor(() => expect(screen.getByRole('link', { name: 'Bambu designer' })).toBeTruthy())

  const current = screen.getByRole('link', { name: 'Bambu designer' })
  assert.equal(current.getAttribute('aria-current'), 'page')
  for (const other of ['Home', 'Keycap tray', 'Shaper designer', 'AI playground']) {
    assert.notEqual(screen.getByRole('link', { name: other }).getAttribute('aria-current'), 'page')
  }
  // Projects is no longer a top-level section: it lives inside the keycap designer.
  assert.equal(screen.queryByRole('link', { name: 'Projects' }), null)
})

test('each designer route renders exactly one main and one h1', async () => {
  for (const path of ['/shaper-designer', '/bambu-designer', '/playground']) {
    renderAt(path)
    await waitFor(() => expect(screen.getAllByRole('main')).toHaveLength(1))
    assert.equal(screen.getAllByRole('heading', { level: 1 }).length, 1, path)
    cleanup()
  }
})

test('the sidebar names the build that is running', async () => {
  renderAt('/keycap-tray')
  // Which build is live has to be answerable at a glance -- during a deploy it
  // is the difference between "the fix is not working" and "the fix is not there".
  // The release counter, not the run identity: `build` is unique per attempt so
  // an image tag names one build, which makes it useless to read aloud.
  await waitFor(() => expect(screen.getByText('2.5.3 · build 4 · a1b2c3d')).toBeTruthy())
})

test('a build stamp that will not load is absent, not an error', async () => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : String(input)
    if (url.includes('/version.json')) return new Response(null, { status: 503 })
    if (url.includes('/api/settings')) {
      return new Response(JSON.stringify(settingsResponse('user')), {
        status: 200, headers: { 'content-type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 202 })
  })
  render(
    <ThemeModeProvider initialPreference="light">
      <MemoryRouter initialEntries={['/keycap-tray']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/keycap-tray" element={<h1>Designer stub</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeModeProvider>,
  )
  await waitFor(() => expect(screen.getByRole('link', { name: 'Keycap tray' })).toBeTruthy())
  // The nav still works and nothing claims to have failed.
  assert.equal(screen.queryByText(/build /), null)
  assert.equal(screen.queryByRole('alert'), null)
})

test('the sidebar names who is signed in, and offers the way out', async () => {
  renderAt('/keycap-tray')
  await waitFor(() => expect(screen.getByText('Test')).toBeTruthy())
  assert.ok(screen.getByText('t@example.invalid'))

  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  // Redirect, not a local cache clear: ending it only in this browser would
  // leave the next sign-in silently reusing the same account.
  assert.equal(logoutCalls.length, 1)
})

test('Home is only active on Home, not on every route beneath it', async () => {
  // `/` prefix-matches everything, so without an exact match the Home row would
  // read as current on every page in the app.
  renderAt('/settings')
  await waitFor(() => expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy())
  assert.notEqual(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current'), 'page')
  assert.equal(screen.getByRole('link', { name: 'Settings' }).getAttribute('aria-current'), 'page')
})

// iOS draws its status bar over the page (viewport-fit=cover plus a
// black-translucent status bar in index.html), which once left the mobile
// header's only control sitting underneath it and untappable. jsdom will not
// resolve env(), so what is pinned is that each edge asks for its inset.
test('the mobile header keeps its controls clear of the status bar', async () => {
  // Below md, so the shell renders the header rather than the permanent sidebar.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
  renderAt('/keycap-tray')

  const header = await waitFor(() => {
    const el = document.querySelector('header')
    assert.ok(el, 'the mobile header should render below md')
    return el
  })
  const css = [...document.querySelectorAll('style')].map(s => s.textContent ?? '').join('\n')
  const cls = [...header.classList].find(c => css.includes(`.${c}{`) || css.includes(`.${c} `))
  assert.ok(cls, 'the header should carry an emotion class')
  const rule = css.slice(css.indexOf(`.${cls}{`))
  const block = rule.slice(0, rule.indexOf('}') + 1)

  assert.match(block, /padding-top:\s*calc\([^)]*var\(--sp-safe-top\)\)/,
    'the header must clear the status bar, or the hamburger is untappable')
  assert.match(block, /padding-left:\s*calc\([^)]*var\(--sp-safe-left\)\)/)
  assert.match(block, /padding-right:\s*calc\([^)]*var\(--sp-safe-right\)\)/)
})

// The shell carries the reorder count so a low spool is seen from any page, not
// only from the Filaments page nobody opens until they are already out.
test('an administrator sees how many colours to reorder on the Filaments link', async () => {
  const slot = (slotId: string, color: string, remainingPercent: number) => ({
    amsId: '0', slotId, key: null, material: 'PLA', subBrand: 'PLA Basic', color, remainingPercent,
  })
  responses = {
    '/api/filaments/usage': {
      colors: [], unmatched: [], untracked: [], mappings: [],
      coverage: { prints: 0, since: null, grams: 0, unweighedEntries: 0 },
      ams: {
        receivedAt: '2026-09-16T14:00:00.000Z',
        slots: [
          { ...slot('0', '#6F5034', 12), key: 'bambu-lab/pla/basic/cocoa-brown-10802' },
          { ...slot('1', '#8E9089', 9), key: 'bambu-lab/pla/basic/gray-10103' },
          { ...slot('2', '#FF9016', 98), key: 'bambu-lab/pla/basic/pumpkin-orange-10301' },
        ],
      },
    },
    // Gray has a spare on the shelf; Cocoa Brown does not.
    '/api/filaments/orders': {
      adjustments: [],
      orders: [{
        id: 'o1', createdAt: '', invoice: null, source: 'bambu-us-invoice', orderNumber: 'n1',
        orderedAt: '2026-09-04', deliveredAt: '2026-09-04', currency: 'USD', orderDiscount: 0, credit: 0, shipping: 0,
        grandTotal: null, note: null,
        lines: [{
          key: 'bambu-lab/pla/basic/gray-10103', description: 'Gray', sku: null, variant: 'spool',
          gramsPerUnit: 1000, quantity: 2, unitPrice: 20, discount: 0, tax: 0,
        }],
      }],
    },
  }
  renderAt('/keycap-tray', 'admin')
  assert.ok(await screen.findByRole('link', { name: 'Filaments, 1 to reorder' }))

  cleanup()
  renderAt('/keycap-tray', 'user')
  await waitFor(() => expect(screen.getByRole('link', { name: 'Filaments' })).toBeTruthy())
  assert.equal(screen.queryByRole('link', { name: /to reorder/ }), null)
})
