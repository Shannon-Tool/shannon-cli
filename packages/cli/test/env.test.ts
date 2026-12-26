import { expect, test } from "bun:test"
import { Env } from "../src/env"

test("session environment omits server credentials", () => {
  const previousPassword = process.env.SHANNON_PASSWORD
  const previousLegacyPassword = process.env.SHANNON_SERVER_PASSWORD
  const previousValue = process.env.SHANNON_SESSION_ENV_TEST
  process.env.SHANNON_PASSWORD = "password"
  process.env.SHANNON_SERVER_PASSWORD = "legacy"
  process.env.SHANNON_SESSION_ENV_TEST = "included"

  const environment = Env.session()

  if (previousPassword === undefined) delete process.env.SHANNON_PASSWORD
  else process.env.SHANNON_PASSWORD = previousPassword
  if (previousLegacyPassword === undefined) delete process.env.SHANNON_SERVER_PASSWORD
  else process.env.SHANNON_SERVER_PASSWORD = previousLegacyPassword
  if (previousValue === undefined) delete process.env.SHANNON_SESSION_ENV_TEST
  else process.env.SHANNON_SESSION_ENV_TEST = previousValue

  expect(environment.SHANNON_PASSWORD).toBeUndefined()
  expect(environment.SHANNON_SERVER_PASSWORD).toBeUndefined()
  expect(environment.SHANNON_SESSION_ENV_TEST).toBe("included")
})
