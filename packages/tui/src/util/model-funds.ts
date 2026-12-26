import type { ModelInfo, UsageLimitsAccount } from "@shannon/client"
import { ShannonApi } from "@shannon/util/shannon-api"
import { typicalPace, type Pace, type Work } from "./pace"
import { formatDollars } from "./usage-limits"

export type ModelFunds = {
  /** Heavy Duty: neither a GPU plan's daily credit nor the starter credit pays for it. */
  readonly heavy: boolean
  /** Percent off for GPU plan members. */
  readonly discount: number
  /** USD per 1M tokens, after the discount. */
  readonly price?: { readonly input: number; readonly output: number; readonly cached: number }
  /** What a task and an hour of work cost at the pace. */
  readonly spend?: { readonly task: number; readonly hour: number }
  /** What can pay for the model, and how many tasks and hours that is; absent when the account isn't known. */
  readonly left?: {
    readonly dollars: number
    readonly tasks: number
    readonly hours: number
    readonly sources: readonly string[]
  }
}

export type FundedModel = Pick<ModelInfo, "id" | "providerID" | "cost">

/** The price of one of our models for this account, and how far the account's money goes on it. */
export function modelFunds(
  model: FundedModel,
  account: UsageLimitsAccount | undefined,
  pace: Pace = typicalPace,
): ModelFunds | undefined {
  if (model.providerID !== ShannonApi.id) return undefined
  const heavy = account?.heavyModels?.includes(model.id) === true
  const discount = heavy ? (account?.gpuPlan?.heavyDiscount ?? 0) : 0
  const listed = model.cost[0]
  if (!listed) return { heavy, discount }
  const rate = 1 - discount / 100
  const price = { input: listed.input * rate, output: listed.output * rate, cached: listed.cache.read * rate }
  const cost = (work: Work) =>
    (work.fresh * price.input + work.cached * price.cached + work.output * price.output) / 1_000_000
  const spend = { task: cost(pace.task), hour: cost(pace.hour) }
  if (!account || spend.task <= 0 || spend.hour <= 0) return { heavy, discount, price }
  // In the order the server spends them.
  const sources = [
    { name: account.gpuPlan?.name, dollars: heavy ? 0 : (account.gpuPlan?.left ?? 0) },
    { name: "balance", dollars: Math.max(0, account.credit) },
    { name: "starter credit", dollars: heavy ? 0 : (account.starter ?? 0) },
  ].filter((source) => source.dollars > 0)
  const dollars = sources.reduce((sum, source) => sum + source.dollars, 0)
  return {
    heavy,
    discount,
    price,
    spend,
    left: {
      dollars,
      tasks: dollars / spend.task,
      hours: dollars / spend.hour,
      sources: sources.map((source) => source.name ?? "GPU plan"),
    },
  }
}

/** Less than a cent: too little for even a short request. */
export function outOfFunds(funds: ModelFunds | undefined) {
  return funds?.left !== undefined && funds.left.dollars < 0.01
}

export function formatPrice(price: { readonly input: number; readonly output: number }) {
  return `${rate(price.input)} / ${rate(price.output)}`
}

export function rate(value: number) {
  if (Number.isInteger(value)) return `$${value}`
  return `$${value.toFixed(value < 0.1 ? 3 : 2)}`
}

/** `~14 tasks`, rounded down so it never promises more than there is. */
export function formatTasksLeft(funds: ModelFunds) {
  if (!funds.left) return ""
  if (outOfFunds(funds)) return "nothing left"
  const tasks = Math.floor(funds.left.tasks)
  if (tasks < 1) return "<1 task"
  if (tasks >= 1_000) return "999+ tasks"
  return `~${tasks} ${tasks === 1 ? "task" : "tasks"}`
}

/** `~2.5 h` or `~40 min` of work, rounded down. */
export function formatTimeLeft(funds: ModelFunds) {
  if (!funds.left || outOfFunds(funds)) return ""
  const { hours } = funds.left
  if (hours >= 100) return "99+ h"
  if (hours >= 10) return `~${Math.floor(hours)} h`
  if (hours >= 1) return `~${Math.floor(hours * 10) / 10} h`
  const minutes = Math.floor((hours * 60) / 5) * 5
  return minutes < 5 ? "<5 min" : `~${minutes} min`
}

/** What a task and an hour cost, and whose pace says so. */
export function formatSpend(funds: ModelFunds, pace: Pace) {
  if (!funds.spend) return undefined
  const cost = `${formatDollars(funds.spend.task)} a task, ${formatDollars(funds.spend.hour)} an hour`
  if (pace.from === "typical") return `Typical coding: about ${cost}`
  return `Your pace ${pace.from === "day" ? "today" : "this week"}: about ${cost}`
}

/** `00:00 UTC`, the clock the daily credit runs on. */
export function formatUtcTime(at: number) {
  return `${new Date(at).toISOString().slice(11, 16)} UTC`
}

/** The account's money in one line: the GPU plan's credit of the day, the balance, and any starter credit. */
export function fundsSummary(account: UsageLimitsAccount) {
  const plan = account.gpuPlan
  return [
    plan &&
      `${plan.name}${plan.trial ? " trial" : ""} · ${formatDollars(plan.left)} of ${formatDollars(plan.dailyCredit)} left today, resets ${formatUtcTime(plan.resetsAt)}`,
    `Balance ${formatDollars(account.credit)}`,
    account.starter !== undefined && account.starter > 0 && `Starter credit ${formatDollars(account.starter)}`,
  ]
    .filter(Boolean)
    .join(" · ")
}
