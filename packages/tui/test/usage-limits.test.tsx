import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { tmpdir } from "./fixture/fixture"
import { directory, json } from "./fixture/tui-client"

const location = { directory, project: { id: "proj_test", directory, canonical: directory } }

async function openUsage(data: unknown, until: string) {
  await using state = await tmpdir()
  await using setup = await createAppFixture({
    width: 110,
    height: 30,
    state: state.path,
    config: { animations: false, tabs: { mode: "off" } },
    fetch: (url) => {
      if (url.pathname === "/api/session") return json({ data: [], cursor: {} })
      if (url.pathname === "/api/agent")
        return json({ location, data: [{ id: "build", mode: "primary", hidden: false, permissions: [] }] })
      if (url.pathname === "/api/provider")
        return json({ location, data: [{ id: "shannon", integrationID: "shannon", name: "SHANNON" }] })
      if (url.pathname === "/api/experimental/usage/limits") return json({ location, data })
      return undefined
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Ask anything") && frame.includes("Build"))
  await setup.mockInput.typeText("/usage")
  await setup.waitForFrame((frame) => frame.includes("/usage"))
  setup.mockInput.pressEnter()
  await setup.waitForFrame((frame) => frame.includes(until))
  return setup.captureCharFrame()
}

test("/usage shows the account's plan, credit and use today with a link to top up", async () => {
  const frame = await openUsage(
    {
      workspace: { id: "shannon", name: "SHANNON", usageURL: "https://shannon-ai.com/tokens" },
      account: {
        email: "person@example.com",
        plan: "Plus",
        credit: 12.5,
        usedToday: 0.4,
        topUpURL: "https://shannon-ai.com/tokens",
      },
      budgets: [],
    },
    "Credit left",
  )
  expect(frame).toContain("person@example.com")
  expect(frame).toMatch(/Plan +Plus/)
  expect(frame).toMatch(/Credit left +\$12\.50/)
  expect(frame).toMatch(/Used today +\$0\.40/)
  expect(frame).toContain("https://shannon-ai.com/tokens")
})

test("/usage asks a signed-out person to sign in", async () => {
  const frame = await openUsage(null, "Sign in with /connect")
  expect(frame).not.toContain("Credit left")
})
