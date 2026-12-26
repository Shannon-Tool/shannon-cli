import { expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import { ManualClock } from "@opentui/core/testing"
import { DialogIntegration } from "../../src/component/dialog-integration"
import { DialogModel, openAfterSignIn } from "../../src/component/dialog-model"
import { model, renderLocal } from "../fixture/local"
import { directory, json } from "../fixture/tui-client"
import { until } from "../fixture/turn"

test("lists models of a provider declared only in config", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [
      {
        ...model("free"),
        providerID: "shannon",
        name: "Free Model",
        cost: [freeCost],
      },
      { ...model("local"), providerID: "ollama", name: "Local Model" },
    ],
    fetch: (url) => {
      if (url.pathname === "/api/integration")
        return json({
          location: { directory },
          data: [
            {
              id: "ollama",
              name: "Ollama",
              methods: [{ type: "key" }],
              connections: [],
            },
          ],
        })
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [
            {
              id: "shannon",
              name: "SHANNON",
              activation: "auto",
              package: "shannon",
            },
            {
              id: "ollama",
              name: "Ollama",
              activation: "enabled",
              package: "openai-compatible",
            },
          ],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).not.toContain("Free models")
  expect(frame).toContain("Local Model")
})

test("checks the connection in the session location instead of the launch directory", async () => {
  const sessionDirectory = `${directory}/session`
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    fetch: (url) => {
      const location = { directory: url.searchParams.get("location[directory]") ?? directory }
      const inSession = location.directory === sessionDirectory
      if (url.pathname === "/api/model")
        return json({
          location,
          data: [
            { ...model("free"), providerID: "shannon", name: "Free Model", cost: [freeCost] },
            ...(inSession ? [{ ...model("paid"), providerID: "deepseek", name: "Paid Model" }] : []),
          ],
        })
      if (url.pathname === "/api/integration")
        return json({
          location,
          data: inSession
            ? [
                {
                  id: "deepseek",
                  name: "DeepSeek",
                  methods: [{ type: "key" }],
                  connections: [{ type: "credential", id: "cred_1", label: "Key", active: true }],
                },
              ]
            : [],
        })
      if (url.pathname === "/api/provider")
        return json({
          location,
          data: [
            { id: "shannon", name: "SHANNON", activation: "auto", package: "shannon" },
            ...(inSession
              ? [
                  {
                    id: "deepseek",
                    name: "DeepSeek",
                    integrationID: "deepseek",
                    activation: "enabled",
                    package: "deepseek",
                  },
                ]
              : []),
          ],
        })
    },
  })
  setup.location.set({ directory: sessionDirectory })
  await setup.data.location.sync({ directory: sessionDirectory })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).not.toContain("Free models")
  expect(frame).toContain("Paid Model")
})

test("lists every provider of the integration just connected", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [
      { ...model("zen"), providerID: "shannon", name: "Zen Model" },
      { ...model("go"), providerID: "opencode-go", name: "Go Model" },
      { ...model("local"), providerID: "ollama", name: "Local Model" },
    ],
    fetch: (url) => {
      if (url.pathname === "/api/integration")
        return json({
          location: { directory },
          data: [
            {
              id: "shannon",
              name: "SHANNON",
              methods: [{ type: "oauth", label: "SHANNON account" }],
              connections: [{ type: "credential", id: "cred_1", label: "Personal", active: true }],
            },
          ],
        })
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [
            {
              id: "shannon",
              name: "Personal / SHANNON",
              integrationID: "shannon",
              activation: "enabled",
              package: "shannon",
            },
            {
              id: "opencode-go",
              name: "SHANNON Go",
              integrationID: "shannon",
              activation: "enabled",
              package: "shannon",
            },
            { id: "ollama", name: "Ollama", activation: "enabled", package: "openai-compatible" },
          ],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel integrationID="shannon" />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).toContain("Zen Model")
  expect(frame).toContain("Go Model")
  expect(frame).not.toContain("Local Model")
})

test.each([true, false])(
  "says the models are loading right after a sign-in until the provider discovers them (new designs: %p)",
  async (newDesigns) => {
    const discovered = { value: false }
    await using setup = await renderLocal({
      config: { experimental: { "new-designs": newDesigns } },
      fetch: (url) => {
        if (url.pathname === "/api/model")
          return json({
            location: { directory },
            data: discovered.value ? [{ ...model("proxy-model"), providerID: "litellm", name: "Proxy Model" }] : [],
          })
        if (url.pathname === "/api/integration") return json({ location: { directory }, data: [litellm] })
        if (url.pathname === "/api/provider") return json({ location: { directory }, data: [litellmProvider] })
      },
    })
    setup.dialog.replace(() => <DialogModel integrationID="litellm" />)
    await setup.renderOnce()
    expect(setup.captureCharFrame()).toContain("Loading models…")
    expect(setup.captureCharFrame()).not.toContain("No items available")

    discovered.value = true
    setup.events.emit({ id: "evt_model", created: 0, type: "model.updated", data: {}, location: { directory } })
    await until(async () => {
      await setup.renderOnce()
      return setup.captureCharFrame().includes("Proxy Model")
    })
    expect(setup.captureCharFrame()).not.toContain("Loading models…")
  },
)

test("says the list is empty when the provider discovers no models in time", async () => {
  const clock = new ManualClock()
  await using setup = await renderLocal({
    clock,
    models: [],
    fetch: (url) => {
      if (url.pathname === "/api/integration") return json({ location: { directory }, data: [litellm] })
      if (url.pathname === "/api/provider") return json({ location: { directory }, data: [litellmProvider] })
    },
  })
  setup.dialog.replace(() => <DialogModel integrationID="litellm" />)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("Loading models…")
  clock.advance(10_000)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).not.toContain("Loading models…")
  expect(setup.captureCharFrame()).toContain("No items available")
})

test.each([true, false])(
  "lists only a gateway's models after its first connection, while it is still discovering them (new designs: %p)",
  async (newDesigns) => {
    const state = { connected: false, discovered: false }
    const ollama = { id: "ollama", name: "Ollama", activation: "enabled", package: "openai-compatible" }
    // The discovery window only ends when the test advances this clock.
    const clock = new ManualClock()
    await using setup = await renderLocal({
      clock,
      config: { experimental: { "new-designs": newDesigns } },
      fetch: async (url, request) => {
        if (request.method === "POST" && url.pathname === "/api/integration/litellm/connect/key") {
          state.connected = true
          return new Response(null, { status: 204 })
        }
        if (url.pathname === "/api/integration")
          return json({
            location: { directory },
            data: [
              {
                ...litellm,
                methods: [{ type: "key", label: "LiteLLM API key" }],
                connections: state.connected ? litellm.connections : [],
              },
            ],
          })
        // LiteLLM adds its provider only once it has discovered the proxy's models.
        if (url.pathname === "/api/provider")
          return json({ location: { directory }, data: state.discovered ? [ollama, litellmProvider] : [ollama] })
        if (url.pathname === "/api/model")
          return json({
            location: { directory },
            data: [
              { ...model("local"), providerID: "ollama", name: "Local Model" },
              ...(state.discovered ? [{ ...model("proxy-model"), providerID: "litellm", name: "Proxy Model" }] : []),
            ],
          })
      },
    })
    await setup.data.location.integration.sync()
    setup.dialog.replace(() => (
      <DialogIntegration
        integrationID="litellm"
        autoConnect
        onConnected={(integrationID) => openAfterSignIn(setup.local, setup.dialog, integrationID)}
      />
    ))
    await renderUntil(setup, () => setup.renderer.currentFocusedEditor instanceof TextareaRenderable)
    await setup.mockInput.typeText("sk-proxy")
    setup.mockInput.pressEnter()
    // The model picker's footer offers favorites.
    await renderUntil(setup, () => /favorite/i.test(setup.captureCharFrame()))
    expect(setup.captureCharFrame()).toContain("Loading models…")
    expect(setup.captureCharFrame()).not.toContain("Local Model")
    if (!newDesigns) expect(setup.captureCharFrame()).toContain("LiteLLM")

    state.discovered = true
    setup.events.emit({ id: "evt_provider", created: 0, type: "provider.updated", data: {}, location: { directory } })
    setup.events.emit({ id: "evt_model", created: 0, type: "model.updated", data: {}, location: { directory } })
    await renderUntil(setup, () => setup.captureCharFrame().includes("Proxy Model"))
    expect(setup.captureCharFrame()).not.toContain("Local Model")
    expect(setup.captureCharFrame()).not.toContain("Loading models…")
  },
)

test("lists every model once an integration that serves none has had time to discover them", async () => {
  const clock = new ManualClock()
  await using setup = await renderLocal({
    clock,
    config: { experimental: { "new-designs": false } },
    models: [{ ...model("local"), providerID: "ollama", name: "Local Model" }],
    fetch: (url) => {
      if (url.pathname === "/api/integration")
        return json({
          location: { directory },
          data: [{ id: "exa", name: "Exa", methods: [{ type: "key" }], connections: litellm.connections }],
        })
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [{ id: "ollama", name: "Ollama", activation: "enabled", package: "openai-compatible" }],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel integrationID="exa" />)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("Loading models…")
  clock.advance(10_000)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("Local Model")
  expect(setup.captureCharFrame()).toContain("Select model")
})

// The renderer isn't started, so each check draws a frame. The polling lets real timers outside the renderer's clock
// run, such as the filter's focus and the data refreshes.
async function renderUntil(setup: Awaited<ReturnType<typeof renderLocal>>, matches: () => boolean) {
  const deadline = Date.now() + 5_000
  while (true) {
    await setup.renderOnce()
    if (matches()) return
    if (Date.now() > deadline) throw new Error(`Timed out waiting for the frame:\n${setup.captureCharFrame()}`)
    await Bun.sleep(10)
  }
}

const litellm = {
  id: "litellm",
  name: "LiteLLM",
  methods: [{ type: "oauth", label: "Sign in" }],
  connections: [{ type: "credential", id: "cred_1", label: "LiteLLM", active: true }],
}

const litellmProvider = {
  id: "litellm",
  name: "LiteLLM",
  integrationID: "litellm",
  activation: "enabled",
  package: "openai-compatible",
}

const freeCost = {
  input: 0,
  output: 0,
  cache: { read: 0, write: 0 },
}

test("selects Gemini Helium at high right after a Google AI plan sign-in", async () => {
  await using setup = await renderLocal({
    models: [
      { ...model("gemini-4-neon", ["low", "high"]), providerID: "google-ai-plan" },
      { ...model("gemini-4-hydrogen", ["low", "high"]), providerID: "google-ai-plan" },
      { ...model("gemini-helium", ["low", "high"]), providerID: "google-ai-plan" },
    ],
  })
  openAfterSignIn(setup.local, setup.dialog, "google-ai-plan")
  expect(setup.local.model.current()).toEqual({ providerID: "google-ai-plan", modelID: "gemini-helium" })
  expect(setup.local.model.variant.current()).toBe("high")
  expect(setup.dialog.stack).toHaveLength(0)
})

test("shows the account's money, each model's price and what is left for it", async () => {
  const priced = (id: string, name: string, input: number, output: number) => ({
    ...model(id),
    providerID: "shannon",
    name,
    cost: [{ input, output, cache: { read: input / 10, write: input } }],
  })
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [priced("shannon-coder-1", "Shannon Coder 1", 6, 6), priced("kimi-fp8", "Kimi K3", 5, 20)],
    fetch: (url) => {
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [{ id: "shannon", integrationID: "shannon", name: "SHANNON", activation: "auto", package: "x" }],
        })
      if (url.pathname === "/api/experimental/usage/limits")
        return json({
          location: { directory },
          data: {
            workspace: { id: "shannon", usageURL: "https://shannon-ai.com/tokens" },
            account: {
              plan: "Free",
              credit: 0,
              usedToday: 0,
              gpuPlan: {
                name: "GPU Sponsor",
                trial: false,
                dailyCredit: 30,
                left: 21.4,
                resetsAt: Date.UTC(2026, 11, 27),
                endsAt: Date.UTC(2027, 0, 20),
                heavyDiscount: 10,
              },
              heavyModels: ["kimi-fp8"],
              topUpURL: "https://shannon-ai.com/tokens",
            },
            budgets: [],
          },
        })
    },
  })
  setup.dialog.replace(() => <DialogModel />)
  await setup.waitForFrame((frame) => frame.includes("GPU Sponsor"))
  const frame = setup.captureCharFrame()
  expect(frame).toContain("GPU Sponsor · $21.40 of $30 left today, resets 00:00 UTC · Balance $0")
  expect(frame).toMatch(/Shannon Coder 1 .*\$6 \/ \$6 +~\d+ tasks? +~/)
  // The plan's credit does not pay for Heavy Duty; the member price applies.
  expect(frame).toMatch(/Kimi K3 Heavy Duty .*\$4\.50 \/ \$18 +nothing left/)
  expect(frame).toContain("Paid from GPU Sponsor")

  // On a short terminal the list keeps several rows and the frame still closes.
  setup.resize(80, 24)
  await setup.waitForVisualIdle()
  const short = setup.captureCharFrame()
  expect(short).toContain("Shannon Coder 1")
  expect(short).toContain("Kimi K3")
  expect(short).toContain("╰")
})
