import type { FileSystem } from "@shannon/core/filesystem"
import { Bus } from "@shannon/core/bus"
import { Image } from "@shannon/core/image"
import { LocationServiceMap } from "@shannon/core/location-service-map"
import { makeLocationServiceMap } from "./location-service-map"
import type { LocationServices } from "@shannon/core/location-services"
import { Plugin } from "@shannon/core/plugin"
import { PluginHooks } from "@shannon/core/plugin/hooks"
import { Skill } from "@shannon/core/skill"
import type { Location } from "@shannon/schema/location"
import { makeGlobalNode } from "@shannon/util/effect/app-node"
import { LayerNode } from "@shannon/util/effect/layer-node"
import { Effect, Layer } from "effect"

// Plain-prompt unit fixtures use virtual directories.
export const promptLocationNode = makeGlobalNode({
  service: LocationServiceMap.Service,
  layer: Layer.effect(
    LocationServiceMap.Service,
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      return yield* makeLocationServiceMap(
        (_ref: Location.Ref) =>
          LayerNode.compile(LayerNode.group([PluginHooks.node, Image.node, Skill.node, Plugin.node]), {
            replacements: [
              Bus.node.replace(Layer.succeed(Bus.Service, bus)),
              Plugin.node.replace(Layer.mock(Plugin.Service, { awaitActivation: Effect.void })),
            ],
          }) as unknown as Layer.Layer<LocationServices, FileSystem.DirectoryNotFoundError>,
      )
    }),
  ),
  deps: [Bus.node],
})
