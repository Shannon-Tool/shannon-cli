import type { SessionStatsInfo } from "@shannon/client"

/** Tokens a piece of work takes: input read for the first time, input the server had cached, and output. */
export type Work = { readonly fresh: number; readonly cached: number; readonly output: number }

export type Pace = {
  /** One prompt and everything done to answer it. */
  readonly task: Work
  /** An hour of working, without the pauses. */
  readonly hour: Work
  /** Whose pace it is: this user's, over some time, or the usual one until there is enough to go by. */
  readonly from: "day" | "week" | "typical"
}

/**
 * The median over people coding on the platform with an agent, December 2026: a task is about 15 requests that
 * send the same growing conversation again, so nearly all input is cached.
 */
export const typicalPace: Pace = {
  task: { fresh: 70_000, cached: 1_270_000, output: 6_500 },
  hour: { fresh: 780_000, cached: 13_900_000, output: 84_000 },
  from: "typical",
}

/** Fewer tasks or less time than this says little about the next ones. */
const enoughTasks = 5
const enoughSeconds = 15 * 60

function measured(stats: SessionStatsInfo | undefined, from: Pace["from"]): Pace | undefined {
  if (!stats || stats.prompts < enoughTasks || (stats.activeSeconds ?? 0) < enoughSeconds) return undefined
  const { tokens } = stats
  const total = {
    fresh: tokens.input + tokens.cache.write,
    cached: tokens.cache.read,
    output: tokens.output + tokens.reasoning,
  }
  if (total.fresh + total.cached + total.output <= 0) return undefined
  const share = (part: number): Work => ({
    fresh: total.fresh * part,
    cached: total.cached * part,
    output: total.output * part,
  })
  return { task: share(1 / stats.prompts), hour: share(3600 / stats.activeSeconds!), from }
}

/** The pace of the last day where there is enough of it, then of the week, then the typical one. */
export function choosePace(day: SessionStatsInfo | undefined, week: SessionStatsInfo | undefined): Pace {
  return measured(day, "day") ?? measured(week, "week") ?? typicalPace
}
