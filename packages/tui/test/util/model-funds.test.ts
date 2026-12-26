import { expect, test } from "bun:test"
import type { UsageLimitsAccount } from "@shannon/client"
import { typicalPace, type Pace } from "../../src/util/pace"
import {
  formatPrice,
  formatSpend,
  formatTasksLeft,
  formatTimeLeft,
  fundsSummary,
  modelFunds,
  outOfFunds,
  type FundedModel,
} from "../../src/util/model-funds"

const model = (id: string, input: number, output: number, cached = input) =>
  ({
    id,
    providerID: "shannon",
    cost: [{ input, output, cache: { read: cached, write: input } }],
  }) as unknown as FundedModel
const coder = model("shannon-coder-1", 6, 6, 1.5)
const heavy = model("Kimi-K3-uncensored-NVFP4", 5.15, 20.89, 0.515)

const account = (value: Partial<UsageLimitsAccount> = {}): UsageLimitsAccount => ({
  plan: "Free",
  credit: 12.5,
  usedToday: 0,
  heavyModels: [heavy.id],
  topUpURL: "https://shannon-ai.com/tokens",
  ...value,
})
const plan = (name: string, dailyCredit: number, left: number, heavyDiscount: number, trial = false) => ({
  name,
  trial,
  dailyCredit,
  left,
  resetsAt: Date.UTC(2026, 11, 27),
  endsAt: Date.UTC(2027, 0, 20),
  heavyDiscount,
})

test("without a plan the balance pays", () => {
  const funds = modelFunds(coder, account())!
  // A task: 70K new input and 6.5K output at $6, 1.27M cached input at $1.50.
  expect(funds.spend!.task).toBeCloseTo(2.364)
  expect(funds.left).toMatchObject({ dollars: 12.5, sources: ["balance"] })
  expect(formatTasksLeft(funds)).toBe("~5 tasks")
  expect(formatTimeLeft(funds)).toBe("~25 min")
  expect(fundsSummary(account())).toBe("Balance $12.50")
})

test("the plan's credit of the day comes first, then the balance", () => {
  const value = account({ gpuPlan: plan("GPU Sponsor", 30, 21.4, 10) })
  const funds = modelFunds(coder, value)!
  expect(funds.left?.sources).toEqual(["GPU Sponsor", "balance"])
  expect(funds.left?.dollars).toBeCloseTo(33.9)
  expect(formatTasksLeft(funds)).toBe("~14 tasks")
  expect(formatTimeLeft(funds)).toBe("~1.3 h")
  expect(fundsSummary(value)).toBe("GPU Sponsor · $21.40 of $30 left today, resets 00:00 UTC · Balance $12.50")
})

test.each([
  ["GPU Sponsor", 30, 10],
  ["GPU Backer", 65, 20],
  ["GPU Partner", 115, 50],
])("%s: Heavy Duty takes the member price and only the balance", (name, credit, discount) => {
  const funds = modelFunds(heavy, account({ gpuPlan: plan(name, credit, credit, discount), starter: 1 }))!
  expect(funds).toMatchObject({ heavy: true, discount })
  expect(funds.price!.input).toBeCloseTo(5.15 * (1 - discount / 100))
  expect(funds.left).toMatchObject({ dollars: 12.5, sources: ["balance"] })
  const list = (0.07 * 5.15 + 1.27 * 0.515 + 0.0065 * 20.89) * (1 - discount / 100)
  expect(funds.left!.tasks).toBeCloseTo(12.5 / list)
})

test("without a plan Heavy Duty costs the list price", () => {
  expect(formatPrice(modelFunds(heavy, account())!.price!)).toBe("$5.15 / $20.89")
})

test("a trial counts like the plan and says so", () => {
  const value = account({ credit: 0, gpuPlan: plan("GPU Sponsor", 30, 30, 10, true) })
  expect(modelFunds(coder, value)!.left).toMatchObject({ dollars: 30 })
  expect(fundsSummary(value)).toStartWith("GPU Sponsor trial · $30 of $30")
})

test("used-up credit leaves the balance, and an empty account nothing", () => {
  const spent = account({ gpuPlan: plan("GPU Sponsor", 30, 0, 10) })
  expect(modelFunds(coder, spent)!.left).toMatchObject({ dollars: 12.5, sources: ["balance"] })
  const empty = modelFunds(coder, account({ credit: 0 }))!
  expect(outOfFunds(empty)).toBe(true)
  expect(formatTasksLeft(empty)).toBe("nothing left")
  expect(formatTimeLeft(empty)).toBe("")
  // The day's credit is no help for a Heavy Duty model.
  expect(outOfFunds(modelFunds(heavy, account({ credit: 0, gpuPlan: plan("GPU Sponsor", 30, 30, 10) })))).toBe(true)
})

test("starter credit pays last, never for Heavy Duty", () => {
  expect(modelFunds(coder, account({ credit: 0, starter: 1 }))!.left).toMatchObject({
    dollars: 1,
    sources: ["starter credit"],
  })
  expect(modelFunds(heavy, account({ credit: 0, starter: 1 }))!.left!.dollars).toBe(0)
})

test("signed out there are prices but no guessed amounts", () => {
  const funds = modelFunds(coder, undefined)!
  expect(formatPrice(funds.price!)).toBe("$6 / $6")
  expect(funds.left).toBeUndefined()
  expect(formatTasksLeft(funds)).toBe("")
  expect(outOfFunds(funds)).toBe(false)
  expect(modelFunds({ ...coder, providerID: "other" } as FundedModel, account())).toBeUndefined()
})

test("the user's own pace decides how far the money goes", () => {
  const pace: Pace = {
    task: { fresh: 10_000, cached: 0, output: 0 },
    hour: { fresh: 100_000, cached: 0, output: 0 },
    from: "day",
  }
  const funds = modelFunds(coder, account({ credit: 12 }), pace)!
  expect(formatTasksLeft(funds)).toBe("~200 tasks")
  expect(formatTimeLeft(funds)).toBe("~20 h")
  expect(formatSpend(funds, pace)).toBe("Your pace today: about $0.06 a task, $0.60 an hour")
  expect(formatSpend(funds, { ...pace, from: "week" })).toStartWith("Your pace this week:")
  expect(formatSpend(modelFunds(coder, account())!, typicalPace)).toBe(
    "Typical coding: about $2.36 a task, $26.03 an hour",
  )
})

test.each([
  [0.5, "<1 task", "<5 min"],
  [3, "~1 task", "~5 min"],
  [30, "~12 tasks", "~1.1 h"],
  [5_000, "999+ tasks", "99+ h"],
])("$%p reads as %s, %s", (credit, tasks, time) => {
  const funds = modelFunds(coder, account({ credit }))!
  expect([formatTasksLeft(funds), formatTimeLeft(funds)]).toEqual([tasks, time])
})
