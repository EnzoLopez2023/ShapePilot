// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strFromU8, unzipSync } from 'fflate'
import { chainFixture } from '../../src/features/bambu-designer/chainFixture.ts'

const studio = vi.hoisted(() => ({ open: vi.fn(async (_bytes: ArrayBuffer, _name: string) => {}) }))
vi.mock('../../src/export/bambuStudio.ts', () => ({ openInBambuStudio: studio.open }))
const store = vi.hoisted(() => ({ files: new Map<string, ArrayBuffer>() }))
vi.mock('../../src/import/assetStore.ts', () => ({
  putAsset: async (bytes: ArrayBuffer, filename: string) => {
    store.files.set('h', bytes)
    return { hash: 'h', filename, byteLength: bytes.byteLength }
  },
  getAsset: async (hash: string) => store.files.has(hash) ? { bytes: store.files.get(hash) } : undefined,
}))

const { default: ChainColoursDialog } =
  await import('../../src/features/bambu-designer/components/ChainColoursDialog.tsx')

const onClose = vi.fn()
const show = () => render(<ChainColoursDialog open colors={[]} trays={null} onClose={onClose} />)
const upload = (bytes: Uint8Array<ArrayBuffer>) =>
  userEvent.upload(screen.getByLabelText('Chain 3MF'), new File([bytes], 'My chain.3mf'))

beforeEach(() => { localStorage.clear(); store.files.clear(); studio.open.mockClear(); onClose.mockClear() })
afterEach(cleanup)

test('a chain is opened, given five colours and sent to Studio, then remembered', async () => {
  const user = userEvent.setup()
  show()
  expect((screen.getByRole('button', { name: 'Open in Bambu Studio' }) as HTMLButtonElement).disabled).toBe(true)
  await upload(chainFixture())
  await user.click(await screen.findByRole('button', { name: '5 colours' }))
  // Until one is picked the chain looks as it does in the file.
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('#FFFFFF, #545454, #042F56, #545454, #FFFFFF')

  fireEvent.change(screen.getByLabelText('Underside custom colour'), { target: { value: '#c12e1f' } })
  await user.click(screen.getByRole('button', { name: 'Open in Bambu Studio' }))

  expect(studio.open).toHaveBeenCalledTimes(1)
  const [bytes, name] = studio.open.mock.calls[0]
  expect(name).toBe('My chain 5 colours')
  const settings = JSON.parse(strFromU8(unzipSync(new Uint8Array(bytes))['Metadata/project_settings.config'])) as
    { filament_colour: string[] }
  expect(settings.filament_colour).toEqual(['#042F56', '#FFFFFF', '#545454', '#545454', '#C12E1F'])
  expect(onClose).toHaveBeenCalled()

  cleanup()
  show()
  await waitFor(() => expect(screen.getByText('My chain.3mf')).toBeTruthy())
  expect(screen.getByRole('button', { name: '5 colours' }).getAttribute('aria-pressed')).toBe('true')
  expect((screen.getByLabelText('Underside custom colour') as HTMLInputElement).value).toBe('#c12e1f')
})

test('some other 3MF is refused and nothing can be exported', async () => {
  show()
  await upload(chainFixture({ bands: [[0, 5, '4'], [5, 10, '8']] }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/not a chain/))
  expect((screen.getByRole('button', { name: 'Download 3MF' }) as HTMLButtonElement).disabled).toBe(true)
})
