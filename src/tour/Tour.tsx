// Guided tours: a spotlight on one part of a page at a time, with a card that
// explains it. Tours move between pages, and some steps are hands-on: those
// move on when the highlighted control is pressed.
//
// The page stays usable underneath. Nothing is blocked, so a tour never traps
// anybody: Esc or the close button ends it, and so does walking off to another
// page.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Box, Button, IconButton, LinearProgress, Paper, Stack, Typography, useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import { isDemoMode } from '../demo/demoMode.ts'
import { TOURS, stepsFor } from './tours.ts'
import type { TourId, TourStep } from './tours.ts'
import { TourContext, markTourOffered } from './tourContext.ts'
import { PAD, placeCard } from './placeCard.ts'
import type { Box4 } from './placeCard.ts'

/** How long a page gets to load before a step says its part is not there. */
const LOOK_EVERY_MS = 100
const LOOK_TRIES = 80
/** Long enough to see what pressing the control did before the card moves on. */
const ADVANCE_MS = 600

const visible = (el: Element): boolean => {
  const box = el.getBoundingClientRect()
  return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}

const findTargets = (selector: string): Element[] =>
  [...document.querySelectorAll(selector)].filter(visible)

/** The smallest rectangle around every target that is still on the page. */
function around(targets: readonly Element[]): Box4 | null {
  const boxes = targets.filter(el => el.isConnected).map(el => el.getBoundingClientRect())
  if (!boxes.length) return null
  return {
    left: Math.min(...boxes.map(b => b.left)),
    top: Math.min(...boxes.map(b => b.top)),
    right: Math.max(...boxes.map(b => b.right)),
    bottom: Math.max(...boxes.map(b => b.bottom)),
  }
}

const sameBox = (a: Box4 | null, b: Box4 | null): boolean =>
  a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom)

export function TourProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<TourId | null>(null)
  const [index, setIndex] = useState(0)
  const returnFocus = useRef<Element | null>(null)

  const start = useCallback((id: TourId) => {
    returnFocus.current = document.activeElement
    setIndex(0)
    setActive(id)
    markTourOffered()
  }, [])
  const close = useCallback(() => {
    setActive(null)
    const el = returnFocus.current
    if (el instanceof HTMLElement && el.isConnected) el.focus({ preventScroll: true })
  }, [])

  const steps = useMemo(() => (active ? stepsFor(active, isDemoMode()) : []), [active])
  const step = steps[index]
  const next = useCallback(() => {
    if (index + 1 < steps.length) setIndex(index + 1)
    else close()
  }, [index, steps.length, close])
  const back = useCallback(() => setIndex(i => Math.max(0, i - 1)), [])

  const api = useMemo(() => ({ start, active }), [start, active])
  return (
    <TourContext.Provider value={api}>
      {children}
      {active && step && (
        <TourStepView
          key={`${active}-${index}`}
          tour={active}
          step={step}
          // A step without a page of its own is on the last one named before it.
          route={steps.slice(0, index + 1).findLast(s => s.route)?.route}
          index={index}
          count={steps.length}
          onBack={back}
          onNext={next}
          onClose={close}
        />
      )}
    </TourContext.Provider>
  )
}

interface StepProps {
  tour: TourId
  step: TourStep
  route: string | undefined
  index: number
  count: number
  onBack: () => void
  onNext: () => void
  onClose: () => void
}

function TourStepView({ tour, step, route, index, count, onBack, onNext, onClose }: StepProps) {
  const theme = useTheme()
  const narrow = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true })
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [targets, setTargets] = useState<readonly Element[]>([])
  const [missing, setMissing] = useState(false)
  const [rect, setRect] = useState<Box4 | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const arrived = useRef(false)
  const [cardSize, setCardSize] = useState({ w: 380, h: 220 })

  // Go to the step's page once. Leaving it afterwards is the reader's choice, so
  // that ends the tour rather than dragging them back.
  const here = route === undefined || pathname === route
  useEffect(() => {
    if (here) arrived.current = true
    else if (arrived.current) onClose()
    else navigate(route)
  }, [here, route, navigate, onClose])

  // Wait for the target: the page may still be loading its code or its data.
  useEffect(() => {
    const { target } = step
    if (!here || !target) return
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    const look = () => {
      const found = findTargets(target)
      if (found.length) {
        setTargets(found)
        setMissing(false)
        const tall = found[0].getBoundingClientRect().height > window.innerHeight * 0.6
        found[0].scrollIntoView?.({ block: tall ? 'start' : 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
        return
      }
      tries += 1
      if (tries === LOOK_TRIES) setMissing(true)
      // Slower after that, in case it does turn up.
      timer = setTimeout(look, tries < LOOK_TRIES ? LOOK_EVERY_MS : 1000)
    }
    look()
    return () => clearTimeout(timer)
  }, [step, here, reducedMotion])

  // Follow the target as the page scrolls, resizes or redraws.
  useEffect(() => {
    if (!targets.length) return
    let frame = 0
    const update = () => {
      frame = 0
      const box = around(targets)
      // A page that redraws can replace the element; look for its successor.
      if (!box && step.target) {
        const found = findTargets(step.target)
        if (found.length) { setTargets(found); return }
      }
      setRect(previous => (sameBox(previous, box) ? previous : box))
    }
    const schedule = () => { frame ||= requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    const observer = new ResizeObserver(schedule)
    targets.forEach(el => observer.observe(el))
    const interval = setInterval(schedule, 400)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
      clearInterval(interval)
    }
  }, [targets, step])

  // Hands-on steps move on when the control is pressed.
  useEffect(() => {
    if (step.action !== 'click' || !targets.length) return
    let timer: ReturnType<typeof setTimeout>
    const go = () => { timer = setTimeout(onNext, ADVANCE_MS) }
    targets[0].addEventListener('click', go, { once: true })
    return () => {
      clearTimeout(timer)
      targets[0].removeEventListener('click', go)
    }
  }, [targets, step, onNext])

  // Esc ends and the arrows step -- but only from the card or from nowhere in
  // particular. A slider, a menu or a dialog keeps its own keys. Captured, so
  // a page with arrow keys of its own (a Library model) does not also move.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const from = event.target
      const ours = from === document.body || (from instanceof Node && card.current?.contains(from))
      if (!ours || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowRight') onNext()
      else if (event.key === 'ArrowLeft') onBack()
      else return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, onNext, onBack])

  useEffect(() => { card.current?.focus({ preventScroll: true }) }, [])
  const placed = rect !== null
  useLayoutEffect(() => {
    const el = card.current
    if (el) setCardSize({ w: el.offsetWidth, h: el.offsetHeight })
  }, [missing, placed])

  const [vw, vh] = [window.innerWidth, window.innerHeight]
  const last = index + 1 === count
  const handsOn = step.action === 'click' && rect !== null

  return createPortal(
    <Box sx={{ position: 'fixed', inset: 0, zIndex: theme.zIndex.modal + 100, pointerEvents: 'none' }}>
      {rect ? (
        <Box
          key="spotlight"
          aria-hidden
          sx={{
            position: 'fixed',
            borderRadius: '14px',
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: handsOn ? '3px' : 0,
            boxShadow: `0 0 0 200vmax rgba(10, 12, 20, ${theme.palette.mode === 'dark' ? 0.6 : 0.42})`,
          }}
          style={{
            left: rect.left - PAD,
            top: rect.top - PAD,
            width: rect.right - rect.left + PAD * 2,
            height: rect.bottom - rect.top + PAD * 2,
          }}
        />
      ) : (
        <Box key="scrim" aria-hidden sx={{ position: 'fixed', inset: 0, bgcolor: 'rgba(10, 12, 20, 0.42)' }} />
      )}
      <Paper
        ref={card}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        sx={{
          position: 'fixed', width: { xs: 'auto', sm: 380 }, p: 2, pointerEvents: 'auto',
          maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto',
          '&:focus-visible': { outline: 'none' },
        }}
        style={placeCard(rect, cardSize, { vw, vh }, narrow)}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: -0.75, mr: -0.75 }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {TOURS[tour].title} · {index + 1} of {count}
          </Typography>
          <IconButton size="small" aria-label="End tour" onClick={onClose}><CloseRoundedIcon fontSize="small" /></IconButton>
        </Stack>
        <Typography id="tour-title" variant="h2" component="h2" sx={{ mt: 0.25, mb: 0.75 }}>{step.title}</Typography>
        <Stack id="tour-body" spacing={1}>
          {step.body.map(paragraph => <Typography key={paragraph}>{paragraph}</Typography>)}
          {handsOn && <Typography sx={{ fontWeight: 650 }}>Try it: {step.hint ?? 'press the highlighted control'}.</Typography>}
          {missing && !rect && (
            <Typography color="text.secondary">
              This part is not on the page right now. Go on to the next step, or come back to it later.
            </Typography>
          )}
        </Stack>
        <LinearProgress
          aria-hidden variant="determinate" value={((index + 1) / count) * 100}
          sx={{ mt: 1.75, mb: 1.25, height: 3, borderRadius: 2 }}
        />
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Button size="small" onClick={onBack} disabled={index === 0}>Back</Button>
          <Button size="small" variant="contained" onClick={onNext}>
            {last ? 'Finish' : handsOn ? 'Skip' : 'Next'}
          </Button>
        </Stack>
      </Paper>
    </Box>,
    document.body,
  )
}
