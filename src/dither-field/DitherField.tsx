import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { DitherFieldEngine } from './engine'
import type { FieldGeometry, FieldPicture, Reveal } from './renderer'
import type { FieldSettings } from './settings'

export interface DitherFieldHandle {
  /** Clear the wake and still the wind. */
  settle(): void
  /** Re-measure the elements marked `data-fog-clear` (call after showing or hiding them). */
  refreshClearMask(): void
  /** Draw only part of the field, out from a point (see Reveal); null draws all of it. */
  setReveal(reveal: Reveal | null): void
  /**
   * Hand the field's cells over to a page's picture of light (see FieldPicture), or null for none.
   * Whether the field can: false before it is up and where it draws without WebGL2, and then the
   * page prints the picture itself.
   */
  setPicture(picture: FieldPicture | null): boolean
  /**
   * The field's size and density as it draws now (its dpr, at most 2, and its cells' side in device
   * px, grainPx), or null before it has drawn. Hand it to what prints on the field
   * (PrintLayer.setField), so both are one lattice on any screen.
   */
  geometry(): FieldGeometry | null
  /**
   * Call `listener` with the field's geometry now, if it has one, and each time it changes (a
   * resize, another screen, a zoom); returns a function to stop.
   */
  watchGeometry(listener: (geometry: FieldGeometry) => void): () => void
  /**
   * Where the field draws on the CPU, hand `done` its pixels as last drawn (rows bottom up) and its
   * geometry; whether it can. Where it draws on the GPU, a page reads them through its picture
   * (FieldPicture's read) instead.
   */
  readPixels(done: (pixels: Uint8Array, geometry: FieldGeometry) => void): boolean
}

interface DitherFieldProps {
  settings: FieldSettings
  className?: string
  /**
   * How far the page is scrolled, CSS px, where the page drives its own scroll (smooth scrolling)
   * and knows it without asking the browser; else the window's scrollY is read.
   */
  scrollTop?: () => number
  ref?: Ref<DitherFieldHandle>
}

/**
 * Full-viewport canvas running the dithered field, which the cursor's wind pushes along.
 * Mark text the field should step back from with `data-fog-clear` (or `data-fog-clear="box"`),
 * and controls whose clicks shouldn't trigger the shockwave with `data-fog-ignore`.
 */
export function DitherField({ settings, className, scrollTop, ref }: DitherFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<DitherFieldEngine | null>(null)
  const initialSettings = useRef(settings)
  // Kept here too, so a reveal asked for before the engine is up still lands.
  const reveal = useRef<Reveal | null>(null)
  // Who watches the field's geometry: kept here, so they carry over to an engine made later.
  const watchers = useRef(new Set<(geometry: FieldGeometry) => void>())

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new DitherFieldEngine(canvas, initialSettings.current)
    engineRef.current = engine
    engine.setReveal(reveal.current)
    const stop = engine.watchGeometry((geometry) => {
      for (const watcher of watchers.current) watcher(geometry)
    })
    const now = engine.fieldGeometry
    if (now) for (const watcher of watchers.current) watcher(now)
    return () => {
      stop()
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    engineRef.current?.setSettings(settings)
  }, [settings])

  useEffect(() => {
    engineRef.current?.setScrollSource(scrollTop ?? null)
  }, [scrollTop])

  useImperativeHandle(
    ref,
    () => ({
      settle: () => engineRef.current?.settle(),
      refreshClearMask: () => engineRef.current?.refreshClearMask(),
      setReveal: (next) => {
        reveal.current = next
        engineRef.current?.setReveal(next)
      },
      setPicture: (next) => engineRef.current?.setPicture(next) ?? false,
      geometry: () => engineRef.current?.fieldGeometry ?? null,
      readPixels: (done) => engineRef.current?.readPixels(done) ?? false,
      watchGeometry: (listener) => {
        const set = watchers.current
        // Each its own entry, so the same function watching twice stops once at a time.
        const watcher = (geometry: FieldGeometry) => listener(geometry)
        set.add(watcher)
        const now = engineRef.current?.fieldGeometry
        if (now) listener(now)
        return () => set.delete(watcher)
      },
    }),
    [],
  )

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
