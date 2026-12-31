// @vitest-environment jsdom
//
// The demo: open without an account, never on the network, and with the three
// locked designers still in the navigation.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../src/auth/msal.ts', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  AUTH_ENABLED: true,
}))
vi.mock('@azure/msal-react', () => ({
  useMsal: () => ({ instance: { getActiveAccount: () => null }, accounts: [] }),
  AuthenticatedTemplate: () => null,
  UnauthenticatedTemplate: ({ children }: { children: React.ReactNode }) => children,
}))

import { AuthGuard } from '../../src/auth/AuthGuard.tsx'
import { AppRoutes } from '../../src/app/routes.tsx'
import { apiRequest } from '../../src/services/http.ts'
import { deviceStore } from '../../src/state/browserStorage.ts'
import { ThemeModeProvider } from '../../src/theme/ThemeModeProvider.tsx'

const network = vi.fn(async (_input: RequestInfo | URL) => new Response('{}', { status: 200 }))

const open = (path: string) => render(
  <ThemeModeProvider initialPreference="light">
    <MemoryRouter initialEntries={[path]}>
      <AuthGuard><AppRoutes /></AuthGuard>
    </MemoryRouter>
  </ThemeModeProvider>,
)

const apiCalls = () => network.mock.calls.map(([input]) => String(input)).filter(url => !url.includes('version.json'))

beforeEach(() => {
  sessionStorage.setItem('shapepilot:demo', '1')
  sessionStorage.setItem('shapepilot:demo:tours-seen', '1')
  network.mockClear()
  vi.stubGlobal('fetch', network)
  for (const name of ['ResizeObserver', 'IntersectionObserver']) {
    vi.stubGlobal(name, class { observe() {} unobserve() {} disconnect() {} })
  }
})

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('signed out, the landing page offers the demo and nothing else opens', () => {
  sessionStorage.clear()
  open('/')
  expect(screen.getAllByRole('button', { name: /Browse read-only demo/ }).length).toBe(2)
  expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull()
})

test('the demo opens without an account and leads with its five sections', async () => {
  open('/')
  expect(await screen.findByRole('region', { name: 'Demo workspace' })).toBeTruthy()
  const highlights = await screen.findByRole('region', { name: 'Start with these' })
  expect(within(highlights).getAllByRole('link').map(a => a.getAttribute('href')))
    .toEqual(['/gridfinity', '/cabinet', '/library', '/filaments', '/maintenance'])
})

test('the locked sections keep their links, and open a page that says so', async () => {
  open('/')
  const nav = await screen.findByRole('navigation', { name: 'Sections' })
  for (const [name, href] of [
    ['Shaper designer', '/shaper-designer'], ['Bambu designer', '/bambu-designer'], ['AI playground', '/playground'],
  ]) {
    const link = within(nav).getByRole('link', { name: new RegExp(`${name}.*not in the demo`, 'i') })
    expect(link.getAttribute('href')).toBe(href)
  }
  await userEvent.click(within(nav).getByRole('link', { name: /Bambu designer/i }))
  expect(await screen.findByRole('heading', { name: 'Bambu designer is not in the demo' })).toBeTruthy()
})

test.each(['/shaper-designer', '/playground', '/admin/users'])('%s is locked however it is reached', async path => {
  open(path)
  expect(await screen.findByRole('heading', { name: /is not in the demo$/ })).toBeTruthy()
})

test.each([
  ['/library', 'Drawer bins, assorted'],
  ['/filaments', 'In the AMS'],
  ['/maintenance', 'inside the chamber'],
])('%s fills in from sample data, with no request sent', async (path, text) => {
  open(path)
  await waitFor(() => expect(screen.getAllByText(new RegExp(text)).length).toBeGreaterThan(0), { timeout: 5_000 })
  expect(apiCalls()).toEqual([])
})

test('a save is refused, says so, and is not sent', async () => {
  open('/settings')
  await screen.findByRole('region', { name: 'Demo workspace' })
  await expect(apiRequest('/cabinets', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 403 })
  expect(await screen.findByText(/The demo is read-only/)).toBeTruthy()
  expect(apiCalls()).toEqual([])
})

test('the demo leaves the owner’s saved view settings alone', () => {
  localStorage.setItem('mine', 'kept')
  deviceStore()?.setItem('mine', 'changed')
  expect(localStorage.getItem('mine')).toBe('kept')
})

test('a tour starts from the help menu, steps with the arrows and ends with Escape', async () => {
  open('/')
  await userEvent.click((await screen.findAllByRole('button', { name: 'Help & tours' }))[0])
  await userEvent.click(await screen.findByRole('menuitem', { name: /ShapePilot tour/ }))
  expect(await screen.findByRole('dialog', { name: 'Welcome to ShapePilot' })).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(await screen.findByRole('dialog', { name: 'Everything is in here' })).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  expect(await screen.findByRole('dialog', { name: 'Welcome to ShapePilot' })).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('a section tour goes to its page, and leaving that page ends it', async () => {
  open('/')
  await userEvent.click((await screen.findAllByRole('button', { name: 'Help & tours' }))[0])
  await userEvent.click(await screen.findByRole('menuitem', { name: /^Maintenance/ }))
  expect(await screen.findByRole('dialog', { name: 'What the printer needs' })).toBeTruthy()
  expect(await screen.findByRole('heading', { level: 1, name: /maintenance/i }, { timeout: 5_000 })).toBeTruthy()
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('link', { name: /Settings/ }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})
