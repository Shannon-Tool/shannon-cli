import { Shannon } from "@shannon/client"
import { Service } from "@shannon/client/effect/service"
import { Effect } from "effect"
import { EOL } from "node:os"
import { Commands } from "../commands"
import { Runtime } from "../../framework/runtime"
import { ServerConnection } from "../../services/server-connection"
import { waitForPlugins } from "../../services/plugin-startup"

export default Runtime.handler(
  Commands.commands.models,
  Effect.fn("cli.models")(function* () {
    const server = yield* ServerConnection.resolve()
    const client = Shannon.make({
      baseUrl: server.endpoint.url,
      headers: Service.headers(server.endpoint),
    })
    yield* waitForPlugins(client, process.cwd())
    const response = yield* Effect.promise(() => client.model.list({ location: { directory: process.cwd() } }))
    const models = response.data
      .map((model) => `${model.providerID}/${model.id}`)
      .toSorted((a, b) => a.localeCompare(b))
    if (models.length > 0) return void process.stdout.write(models.join(EOL) + EOL)
    // An empty answer without a word looks like a fault of the program.
    process.stderr.write(
      "No models to show. Sign in with `shannon auth login`. After setting SHANNON_API_KEY, run `shannon service restart`." +
        EOL,
    )
    process.exitCode = 1
  }),
)
