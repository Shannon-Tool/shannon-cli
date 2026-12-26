import { expect } from "bun:test"
import { Credential } from "@shannon/core/credential"
import { Integration } from "@shannon/core/integration"
import { ProviderRefresh } from "@shannon/core/plugin/provider/refresh"
import { UsageLimits } from "@shannon/core/usage-limits"
import { Money } from "@shannon/schema/money"
import { ShannonApi } from "@shannon/util/shannon-api"
import { Effect, Exit, Layer } from "effect"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { testEffect } from "./lib/effect"

const it = testEffect(Layer.empty)

const unused = () => Effect.die("unused")

const signedIn = Credential.OAuth.make({
  type: "oauth",
  methodID: Integration.MethodID.make("device"),
  access: "account-access",
  refresh: "account-refresh",
  expires: 1,
})

const account = {
  email: "person@example.test",
  plan: { name: "Pro", slug: "pro" },
  credit_usd: 12.5,
  used_today_usd: 0.75,
}

/** Usage limits for a location whose active SHANNON connection resolves to `credential`. */
const withLimits = <A, E>(
  credential: Credential.Value | undefined,
  respond: (url: string) => Response,
  input: {
    /** Every request the limits made. */
    readonly requests?: HttpClientRequest.HttpClientRequest[]
    /** Every provider config reload the limits asked for. */
    readonly refreshes?: string[]
  },
  body: (limits: UsageLimits.Interface) => Effect.Effect<A, E>,
) => {
  const requests = input.requests ?? []
  const refreshes = input.refreshes ?? []
  return Effect.flatMap(UsageLimits.Service, body).pipe(
    Effect.provide(
      UsageLimits.layer.pipe(
        Layer.provide(
          Layer.merge(
            Layer.mock(Integration.Service, {
              revision: () => 0,
              get: unused,
              connection: {
                active: () =>
                  Effect.succeed(
                    credential && {
                      type: "credential" as const,
                      id: Credential.ID.make("console"),
                      label: "Anomaly",
                      method: "oauth" as const,
                    },
                  ),
                resolve: () => Effect.succeed(credential),
                key: unused,
                external: unused,
                activate: unused,
                remove: unused,
                status: unused,
              },
              oauth: { connect: unused, status: unused, complete: unused, cancel: unused },
              command: { connect: unused, status: unused, cancel: unused },
            }),
            Layer.merge(
              Layer.succeed(
                HttpClient.HttpClient,
                HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
                  Effect.sync(() => {
                    requests.push(request)
                    return HttpClientResponse.fromWeb(request, respond(request.url))
                  }),
                ),
              ),
              Layer.mock(ProviderRefresh.Service, {
                register: () => Effect.void,
                request: (integrationID) =>
                  Effect.sync(() => {
                    refreshes.push(integrationID)
                  }),
              }),
            ),
          ),
        ),
      ),
    ),
  )
}

/** Reads usage limits once. */
const read = (
  credential: Credential.Value | undefined,
  respond: (url: string) => Response,
  requests: HttpClientRequest.HttpClientRequest[] = [],
  refreshes: string[] = [],
) => withLimits(credential, respond, { requests, refreshes }, (limits) => limits.get())

it.effect("reads plan, credit and today's use of the SHANNON account the person signed in to", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const refreshes: string[] = []
    const limits = yield* read(signedIn, () => Response.json(account), requests, refreshes)

    expect(limits).toEqual({
      workspace: { id: "shannon", usageURL: ShannonApi.topUpURL },
      account: {
        email: "person@example.test",
        plan: "Pro",
        credit: Money.USD.make(12.5),
        usedToday: Money.USD.make(0.75),
        topUpURL: ShannonApi.topUpURL,
      },
      budgets: [],
    })
    // The account is read when the model picker opens, so the model list is refreshed with it.
    expect(refreshes).toEqual(["shannon"])
    expect(requests.map((request) => ({ url: request.url, authorization: request.headers.authorization }))).toEqual([
      { url: `${ShannonApi.server}/api/cli/account`, authorization: "Bearer account-access" },
    ])
  }),
)

it.effect("reads the account with an API key", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    yield* read(Credential.Key.make({ type: "key", key: "sk-test" }), () => Response.json(account), requests)
    expect(requests.map((request) => request.headers.authorization)).toEqual(["Bearer sk-test"])
  }),
)

it.effect("shows a spent account without a plan name as free, with no credit", () =>
  Effect.gen(function* () {
    const limits = yield* read(signedIn, () =>
      Response.json({ email: null, plan: {}, credit_usd: -0.02, used_today_usd: 0 }),
    )
    expect(limits?.account).toEqual({
      plan: "Free",
      credit: Money.USD.make(0),
      usedToday: Money.USD.make(0),
      topUpURL: ShannonApi.topUpURL,
    })
  }),
)

it.effect("reads the GPU plan, starter credit and Heavy Duty models", () =>
  Effect.gen(function* () {
    const plan = {
      slug: "gpu_sponsor",
      name: "GPU Sponsor",
      is_trial: true,
      daily_credit_usd: 30,
      daily_credit_used_usd: 8.6,
      credit_reset_at: 1798329600,
      expires_at: 1799000000,
      heavy_discount_percent: 10,
      renewal: {},
    }
    const limits = yield* read(signedIn, () =>
      Response.json({ ...account, api_plan: plan, api_starter: { usd_left: 0.5 }, heavy_models: ["heavy-1"] }),
    )
    expect(limits?.account).toMatchObject({
      gpuPlan: {
        name: "GPU Sponsor",
        trial: true,
        dailyCredit: 30,
        left: 21.4,
        resetsAt: 1798329600000,
        endsAt: 1799000000000,
        heavyDiscount: 10,
      },
      starter: 0.5,
      heavyModels: ["heavy-1"],
    })
    // Without a running plan the server still sends the renewal part; a shape we don't know never hides the account.
    for (const api_plan of [null, { slug: null, renewal: {} }, { name: 5 }]) {
      const none = yield* read(signedIn, () => Response.json({ ...account, api_plan, api_starter: null }))
      expect(none?.account?.credit).toBe(Money.USD.make(12.5))
      expect(none?.account?.gpuPlan).toBeUndefined()
      expect(none?.account?.starter).toBeUndefined()
    }
  }),
)

it.effect("has nothing to show for a location that isn't signed in to SHANNON", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    expect(yield* read(undefined, () => Response.json(account), requests)).toBeUndefined()
    expect(requests).toEqual([])
  }),
)

it.effect("reports an account that can't be read as unavailable", () =>
  Effect.gen(function* () {
    for (const response of [
      () => new Response("upstream down", { status: 502 }),
      () => Response.json({ type: "error" }, { status: 403 }),
      () => Response.json({ unexpected: true }),
    ]) {
      const exit = yield* read(signedIn, response).pipe(Effect.exit)
      expect(Exit.isFailure(exit) && Exit.findErrorOption(exit)).toMatchObject({
        value: { _tag: "UsageLimits.UnavailableError" },
      })
    }
  }),
)
