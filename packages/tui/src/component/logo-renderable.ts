import { inflateSync } from "node:zlib"
import { Renderable, RGBA, type OptimizedBuffer, type RenderableOptions, type RenderContext } from "@opentui/core"
import { extend } from "@opentui/solid"
import { count, fps, sizes } from "../logo-frames"

export type LogoSize = keyof typeof sizes

// The block that fills each set of a cell's four pixels: 1 top left, 2 top right, 4 bottom left, 8 bottom right.
const blocks = [" ", "▘", "▝", "▀", "▖", "▌", "▞", "▛", "▗", "▚", "▐", "▜", "▄", "▙", "▟", "█"]
/** Light this faint is left out, so the terminal's background stays clean around the logo. */
const faint = 7

const decoded = new Map<LogoSize, { palette: Uint8Array; pixels: Uint8Array }>()

function load(size: LogoSize) {
  const known = decoded.get(size)
  if (known) return known
  const value = {
    palette: new Uint8Array(Buffer.from(sizes[size].palette, "base64")),
    pixels: new Uint8Array(inflateSync(Buffer.from(sizes[size].pixels, "base64"))),
  }
  decoded.set(size, value)
  return value
}

/** Every palette color as it looks on `background`: light added to a dark one, ink on a light one. */
export function logoColors(palette: Uint8Array, background: RGBA) {
  const [r, g, b] = background.toInts()
  const dark = r * 0.3 + g * 0.6 + b * 0.1 < 128
  return Array.from({ length: palette.length / 3 }, (_, index) => {
    const light = [palette[index * 3]!, palette[index * 3 + 1]!, palette[index * 3 + 2]!] as const
    const strength = Math.max(...light)
    if (strength < faint) return undefined
    if (dark) return [Math.min(255, r + light[0]), Math.min(255, g + light[1]), Math.min(255, b + light[2])] as const
    const alpha = Math.min(1, strength / 170)
    const ink = (value: number, from: number) => from + ((value / strength) * 130 - from) * alpha
    return [ink(light[0], r), ink(light[1], g), ink(light[2], b)] as const
  })
}

type Color = readonly [number, number, number]

/** The two colors and the block that come closest to four pixels. */
export function closestBlock(pixels: readonly [Color, Color, Color, Color]) {
  const order = [0, 1, 2, 3].toSorted((a, b) => sum(pixels[a]!) - sum(pixels[b]!))
  const splits = [1, 2, 3].map((at) => {
    const back = mean(order.slice(0, at).map((index) => pixels[index]!))
    const front = mean(order.slice(at).map((index) => pixels[index]!))
    const error = order.reduce((total, index, place) => total + distance(pixels[index]!, place < at ? back : front), 0)
    return { back, front, error, mask: order.slice(at).reduce((mask, index) => mask | (1 << index), 0) }
  })
  const best = splits.reduce((a, b) => (b.error < a.error ? b : a))
  return { char: blocks[best.mask]!, front: best.front, back: best.back }
}

const sum = (color: Color) => color[0] + color[1] + color[2]
const distance = (a: Color, b: Color) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
const mean = (colors: readonly Color[]): Color => [
  colors.reduce((total, color) => total + color[0], 0) / colors.length,
  colors.reduce((total, color) => total + color[1], 0) / colors.length,
  colors.reduce((total, color) => total + color[2], 0) / colors.length,
]

type Cell = { x: number; y: number; char: string; fg: RGBA; bg: RGBA }

/** One frame of the logo as terminal cells; cells without light are left out. */
export function logoCells(size: LogoSize, frame: number, background: RGBA): Cell[] {
  const { palette, pixels } = load(size)
  const { columns, rows } = sizes[size]
  const [r, g, b] = background.toInts()
  const base: Color = [r, g, b]
  const colors = logoColors(palette, background)
  const start = frame * columns * rows * 4
  const at = (x: number, y: number) => colors[pixels[start + y * columns * 2 + x]!]
  return Array.from({ length: rows }, (_, y) => y).flatMap((y) =>
    Array.from({ length: columns }, (_, x) => x).flatMap((x) => {
      const found = [at(x * 2, y * 2), at(x * 2 + 1, y * 2), at(x * 2, y * 2 + 1), at(x * 2 + 1, y * 2 + 1)] as const
      if (!found.some(Boolean)) return []
      const block = closestBlock([found[0] ?? base, found[1] ?? base, found[2] ?? base, found[3] ?? base])
      return [{ x, y, char: block.char, fg: rgba(block.front), bg: rgba(block.back) }]
    }),
  )
}

const rgba = (color: Color) => RGBA.fromInts(Math.round(color[0]), Math.round(color[1]), Math.round(color[2]))

export interface LogoPictureOptions extends RenderableOptions<LogoPictureRenderable> {
  size?: LogoSize
  background?: RGBA
  animated?: boolean
}

/** The site's moving logo. Frames are worked out once and kept; it moves only while it is drawn. */
export class LogoPictureRenderable extends Renderable {
  private frame = 0
  private frames = new Map<number, Cell[]>()
  private _size: LogoSize = "small"
  private _background = RGBA.fromInts(0, 0, 0)

  constructor(ctx: RenderContext, options: LogoPictureOptions = {}) {
    super(ctx, { ...options, flexShrink: 0 })
    this.size = options.size ?? "small"
    if (options.background) this.background = options.background
    this.animated = options.animated ?? false
  }

  set size(value: LogoSize) {
    this._size = value
    this.width = sizes[value].columns
    this.height = sizes[value].rows
    this.frames.clear()
    this.requestRender()
  }

  set animated(value: boolean) {
    this.animationFps = value ? fps : undefined
    this.requestRender()
  }

  set background(value: RGBA) {
    if (value.equals(this._background)) return
    this._background = value
    this.frames.clear()
    this.requestRender()
  }

  protected override onAnimationTick(_deltaTime: number, ticks: number) {
    this.frame = (this.frame + ticks) % count
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer) {
    const cells = this.frames.get(this.frame) ?? logoCells(this._size, this.frame, this._background)
    this.frames.set(this.frame, cells)
    cells.forEach((cell) => buffer.setCell(this.screenX + cell.x, this.screenY + cell.y, cell.char, cell.fg, cell.bg))
  }
}

declare module "@opentui/solid" {
  interface OpenTUIComponents {
    logo_picture: typeof LogoPictureRenderable
  }
}

extend({ logo_picture: LogoPictureRenderable })
