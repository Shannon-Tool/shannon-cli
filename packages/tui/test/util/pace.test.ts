import { expect, test } from "bun:test"
import type { SessionStatsInfo } from "@shannon/client"
import { choosePace, typicalPace } from "../../src/util/pace"

const stats = (prompts: number, activeSeconds: number | undefined, input = 1_000_000) =>
  ({
    prompts,
    activeSeconds,
    tokens: { input, output: 50_000, reasoning: 50_000, cache: { read: 4_000_000, write: 0 } },
  }) as unknown as SessionStatsInfo

test("a task is one prompt's share, an hour the share of the time worked", () => {
  const pace = choosePace(stats(10, 1800), undefined)
  expect(pace.from).toBe("day")
  expect(pace.task).toEqual({ fresh: 100_000, cached: 400_000, output: 10_000 })
  expect(pace.hour).toEqual({ fresh: 2_000_000, cached: 8_000_000, output: 200_000 })
})

test("too little work today falls back to the week, then to the typical pace", () => {
  expect(choosePace(stats(2, 3600), stats(40, 7200)).from).toBe("week")
  expect(choosePace(stats(20, 60), stats(20, 60))).toBe(typicalPace)
  expect(choosePace(undefined, undefined)).toBe(typicalPace)
  // A server that doesn't measure the time.
  expect(choosePace(stats(20, undefined), undefined)).toBe(typicalPace)
})
