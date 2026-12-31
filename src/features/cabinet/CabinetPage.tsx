// A case of dadoed shelves for finished keycap trays.
//
// Parametric and stateless on the server: the whole design is the dozen numbers
// in the panel on the right, kept in this browser (state/params.ts). What comes
// out is a cut list and one Shaper SVG per panel, which is the only artefact a
// wooden case actually needs -- there is no mesh to print. The 3D view is the
// same panels assembled, built from those cut drawings (model/solid.ts).
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  Alert, Box, Button, Checkbox, Divider, FormControlLabel, List, ListItemButton, ListItemText,
  MenuItem, Paper, Snackbar, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField,
  ToggleButton, ToggleButtonGroup, Typography, useTheme,
} from '@mui/material'
import { zipSync, strToU8 } from 'fflate'
import LengthField from '../../components/LengthField.tsx'
import HoverTooltip from '../../components/HoverTooltip.tsx'
import { standardMenu, useAppMenu } from '../../components/menu/AppMenu.tsx'
import { writeShaperSvg } from '../../export/shaperSvg.ts'
import { writeDxf } from '../../export/dxf.ts'
import { safeFilename, triggerDownload } from '../../export/download.ts'
import { bboxDimensions } from '../../components/viewport3d/dimensions.ts'
import { formatLength, formatMeasure, formatSize } from '../../units.ts'
import { cabinetDims, checkCabinet, cutList, screwPositionsMm } from './model/cabinet.ts'
import { PANEL_DRAWINGS, PANEL_LABELS } from './export/cutDrawing.ts'
import type { PanelId } from './export/cutDrawing.ts'
import {
  DEFAULT_CABINET_SETTINGS, loadCabinetSettings, saveCabinetSettings,
} from './state/params.ts'
import type { CabinetSettings } from './state/params.ts'
import CabinetElevations from './components/CabinetElevations.tsx'
import { OpenCabinetDialog, SaveCabinetDialog } from './components/SavedCabinetDialogs.tsx'
import { saveCabinet } from './state/saved.ts'
import CabinetPartView from './components/CabinetPartView.tsx'
import { cabinetSolid, panelMesh } from './model/solid.ts'
import { BENCHPILOT_REACH, fitsReach } from '../../model/benchpilot.ts'
import { forReach } from '../../export/passThrough.ts'
import type { BenchPilotFeed, BenchPilotMount } from '../../model/benchpilot.ts'
import type { CabinetParams } from './model/cabinet.ts'
import { isDemoMode } from '../../demo/demoMode.ts'
import BuildGuideDialog from './components/BuildGuideDialog.tsx'
import { guideHtml } from './export/guideHtml.ts'
import { roughCutList } from './model/guide.ts'
import { LoadingState } from '../../components/LoadingState.tsx'

// three.js is a third of the bundle and the drawings are the default view, so
// the viewer is only fetched when someone actually switches to 3D.
const SolidViewer3D = lazy(() => import('../../components/viewport3d/SolidViewer3D.tsx'))

const PANEL_IDS: PanelId[] = ['side', 'top-bottom', 'back']

/** The parts list: the assembled case first, then each panel to be cut. */
type PartChoice = 'case' | PanelId

/** The wall half of the cleat: not part of the case, so not in the case colour. */
const WALL_CLEAT_COLOUR = '#8c7a62'

export default function CabinetPage() {
  const [settings, setSettings] = useState<CabinetSettings>(DEFAULT_CABINET_SETTINGS)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => { setSettings(loadCabinetSettings()); setLoaded(true) }, [])
  useEffect(() => { if (loaded) saveCabinetSettings(settings) }, [loaded, settings])

  const [part, setPart] = useState<PartChoice>('case')
  const [showBenchPilot, setShowBenchPilot] = useState(false)
  const [benchPilotMount, setBenchPilotMount] = useState<BenchPilotMount>('workstation')
  const [showTape, setShowTape] = useState(true)
  const reach = showBenchPilot ? BENCHPILOT_REACH[benchPilotMount] : null

  const { imperial, view, label, roughMarginMm, passThroughBitMm, passThroughFeed, ...rawParams } = settings
  const set = (patch: Partial<CabinetSettings>) =>
    setSettings(current => ({ ...current, ...patch }))

  // Keyed on the case's own numbers, so flipping units or views neither rebuilds
  // the solid nor moves the 3D camera.
  const paramsKey = JSON.stringify(rawParams)
  const params = useMemo(() => JSON.parse(paramsKey) as CabinetParams, [paramsKey])
  const dims = useMemo(() => cabinetDims(params), [params])
  const rows = useMemo(() => cutList(params), [params])
  const roughRows = useMemo(() => roughCutList(params, roughMarginMm), [params, roughMarginMm])
  const warnings = useMemo(() => checkCabinet(params), [params])
  const len = (mm: number) => formatLength(mm, imperial)

  const theme = useTheme()
  const solid = useMemo(() => (view === '3d' ? cabinetSolid(params) : null), [view, params])
  const partMesh = useMemo(
    () => (view === '3d' && part !== 'case' ? panelMesh(part, params) : null), [view, part, params])
  // With the reach shown, a panel that only fits turned is stood a quarter turn
  // (as the flat drawing does), and every panel is moved to the reach's corner.
  const partView = useMemo(() => {
    if (!partMesh) return null
    const [x0, y0, z0, x1, y1, z1] = partMesh.bbox
    const w = x1 - x0, h = y1 - y0
    const turned = !!reach && fitsReach(reach, w, h) && !(w <= reach.widthMm && h <= reach.heightMm)
    const positions = new Float32Array(partMesh.positions.length)
    for (let i = 0; i < positions.length; i += 3) {
      const x = partMesh.positions[i] - x0, y = partMesh.positions[i + 1] - y0
      positions[i] = turned ? y : x
      positions[i + 1] = turned ? w - x : y
      positions[i + 2] = partMesh.positions[i + 2] - z0
    }
    const size: [number, number, number] = turned ? [h, w, z1 - z0] : [w, h, z1 - z0]
    const mesh = {
      ...partMesh, positions, bbox: [0, 0, 0, ...size] as typeof partMesh.bbox,
    }
    return { mesh, size, turned }
  }, [partMesh, reach])
  const partDimensions = useMemo(
    () => partView && bboxDimensions(partView.mesh.bbox, v => formatMeasure(v, imperial)),
    [partView, imperial])
  const caseDimensions = useMemo(
    () => solid && bboxDimensions(solid.caseMesh.bbox, v => formatMeasure(v, imperial)),
    [solid, imperial])
  const partOutlines = useMemo(
    () => (reach && partView
      ? [{ x0: 0, y0: 0, x1: reach.widthMm, y1: reach.heightMm }]
      : undefined),
    [reach, partView])
  const extras = useMemo(() => solid && [
    { mesh: solid.trays, color: theme.palette.primary.main },
    ...(solid.wallCleat ? [{ mesh: solid.wallCleat, color: WALL_CLEAT_COLOUR }] : []),
  ], [solid, theme.palette.primary.main])

  // Every export starts with the label, so two cabinets never write the same names.
  const stem = safeFilename(label.trim() || `cabinet_${settings.trayCount}`)
  const [dialog, setDialog] = useState<'saveAs' | 'open' | 'guide' | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const saveNamed = (name: string) => {
    const next = { ...settings, label: name }
    setSettings(next)
    setDialog(null)
    saveCabinet(name, next)
      .then(() => setSaved(`Saved “${name}”.`))
      .catch(() => setSaved(isDemoMode()
        ? 'Not saved: the demo is read-only.'
        : 'Could not save: the server is unreachable.'))
  }

  // With the cut area shown, a panel longer than it is exported split for pass-through.
  const drawingFor = (panel: PanelId) => forReach(PANEL_DRAWINGS[panel](params), reach, passThroughBitMm, passThroughFeed)

  const download = (panel: PanelId, format: 'svg' | 'dxf') => {
    const drawing = drawingFor(panel)
    const base = `${stem}_${panel}`
    if (format === 'svg') {
      triggerDownload(writeShaperSvg(drawing), `${base}.svg`, 'image/svg+xml')
    } else {
      triggerDownload(writeDxf(drawing), `${base}.dxf`, 'image/vnd.dxf')
    }
  }

  const downloadAll = () => {
    const files: Record<string, Uint8Array> = {}
    for (const panel of PANEL_IDS) {
      files[`${stem}_${panel}.svg`] =
        strToU8(writeShaperSvg(drawingFor(panel)))
    }
    files[`${stem}_guide.html`] = strToU8(guideHtml(params, {
      title: label.trim() || `Tray cabinet — ${settings.trayCount} trays`,
      imperial, marginMm: roughMarginMm, reach, bitMm: passThroughBitMm, feed: passThroughFeed,
    }))
    files['CUT_LIST.txt'] = strToU8(
      `${label.trim() ? `${label.trim()} — ` : ''}Keycap tray cabinet — ${settings.trayCount} trays\n` +
      `Overall ${len(dims.overallWidthMm)} wide × ${len(dims.overallHeightMm)} high × ` +
      `${len(dims.panelDepthMm)} deep\n\n` +
      rows.map(r =>
        `${r.count} × ${r.part}: ${len(r.lengthMm)} × ${len(r.widthMm)} × ${len(r.thicknessMm)}` +
        `\n    ${r.note}`).join('\n') +
      `\n\nSlots: ${settings.trayCount} at ${len(dims.pitchMm)} pitch ` +
      `(${len(settings.dadoHeightMm)} dado + ${len(settings.gapMm)} clear).\n` +
      `Dados: ${dims.dadoFloorsMm.length} per side, ${len(settings.dadoDepthMm)} deep, ` +
      `floors at ${dims.dadoFloorsMm.map(v => len(v)).join(', ')} from the bottom end.\n` +
      `One gap of solid side below the lowest dado, and the same above the highest.\n` +
      (dims.cleat
        ? `Back groove: ${len(dims.backRabbetMm)} wide × ${len(dims.backRabbetMm)} deep in all ` +
          `four pieces, ${len(dims.backInsetMm)} in from the rear edge.\n` +
          `French cleat: the case half under the top, behind the back, long face to the wall; ` +
          `the spacer on the bottom behind the back. Mount the wall half with its high edge ` +
          `${len(dims.cleat.wallCleatDropMm)} below where the top of the case should be.\n`
        : `Back rabbet: ${len(dims.backRabbetMm)} × ${len(dims.backRabbetMm)} in all four pieces.\n`) +
      `Screws: through each side into the top and bottom at ` +
      `${screwPositionsMm(settings).map(v => len(v)).join(', ')} from the front edge, ` +
      `${len(settings.stockMm / 2)} in from each end.\n`)
    triggerDownload(
      zipSync(files, { level: 6 }),
      `${stem}.zip`,
      'application/zip')
  }

  // Working settings are remembered automatically; Save As keeps a named copy.
  useAppMenu(standardMenu({
    onOpen: () => setDialog('open'),
    onSave: () => (label.trim() ? saveNamed(label.trim()) : setDialog('saveAs')),
    onSaveAs: () => setDialog('saveAs'),
    exports: [
      { label: 'All panels (zip)', onClick: downloadAll },
      { label: 'Cut list and build guide…', onClick: () => setDialog('guide') },
      ...PANEL_IDS.map(id => ({ label: `${PANEL_LABELS[id]} SVG`, onClick: () => download(id, 'svg') })),
      ...PANEL_IDS.map(id => ({ label: `${PANEL_LABELS[id]} DXF`, onClick: () => download(id, 'dxf') })),
    ],
    canUndo: false,
    canRedo: false,
    canDuplicate: false,
    canDelete: false,
    view: [
      { label: 'Drawings', onClick: () => set({ view: '2d' }) },
      { label: '3D', onClick: () => set({ view: '3d' }) },
      { label: 'Whole case', onClick: () => setPart('case'), dividerBefore: true },
      ...PANEL_IDS.map(id => ({ label: PANEL_LABELS[id], onClick: () => setPart(id) })),
    ],
  }))

  const panel = { display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' } as const

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '200px minmax(0, 1fr) 320px' },
        gridTemplateRows: 'auto minmax(0, 1fr)',
        gap: 1.5,
        height: '100%',
        minHeight: 0,
        p: 1.5,
      }}
    >
      <Paper component="header" sx={{ gridColumn: '1 / -1', px: 2, py: 1.5 }}>
        <Stack
          direction="row" spacing={2}
          sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
        >
          <Typography variant="h3" component="h1">Tray cabinet</Typography>
          <TextField
            size="small" label="Label" value={label} sx={{ width: 220 }}
            placeholder={`cabinet_${settings.trayCount}`}
            onChange={e => set({ label: e.target.value.slice(0, 60) })}
            helperText=" "
            slotProps={{ htmlInput: { 'aria-label': 'Label, used to name exported files' } }}
          />
          <ToggleButtonGroup
            exclusive size="small" value={view}
            aria-label="Canvas view"
            onChange={(_e, v) => v && set({ view: v })}
          >
            <ToggleButton value="2d">Drawings</ToggleButton>
            <ToggleButton value="3d">3D</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 220 }}>
            {settings.trayCount} trays · {len(dims.overallWidthMm)} × {len(dims.overallHeightMm)} ×{' '}
            {len(dims.panelDepthMm)} · {dims.dadoFloorsMm.length} dados a side
            {dims.cleat ? ' · French cleat' : ''}
          </Typography>
        </Stack>
      </Paper>

      <Paper sx={{ ...panel, order: { xs: -1, md: 0 } }}>
        <Stack spacing={1} sx={{ p: 1.5, overflowY: 'auto', minHeight: 0 }}>
          <Typography variant="h3" component="h2">Parts</Typography>
          <List dense disablePadding aria-label="Parts">
            <ListItemButton selected={part === 'case'} onClick={() => setPart('case')}>
              <ListItemText primary="Whole case" secondary={`${settings.trayCount} trays`} />
            </ListItemButton>
            {PANEL_IDS.map(id => (
              <ListItemButton key={id} selected={part === id} onClick={() => setPart(id)}>
                <ListItemText primary={PANEL_LABELS[id]} />
              </ListItemButton>
            ))}
          </List>
          <Divider />
          <FormControlLabel
            control={
              <Checkbox
                size="small" checked={showBenchPilot}
                onChange={e => setShowBenchPilot(e.target.checked)}
              />
            }
            label="Show BenchPilot cut area"
          />
          {showBenchPilot && (
            <TextField
              select size="small" label="BenchPilot mounted" value={benchPilotMount}
              onChange={e => setBenchPilotMount(e.target.value as BenchPilotMount)}
            >
              <MenuItem value="workstation">On Workstation</MenuItem>
              <MenuItem value="bench">Directly on bench</MenuItem>
            </TextField>
          )}
          {showBenchPilot && (
            <LengthField
              label="Pass-through bit" imperial={imperial} valueMm={passThroughBitMm}
              hint="A panel longer than the cut area is exported in segments, and its outline becomes on-line cuts already offset for this bit. Cut the outline with this bit. 1/4 in = 6.35 mm."
              onChangeMm={v => set({ passThroughBitMm: Math.min(25.4, Math.max(0.5, v)) })}
            />
          )}
          {showBenchPilot && (
            <TextField
              select size="small" label="Pass-through feed" value={passThroughFeed}
              onChange={e => set({ passThroughFeed: e.target.value as BenchPilotFeed })}
              helperText="How a panel longer than the cut area slides through. The SVG is not turned: turn it in Shaper Studio to match."
            >
              <MenuItem value="sideways">Left to right</MenuItem>
              <MenuItem value="front-to-back">Front to back</MenuItem>
            </TextField>
          )}
          {showBenchPilot && (
            <FormControlLabel
              control={<Checkbox size="small" checked={showTape} onChange={e => setShowTape(e.target.checked)} />}
              label="Show ShaperTape on the part"
            />
          )}
          {showBenchPilot && part === 'case' && (
            <Typography variant="caption" color="text.secondary">
              Pick a panel to see it inside the cut area.
            </Typography>
          )}
        </Stack>
      </Paper>

      <Paper data-tour="cabinet-canvas" sx={{ ...panel }}>
        {view === '3d' && partView ? (
          <Box sx={{ position: 'relative', flex: 1, minHeight: 360 }}>
            <Suspense fallback={<LoadingState label="Loading the 3D view…" />}>
              <SolidViewer3D
                key={part} mesh={partView.mesh} up="z" outlines={partOutlines} dimensions={partDimensions ?? undefined}
                label={PANEL_LABELS[part as PanelId]}
              />
            </Suspense>
            <Typography
              variant="body2" color="text.secondary"
              sx={{ position: 'absolute', left: 12, bottom: 8, pointerEvents: 'none' }}
            >
              {PANEL_LABELS[part as PanelId]} · {formatSize(partView.size, imperial)}
              {' '}(W × H × thick)
              {reach ? (partView.turned ? ' · turned a quarter to fit the cut area' : ' · inside the cut area') : ''}
            </Typography>
          </Box>
        ) : view === '3d' && solid && extras ? (
          <Box sx={{ position: 'relative', flex: 1, minHeight: 360 }}>
            <Suspense fallback={<LoadingState label="Loading the 3D view…" />}>
              <SolidViewer3D mesh={solid.caseMesh} extras={extras} up="z" label="the tray cabinet"
                dimensions={caseDimensions ?? undefined}
              />
            </Suspense>
            <Typography
              variant="body2" color="text.secondary"
              sx={{ position: 'absolute', left: 12, bottom: 8, pointerEvents: 'none' }}
            >
              {settings.trayCount} trays seated · {formatSize([dims.overallWidthMm, dims.overallHeightMm, dims.panelDepthMm], imperial)} (W × H × D)
              {dims.cleat ? ' · wall cleat shown hung, in brown' : ''}
            </Typography>
          </Box>
        ) : part !== 'case' ? (
          <CabinetPartView
            panel={part} params={params} reach={reach} imperial={imperial} bitMm={passThroughBitMm}
            feed={passThroughFeed} showTape={showTape}
          />
        ) : (
          <CabinetElevations params={params} imperial={imperial} />
        )}
      </Paper>

      <Paper data-tour="cabinet-options" sx={{ ...panel, order: { xs: -1, md: 0 } }}>
        <Stack spacing={1.5} sx={{ p: 1.5, overflowY: 'auto', minHeight: 0 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h3" component="h2">Case</Typography>
            <ToggleButtonGroup
              exclusive size="small" value={imperial ? 'in' : 'mm'}
              aria-label="Display units"
              onChange={(_e, v) => v && set({ imperial: v === 'in' })}
            >
              <ToggleButton value="mm">mm</ToggleButton>
              <ToggleButton value="in">in</ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          {warnings.map(w => (
            <Alert key={w.code} severity="warning" sx={{ py: 0 }}>{w.message}</Alert>
          ))}

          <HoverTooltip title="How many trays the case holds. Every one rides in a dado of its own, so this is also the number of dados cut in each side.">
            <LengthField
              label="Trays" imperial={false} valueMm={settings.trayCount}
              onChangeMm={v => set({ trayCount: Math.max(1, Math.round(v)) })}
            />
          </HoverTooltip>

          <Divider textAlign="left">
            <Typography variant="caption" color="text.secondary">Tray</Typography>
          </Divider>
          <Stack direction="row" spacing={1}>
            <LengthField
              label="Width" imperial={imperial} valueMm={settings.trayWidthMm}
              hint="Tray width across the case. The S76 keycap tray is 249 mm."
              onChangeMm={v => set({ trayWidthMm: v })}
            />
            <LengthField
              label="Depth" imperial={imperial} valueMm={settings.trayDepthMm}
              hint="Tray depth into the case. This is also the interior depth in front of the back panel, so a tray slides in until it meets the back."
              onChangeMm={v => set({ trayDepthMm: v })}
            />
          </Stack>
          <LengthField
            label="Tray thickness" imperial={imperial} valueMm={settings.trayThicknessMm}
            hint="Floor plus pocket depth — 2.4 + 4 = 6.4 mm on the usual keycap tray. Only the dado height has to clear it."
            onChangeMm={v => set({ trayThicknessMm: v })}
          />

          <Divider textAlign="left">
            <Typography variant="caption" color="text.secondary">Dados</Typography>
          </Divider>
          <Stack direction="row" spacing={1}>
            <LengthField
              label="Dado height" imperial={imperial} valueMm={settings.dadoHeightMm}
              hint="A little over the tray thickness so a tray never binds — 7 mm for a 6.4 mm tray."
              onChangeMm={v => set({ dadoHeightMm: v })}
            />
            <LengthField
              label="Dado depth" imperial={imperial} valueMm={settings.dadoDepthMm}
              hint="How far each dado is let into the side. Keep it under half the stock thickness."
              onChangeMm={v => set({ dadoDepthMm: v })}
            />
          </Stack>
          <LengthField
            label="Gap between dados" imperial={imperial} valueMm={settings.gapMm}
            hint="Solid side material between one dado and the next. This is the caps' headroom: 17 mm clears KSA."
            onChangeMm={v => set({ gapMm: v })}
          />
          <LengthField
            label="Slide clearance" imperial={imperial} valueMm={settings.slideClearanceMm}
            hint="Total side-to-side slop on a tray, split between the two dados."
            onChangeMm={v => set({ slideClearanceMm: v })}
          />

          <Divider textAlign="left">
            <Typography variant="caption" color="text.secondary">Stock</Typography>
          </Divider>
          <Stack direction="row" spacing={1}>
            <LengthField
              label="Case stock" imperial={imperial} valueMm={settings.stockMm}
              hint="Sides, top and bottom. 1/2 in = 12.7 mm."
              onChangeMm={v => set({ stockMm: v })}
            />
            <LengthField
              label="Back" imperial={imperial} valueMm={settings.backMm}
              hint="Back panel, housed in a rabbet of the same size in all four pieces. 1/4 in = 6.35 mm."
              onChangeMm={v => set({ backMm: v })}
            />
          </Stack>

          <Divider textAlign="left">
            <Typography variant="caption" color="text.secondary">Mounting</Typography>
          </Divider>
          <HoverTooltip title="Hang the case on a 45° French cleat. The back moves forward by the cleat thickness and sits in a groove, leaving a hidden pocket behind it for the case cleat, a spacer, and the wall cleat.">
            <FormControlLabel
              control={
                <Switch
                  size="small" checked={settings.frenchCleat}
                  onChange={e => set({ frenchCleat: e.target.checked })}
                />
              }
              label="French cleat"
            />
          </HoverTooltip>
          {settings.frenchCleat && (
            <Stack direction="row" spacing={1}>
              <LengthField
                label="Cleat stock" imperial={imperial} valueMm={settings.cleatThicknessMm}
                hint="Cleat thickness. The back is set this far forward, so the cleats hide behind it and the case hangs flush to the wall."
                onChangeMm={v => set({ cleatThicknessMm: v })}
              />
              <LengthField
                label="Cleat height" imperial={imperial} valueMm={settings.cleatHeightMm}
                hint="Each cleat's long face after the 45° rip. At least twice the stock, so the short face is not a sliver."
                onChangeMm={v => set({ cleatHeightMm: v })}
              />
            </Stack>
          )}

          <Divider textAlign="left">
            <Typography variant="caption" color="text.secondary">Cut list</Typography>
          </Divider>
          <Table size="small" aria-label="Cut list">
            <TableHead>
              <TableRow>
                <TableCell>Part</TableCell>
                <TableCell align="right">No.</TableCell>
                <TableCell align="right">Size</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(r => (
                <TableRow key={r.part}>
                  <TableCell>
                    {r.part}
                    <Typography variant="caption" display="block" color="text.secondary">
                      {r.note}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">{r.count}</TableCell>
                  <TableCell align="right">
                    {len(r.lengthMm)} × {len(r.widthMm)}
                    <Typography variant="caption" display="block" color="text.secondary">
                      {len(r.thicknessMm)} stock
                    </Typography>
                    <Typography variant="caption" display="block" color="text.secondary">
                      {(() => {
                        const rough = roughRows.find(x => x.part.startsWith(r.part))
                        return rough && rough.machine === 'origin'
                          ? `saw blank ${len(rough.roughLengthMm)} × ${len(rough.roughWidthMm)}`
                          : 'sawn to size'
                      })()}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <LengthField
              label="Blank allowance" imperial={imperial} valueMm={roughMarginMm}
              hint="How much bigger than its panel each blank is sawn, in total, so the Origin has stock to cut the outline from and tape to scan."
              onChangeMm={v => set({ roughMarginMm: Math.max(0, v) })}
            />
            <Button variant="outlined" size="small" sx={{ whiteSpace: 'nowrap', mt: 0.5 }} onClick={() => setDialog('guide')}>
              Cut list &amp; guide
            </Button>
          </Stack>

          <Typography variant="body2" color="text.secondary">
            Slots at {len(dims.pitchMm)} pitch, {len(dims.headroomMm)} clear above each seated
            tray. Each dado holds {len(dims.engagementMm)} of the tray's edge. Screws through the
            sides at {screwPositionsMm(settings).map(v => len(v)).join(', ')} from the front edge,
            {' '}{len(settings.stockMm / 2)} in from each end.
            {dims.cleat && (
              <> Mount the wall cleat with its high edge {len(dims.cleat.wallCleatDropMm)} below
                where the top of the case should be.</>
            )}
          </Typography>
        </Stack>
      </Paper>
      {dialog === 'saveAs' && (
        <SaveCabinetDialog initial={label} onSave={saveNamed} onClose={() => setDialog(null)} />
      )}
      {dialog === 'open' && (
        <OpenCabinetDialog
          onClose={() => setDialog(null)}
          onOpen={opened => {
            setSettings({ ...opened, imperial: settings.imperial, view: settings.view })
            setDialog(null)
          }}
        />
      )}
      {dialog === 'guide' && (
        <BuildGuideDialog
          params={params} imperial={imperial} marginMm={roughMarginMm} reach={reach} bitMm={passThroughBitMm}
          feed={passThroughFeed} title={label.trim() || `Tray cabinet — ${settings.trayCount} trays`}
          onClose={() => setDialog(null)}
        />
      )}
      <Snackbar open={saved !== null} autoHideDuration={3000} onClose={() => setSaved(null)} message={saved} />
    </Box>
  )
}
