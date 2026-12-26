import { expect, test } from "bun:test"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { Shannon, Session } from "../src"

test("Promise host uses the embedded router", async () => {
  await using directory = await tmpdir("shannon-promise-sdk-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const shannon = await Shannon.create({
    events: { persist: true },
    config: { directory: config, project: false, content: "{}" },
  })

  try {
    const location = { directory: directory.path }
    const session = await shannon.sessions.create({ location })
    const selected = await shannon.sessions.get({ sessionID: session.id })
    const page = await shannon.sessions.list({ directory: directory.path })
    const events = Array.fromAsync(shannon.experimental.session.log({ sessionID: session.id }))

    expect(selected.id).toBe(session.id)
    expect(page.data.some((item) => item.id === session.id)).toBe(true)
    expect((await events).some((event) => event.type === "session.created")).toBe(true)

    const missingSessionID = Session.ID.create()
    const missing = await shannon.sessions.get({ sessionID: missingSessionID }).catch((error: unknown) => error)
    expect(missing).toMatchObject({ _tag: "SessionNotFoundError", sessionID: missingSessionID })
  } finally {
    await shannon.close()
    await shannon.close()
  }
})

test("Promise event streams support cancellation", async () => {
  await using directory = await tmpdir("shannon-promise-stream-")
  const config = join(directory.path, "config")
  await mkdir(config)
  {
    await using shannon = await Shannon.create({ config: { directory: config, project: false, content: "{}" } })
    const controller = new AbortController()
    const events = shannon.events.subscribe({ signal: controller.signal })[Symbol.asyncIterator]()
    expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
    const pending = events.next()
    controller.abort()
    // A caller abort ends only this subscriber; client tests pin closing the shared transport after the last one.
    expect(await pending).toEqual({ done: true, value: undefined })
    await events.return?.()
  }
})

test("closing cancels active Promise event streams", async () => {
  await using directory = await tmpdir("shannon-promise-stream-close-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const shannon = await Shannon.create({ config: { directory: config, project: false, content: "{}" } })
  const events = shannon.events.subscribe()[Symbol.asyncIterator]()
  expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
  // Closing rejects the read before close resolves, so the handler has to be attached first.
  const pending = events.next().catch((error: unknown) => error)

  await shannon.close()
  const error = await pending
  expect(error).toMatchObject({ name: "ClientError", reason: "Transport" })
})
