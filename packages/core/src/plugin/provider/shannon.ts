import os from "os"
import { define } from "@shannon/plugin/effect/plugin"
import type { IntegrationOAuthMethodRegistration } from "@shannon/plugin/effect/integration"
import { Money } from "@shannon/schema/money"
import { Duration, Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Credential } from "../../credential.js"
import { Integration } from "../../integration.js"
import { IntegrationConnection } from "../../integration/connection.js"
import { KV } from "../../kv.js"
import { Model } from "../../model.js"
import { Provider } from "../../provider.js"
import { AbsolutePath } from "../../schema.js"
import { ShannonApi } from "@shannon/util/shannon-api"
import { SharedCache } from "../../shared-cache.js"
import { Skill } from "../../skill.js"
import { Variant } from "../../variant.js"
import type { PluginInternal } from "../internal.js"
import { activeCredential } from "./credential-settings.js"
import { ProviderRefresh } from "./refresh.js"

const providerPackage = "@shannon/ai/providers/openai-compatible"
const integrationID = Integration.ID.make(ShannonApi.id)
const providerID = Provider.ID.make(ShannonApi.id)
const methodID = Integration.MethodID.make("device")
// A SHANNON key doesn't expire on its own; it is revoked in the console.
const never = Date.UTC(9999, 0, 1)
const modelsKey = `shannon:models:${ShannonApi.server}`

const Device = Schema.Struct({
  device_code: Schema.String,
  user_code: Schema.String,
  verification_path: Schema.String,
  expires_in: Schema.Number,
  interval: Schema.Number,
})
const Token = Schema.Struct({ status: Schema.String, key: Schema.optional(Schema.String) })

// Only `id` is required, so a field the server adds, renames or leaves out never hides a model.
const ListedModel = Schema.Struct({
  id: Schema.NonEmptyString,
  display_name: Schema.optional(Schema.String),
  created: Schema.optional(Schema.Finite),
  context_window: Schema.optional(Schema.Int),
  max_output_tokens: Schema.optional(Schema.Int),
  capabilities: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
  pricing: Schema.optional(
    Schema.Struct({
      input_per_million_usd: Schema.optional(Schema.Finite),
      output_per_million_usd: Schema.optional(Schema.Finite),
      cached_input_per_million_usd: Schema.optional(Schema.Finite),
    }),
  ),
})
type ListedModel = typeof ListedModel.Type
const decodeModel = Schema.decodeUnknownOption(ListedModel)
const ModelList = Schema.Struct({ data: Schema.Array(Schema.Unknown) })

const Skills = Schema.Struct({
  skills: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      description: Schema.optional(Schema.NullOr(Schema.String)),
      content: Schema.String,
      is_active: Schema.optional(Schema.Boolean),
    }),
  ),
})
type Skills = (typeof Skills.Type)["skills"]

/** The models in a `/v1/models` answer; one malformed entry doesn't discard the rest. */
export function decodeModels(data: unknown): readonly ListedModel[] {
  return Array.isArray(data) ? data.flatMap((item) => Option.toArray(decodeModel(item))) : []
}

/** One listed model in the catalogue's terms. */
export function applyModel(model: Model.MutableInfo, item: ListedModel) {
  const has = (name: string) => item.capabilities?.[name] === true
  model.modelID = Model.ID.make(item.id)
  model.name = item.display_name || item.id
  model.time = { released: (item.created ?? 0) * 1000 }
  model.capabilities = {
    tools: has("tools"),
    input: ["text", ...(has("vision") ? ["image"] : [])],
    output: ["text"],
  }
  if (item.context_window && item.context_window > 0) model.limit.context = item.context_window
  if (item.max_output_tokens && item.max_output_tokens > 0) model.limit.output = item.max_output_tokens
  const input = item.pricing?.input_per_million_usd
  const output = item.pricing?.output_per_million_usd
  model.cost =
    input === undefined || output === undefined
      ? []
      : [
          {
            input: Money.USDPerMillionTokens.make(input),
            output: Money.USDPerMillionTokens.make(output),
            cache: {
              read: Money.USDPerMillionTokens.make(item.pricing?.cached_input_per_million_usd ?? input),
              write: Money.USDPerMillionTokens.make(input),
            },
          },
        ]
  model.variants = has("reasoning_effort")
    ? [
        ...Variant.resolve({ ...model, package: providerPackage } as Model.Info, [
          { type: "effort", values: ["low", "medium", "high"] },
        ]),
      ]
    : []
  // Left to themselves these models think for a minute or more before each step, and an agent takes many small ones.
  // On the same work "low" got the same result several times faster; more is one key away.
  if (model.variants.length > 0) model.settings = { ...model.settings, reasoningEffort: "low" }
}

function oauth(http: HttpClient.HttpClient) {
  return {
    integrationID,
    method: { id: methodID, type: "oauth", label: "Sign in with your browser" },
    authorize: () =>
      Effect.gen(function* () {
        const device = yield* post(http, "/api/cli/device", { computer: os.hostname() }, Device).pipe(
          Effect.mapError((cause) =>
            HttpClientError.isHttpClientError(cause) && cause.response?.status === 404
              ? new Error(
                  `Browser sign-in isn't available yet. Create an API key at ${ShannonApi.keysURL} and enter it with: shannon auth login --method key`,
                )
              : cause,
          ),
        )
        return {
          mode: "auto" as const,
          url: `${ShannonApi.site}${device.verification_path}`,
          instructions: `Approve this computer in your browser. Code: ${device.user_code}`,
          expiresAt: Date.now() + device.expires_in * 1000,
          callback: poll(http, device.device_code, Duration.seconds(device.interval)),
        }
      }),
    revoke: (credential) =>
      http
        .execute(
          HttpClientRequest.post(`${ShannonApi.server}/api/cli/sign-out`).pipe(
            HttpClientRequest.bearerToken(credential.access),
          ),
        )
        .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk), Effect.timeout("5 seconds")),
  } satisfies IntegrationOAuthMethodRegistration
}

function poll(http: HttpClient.HttpClient, deviceCode: string, interval: Duration.Duration) {
  const loop: Effect.Effect<Credential.OAuth, unknown> = Effect.gen(function* () {
    yield* Effect.sleep(interval)
    // A dropped connection while the person is in the browser is not a refusal: ask again.
    const result = yield* post(http, "/api/cli/token", { device_code: deviceCode }, Token).pipe(
      Effect.catch(() => Effect.succeed({ status: "pending", key: undefined })),
    )
    if (result.key)
      return Credential.OAuth.make({ type: "oauth", methodID, access: result.key, refresh: "", expires: never })
    if (result.status === "pending") return yield* loop
    if (result.status === "denied") return yield* Effect.fail(new Error("Sign-in was refused in the browser"))
    return yield* Effect.fail(new Error("The sign-in code has expired. Sign in again for a new one."))
  })
  return loop
}

function post<S extends Schema.Top>(
  http: HttpClient.HttpClient,
  path: string,
  body: Record<string, string>,
  schema: S,
) {
  return HttpClientRequest.post(`${ShannonApi.server}${path}`).pipe(
    HttpClientRequest.acceptJson,
    HttpClientRequest.schemaBodyJson(Schema.Record(Schema.String, Schema.String))(body),
    Effect.flatMap((request) => http.execute(request)),
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
    Effect.timeout("15 seconds"),
  )
}

function get<S extends Schema.Top>(http: HttpClient.HttpClient, path: string, key: string | undefined, schema: S) {
  const request = HttpClientRequest.get(`${ShannonApi.server}${path}`).pipe(HttpClientRequest.acceptJson)
  return http
    .execute(key ? HttpClientRequest.bearerToken(request, key) : request)
    .pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
      Effect.timeout("15 seconds"),
    )
}

/** The key a credential signs requests with. */
export function secret(credential: Credential.Value | undefined) {
  if (credential?.type === "oauth") return credential.access
  if (credential?.type === "key") return credential.key
  return undefined
}

export const ShannonPlugin = define({
  id: "shannon.provider.shannon",
  effect: Effect.fn(function* (ctx) {
    const http = yield* HttpClient.HttpClient
    const cache = yield* SharedCache.Service
    const kv = yield* KV.Service
    const skills = yield* Skill.Service
    const refreshes = yield* ProviderRefresh.Service

    yield* ctx.integration.transform((editor) => {
      editor.update(integrationID, (integration) => {
        integration.name = "SHANNON"
      })
      editor.method.update(oauth(http))
      editor.method.update({ integrationID, method: { type: "key", label: "API key" } })
      editor.method.update({ integrationID, method: { type: "env", names: ["SHANNON_API_KEY"] } })
    })

    const active = ctx.integration.connection.active(integrationID)
    // The last list this computer fetched, for a start without a network.
    const saved = decodeModels(yield* kv.get(modelsKey, { onInvalid: null }))
    const fetched = {
      key: modelsKey,
      // The list is public: the same for everyone.
      load: get(http, "/v1/models", undefined, ModelList).pipe(
        Effect.map((body) => decodeModels(body.data)),
        Effect.filterOrFail(
          (list) => list.length > 0,
          () => new Error("The model list is empty"),
        ),
        Effect.tap((list) => kv.set(modelsKey, JSON.parse(JSON.stringify(list)))),
      ),
    }
    const models = yield* ProviderRefresh.start({
      integrationID,
      initial: saved,
      active,
      reload: ctx.provider.reload(),
      load: Effect.fn("ShannonPlugin.models")(function* (current, options) {
        const connection = yield* active
        // Nothing can be used before sign-in, so nothing is asked of the network either.
        if (!connection) return { connection, value: current }
        const value = yield* cache
          .get({ ...fetched, ...options })
          .pipe(
            Effect.catch((cause) =>
              Effect.logWarning("failed to fetch the SHANNON model list", { cause }).pipe(Effect.as(current)),
            ),
          )
        return { connection, value, poll: true }
      }),
    })
    // Opening the model picker or `/usage` asks for a fresh list (see UsageLimits).
    yield* refreshes.register(
      ShannonApi.id,
      Effect.gen(function* () {
        if (!(yield* active)) return
        yield* cache.get({ ...fetched, interval: Duration.seconds(30) }).pipe(Effect.ignore)
        yield* models.refresh
      }),
    )

    yield* ctx.provider.transform((providers) => {
      providers.update(providerID, (provider) => {
        provider.name = "SHANNON"
        provider.package = providerPackage
        provider.integrationID = integrationID
        provider.settings = { ...provider.settings, baseURL: `${ShannonApi.server}/v1`, provider: ShannonApi.id }
      })
      for (const item of models.current)
        providers.models.update(providerID, item.id, (model) => applyModel(model as Model.MutableInfo, item))
    })

    const own = yield* ProviderRefresh.start({
      integrationID,
      initial: [] as Skills,
      active,
      reload: skills.reload(),
      load: Effect.fn("ShannonPlugin.skills")(function* (current, options) {
        const { connection, credential } = yield* activeCredential(ctx, integrationID)
        const key = secret(credential)
        if (!key) return { connection, value: [] as Skills }
        const value = yield* cache
          .get({
            key: `shannon:skills:${IntegrationConnection.key(connection)}:${SharedCache.fingerprint(key)}`,
            ...options,
            load: get(http, "/api/skills", key, Skills).pipe(Effect.map((body) => body.skills)),
          })
          .pipe(Effect.orElseSucceed(() => current))
        return { connection, value }
      }),
    })
    yield* skills.transform((editor) => {
      for (const item of own.current) {
        if (item.is_active === false) continue
        const slug = `shannon-${item.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`
        editor.add(
          Skill.Info.make({
            id: Skill.ID.make(slug),
            name: Skill.Name.make(item.name),
            ...(item.description ? { description: item.description } : {}),
            path: AbsolutePath.make(`skill://${slug}/SKILL.md`),
            content: item.content,
          }),
        )
      }
    })
  }),
} satisfies PluginInternal.InternalPlugin)
