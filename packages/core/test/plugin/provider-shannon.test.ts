import { expect, test } from "bun:test"
import { applyModel, decodeModels } from "@shannon/core/plugin/provider/shannon"
import { Model } from "@shannon/core/model"
import { Provider } from "@shannon/schema/provider"

const listed = (item: Record<string, unknown>) => {
  const [entry] = decodeModels([{ id: "some-model", ...item }])
  const model = Model.Info.default(Provider.ID.make("shannon"), Model.ID.make("some-model")) as Model.MutableInfo
  applyModel(model, entry!)
  return model
}

test("a model with an effort choice starts at low, and each choice replaces it", () => {
  const model = listed({ capabilities: { tools: true, reasoning_effort: true } })
  expect(model.settings?.reasoningEffort).toBe("low")
  expect(model.variants.map((variant) => [String(variant.id), variant.settings?.reasoningEffort])).toEqual([
    ["low", "low"],
    ["medium", "medium"],
    ["high", "high"],
  ])
})

test("a model without an effort choice is sent none", () => {
  const model = listed({ capabilities: { tools: true, reasoning_effort: false } })
  expect(model.settings?.reasoningEffort).toBeUndefined()
  expect(model.variants).toEqual([])
})

test("cached input costs what the server says, and the full input price where it says nothing", () => {
  const price = (pricing: Record<string, number>) => Number(listed({ pricing }).cost[0]!.cache.read)
  expect(price({ input_per_million_usd: 4, output_per_million_usd: 8, cached_input_per_million_usd: 1 })).toBe(1)
  expect(price({ input_per_million_usd: 4, output_per_million_usd: 8 })).toBe(4)
})
