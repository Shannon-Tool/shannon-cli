export * as UsageLimits from "./usage-limits.js"

import { Money } from "@shannon/schema/money"
import { UsageLimits } from "@shannon/schema/usage-limits"
import { makeLocationNode } from "@shannon/util/effect/app-node"
import { httpClient } from "@shannon/util/effect/app-node-platform"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Integration } from "./integration.js"
import { Model } from "./model.js"
import { ProviderRefresh } from "./plugin/provider/refresh.js"
import { ShannonApi } from "@shannon/util/shannon-api"

export const Info = UsageLimits.Info
export type Info = UsageLimits.Info

export class UnavailableError extends Schema.TaggedError<UnavailableError>()("UsageLimits.UnavailableError", {
  message: Schema.String,
}) {}

export interface Interface {
  /** Plan, credit and use of the SHANNON account this location is signed in to, if it is. */
  readonly get: () => Effect.Effect<Info | undefined, UnavailableError>
}

export class Service extends Context.Service<Service, Interface>()("@shannon/UsageLimits") {}

const Account = Schema.Struct({
  email: Schema.optional(Schema.NullOr(Schema.String)),
  plan: Schema.Struct({ name: Schema.optional(Schema.String), slug: Schema.optional(Schema.String) }),
  credit_usd: Schema.Finite,
  used_today_usd: Schema.Finite,
  // Without a running GPU plan the server sends an entry whose `slug` is null.
  api_plan: Schema.optional(Schema.Unknown),
  api_starter: Schema.optional(Schema.Unknown),
  heavy_models: Schema.optional(Schema.NullOr(Schema.Array(Model.ID))),
})

const decodeGpuPlan = Schema.decodeUnknownOption(
  Schema.Struct({
    name: Schema.String,
    is_trial: Schema.optional(Schema.Boolean),
    daily_credit_usd: Schema.Finite,
    daily_credit_used_usd: Schema.Finite,
    credit_reset_at: Schema.Finite,
    expires_at: Schema.Finite,
    heavy_discount_percent: Schema.Finite,
  }),
)
const decodeStarter = Schema.decodeUnknownOption(Schema.Struct({ usd_left: Schema.Finite }))

function gpuPlan(value: unknown): UsageLimits.GpuPlan | undefined {
  const plan = Option.getOrUndefined(decodeGpuPlan(value))
  if (!plan) return undefined
  return {
    name: plan.name,
    trial: plan.is_trial === true,
    dailyCredit: Money.USD.make(plan.daily_credit_usd),
    left: Money.USD.make(Math.max(0, plan.daily_credit_usd - plan.daily_credit_used_usd)),
    resetsAt: plan.credit_reset_at * 1000,
    endsAt: plan.expires_at * 1000,
    heavyDiscount: Math.min(100, Math.max(0, plan.heavy_discount_percent)),
  }
}

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const integrations = yield* Integration.Service
    const http = yield* HttpClient.HttpClient
    const refreshes = yield* ProviderRefresh.Service

    const get = Effect.fn("UsageLimits.get")(function* () {
      // The model picker and `/usage` read this when they open, so it is also when a fresh model list is wanted.
      yield* refreshes.request(ShannonApi.id)
      const connection = yield* integrations.connection.active(Integration.ID.make(ShannonApi.id))
      if (!connection) return undefined
      const credential = yield* integrations.connection
        .resolve(connection)
        .pipe(Effect.mapError((error) => new UnavailableError({ message: error.message })))
      if (!credential || credential.type === "external") return undefined
      const account = yield* http
        .execute(
          HttpClientRequest.get(`${ShannonApi.server}/api/cli/account`).pipe(
            HttpClientRequest.acceptJson,
            HttpClientRequest.bearerToken(credential.type === "oauth" ? credential.access : credential.key),
          ),
        )
        .pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Account)),
          Effect.timeout("15 seconds"),
          Effect.mapError(
            (error) =>
              new UnavailableError({
                message:
                  HttpClientError.isHttpClientError(error) && error.response?.status === 404
                    ? `Usage isn't shown here yet. See ${ShannonApi.keysURL}`
                    : `Usage is unavailable: ${error.message}`,
              }),
          ),
        )
      const plan = gpuPlan(account.api_plan)
      const starter = Option.getOrUndefined(decodeStarter(account.api_starter))
      return {
        workspace: { id: ShannonApi.id, usageURL: ShannonApi.topUpURL },
        account: {
          ...(account.email ? { email: account.email } : {}),
          plan: account.plan.name ?? account.plan.slug ?? "Free",
          credit: Money.USD.make(Math.max(0, account.credit_usd)),
          usedToday: Money.USD.make(Math.max(0, account.used_today_usd)),
          ...(plan ? { gpuPlan: plan } : {}),
          ...(starter && starter.usd_left > 0 ? { starter: Money.USD.make(starter.usd_left) } : {}),
          ...(account.heavy_models?.length ? { heavyModels: account.heavy_models } : {}),
          topUpURL: ShannonApi.topUpURL,
        },
        budgets: [],
      }
    })

    return Service.of({ get })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Integration.node, ProviderRefresh.node, httpClient],
})
