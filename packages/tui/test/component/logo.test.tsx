import { expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { closestBlock, logoCells, logoColors } from "../../src/component/logo-renderable"
import { count } from "../../src/logo-frames"

const night = RGBA.fromHex("#070b12")
const paper = RGBA.fromHex("#f5f7f6")
const brightness = (color: RGBA) => color.r + color.g + color.b

test("a cell takes the block and the two colors closest to its four pixels", () => {
  const dark = [0, 0, 0] as const
  const light = [0, 200, 100] as const
  expect(closestBlock([light, light, dark, dark])).toEqual({ char: "▀", front: [0, 200, 100], back: [0, 0, 0] })
  expect(closestBlock([dark, light, dark, light])).toEqual({ char: "▐", front: [0, 200, 100], back: [0, 0, 0] })
  expect(closestBlock([dark, dark, dark, light]).char).toBe("▗")
})

test("the logo is light on a dark background and ink on a light one", () => {
  const palette = new Uint8Array([0, 200, 100, 3, 3, 3])
  expect(logoColors(palette, night)).toEqual([[7, 211, 118], undefined])
  const ink = logoColors(palette, paper)[0]!
  expect(ink[1]).toBeLessThan(140)
  for (const cell of logoCells("large", 0, paper)) expect(brightness(cell.fg)).toBeLessThanOrEqual(brightness(paper))
})

test("every frame has the ring in the middle and leaves the edges to the background", () => {
  for (const size of ["large", "small"] as const)
    for (const frame of [0, Math.floor(count / 2), count - 1]) {
      const cells = logoCells(size, frame, night)
      const columns = size === "large" ? 90 : 56
      expect(cells.length).toBeGreaterThan(columns)
      expect(cells.filter((cell) => cell.x < 3 || cell.x > columns - 4)).toEqual([])
    }
})
