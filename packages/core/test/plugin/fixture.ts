import { Agent } from "@shannon/core/agent"
import { App } from "@shannon/core/app"
import { Artifact } from "@shannon/core/artifact"
import { BlobStore } from "@shannon/core/blob-store"
import { AISDK } from "@shannon/core/aisdk"
import { Automation } from "@shannon/core/automation"
import { Command } from "@shannon/core/command"
import { Config } from "@shannon/core/config"
import { Credential } from "@shannon/core/credential"
import { Database } from "@shannon/core/database/database"
import { aiHttpClient } from "@shannon/core/effect/app-node-platform"
import { Environment } from "@shannon/core/environment/index"
import { FileAccess } from "@shannon/core/file-access"
import { Flag } from "@shannon/core/flag"
import { LayerNodePlatform } from "@shannon/util/effect/app-node-platform"
import { AppProcess } from "@shannon/util/process"
import { LayerNode } from "@shannon/util/effect/layer-node"
import { Bus } from "@shannon/core/bus"
import { FileSystem } from "@shannon/core/filesystem"
import { FSUtil } from "@shannon/util/fs-util"
import { Global } from "@shannon/util/global"
import { Form } from "@shannon/core/form"
import { Generate } from "@shannon/core/generate"
import { InstructionDiscovery } from "@shannon/core/instruction-discovery"
import { Identity } from "@shannon/core/identity"
import { Integration } from "@shannon/core/integration"
import { Job } from "@shannon/core/job"
import { KV } from "@shannon/core/kv"
import { Location } from "@shannon/core/location"
import { Machines } from "@shannon/core/machine/machines"
import { Mcp } from "@shannon/core/mcp/index"
import { Model } from "@shannon/core/model"
import { ModelsDev } from "@shannon/core/models-dev"
import { Npm } from "@shannon/util/npm"
import { Plugin } from "@shannon/core/plugin"
import { PluginHooks } from "@shannon/core/plugin/hooks"
import { ProviderRefresh } from "@shannon/core/plugin/provider/refresh"
import { Provider } from "@shannon/core/provider"
import { PushList } from "@shannon/core/push/list"
import { PushSender } from "@shannon/core/push/sender"
import { Session } from "@shannon/core/session"
import { SessionInbox } from "@shannon/core/session/inbox"
import { SessionRunnerModel } from "@shannon/core/session/runner/model"
import { SharedCache } from "@shannon/core/shared-cache"
import { InstructionEntry } from "@shannon/core/session/instruction-entry"
import { PersistentPty } from "@shannon/core/persistent-pty"
import { LocationServiceMap } from "@shannon/core/location-service-map"
import { AppNodeBuilder } from "@shannon/core/effect/app-node-builder"
import { Permission } from "@shannon/core/permission"
import { Reference } from "@shannon/core/reference"
import { Rpc } from "@shannon/core/rpc"
import { Skill } from "@shannon/core/skill"
import { SkillDiscovery } from "@shannon/core/skill/discovery"
import { Watcher } from "@shannon/core/filesystem/watcher"
import { Tool } from "@shannon/core/tool"
import { Vcs } from "@shannon/core/vcs"
import { VideoGeneration } from "@shannon/core/video-generation"
import { WebSearch } from "@shannon/core/websearch"
import { Worktree } from "@shannon/core/worktree"
import { WorktreeStrategies } from "@shannon/core/worktree/strategies"
import { Effect, Layer } from "effect"
import { tempLocationLayer } from "../fixture/location"
import { emptyMcpLayer } from "../fixture/mcp"
import { offlineModels } from "../fixture/models"

const npmLayer = Layer.succeed(
  Npm.Service,
  Npm.Service.of({
    add: (name) => Effect.succeed({ directory: "", name }),
    resolve: (name) => Effect.succeed({ directory: "", name }),
    check: () => Effect.succeed(false),
    update: (name) => Effect.succeed({ directory: "", name }),
    follows: () => Effect.succeed(false),
    reject: () => Effect.succeed(false),
    which: () => Effect.undefined,
  }),
)

const generateLayer = Layer.succeed(
  Generate.Service,
  Generate.Service.of({
    text: () => Effect.succeed(""),
    speech: () => Effect.die("unused"),
    image: () => Effect.die("unused"),
    decisions: () => Effect.die("unused"),
    transcription: () => Effect.die("unused"),
    video: {
      start: () => Effect.die("unused"),
      status: () => Effect.die("unused"),
      result: () => Effect.die("unused"),
      cancel: () => Effect.die("unused"),
    },
  }),
)

const configLayer = Config.testLayer()

const permissionLayer = Layer.succeed(
  Permission.Service,
  Permission.Service.of({
    close: Effect.void,
    ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" }),
    assert: () => Effect.void,
    assertNotDenied: () => Effect.void,
    allows: () => Effect.succeed(false),
    reply: () => Effect.void,
    get: () => Effect.succeed(undefined),
    forSession: () => Effect.succeed([]),
    list: () => Effect.succeed([]),
    nested: () => Effect.void,
  }),
)

export const makePluginTestLayer = (
  permission = permissionLayer,
  generate = generateLayer,
  replacements: LayerNode.Replacements = [],
) =>
  AppNodeBuilder.build(
    LayerNode.group([
      App.node,
      AppProcess.node,
      FileSystem.node,
      FSUtil.node,
      Location.node,
      Npm.node,
      Credential.node,
      Config.node,
      Flag.node,
      Database.node,
      Environment.node,
      FileAccess.node,
      Global.node,
      Bus.node,
      Form.node,
      Generate.node,
      LayerNodePlatform.httpClient,
      aiHttpClient,
      Plugin.node,
      ProviderRefresh.node,
      Agent.node,
      Artifact.node,
      AISDK.node,
      Automation.node,
      BlobStore.node,
      Provider.node,
      Model.node,
      ModelsDev.node,
      Command.node,
      InstructionDiscovery.node,
      Identity.node,
      Integration.node,
      Job.node,
      KV.node,
      Machines.node,
      Mcp.node,
      SessionInbox.node,
      Session.node,
      SessionRunnerModel.node,
      SharedCache.node,
      InstructionEntry.node,
      PersistentPty.node,
      LocationServiceMap.node,
      Permission.node,
      PluginHooks.node,
      PushList.node,
      PushSender.node,
      Reference.node,
      Rpc.node,
      Skill.node,
      SkillDiscovery.node,
      Tool.node,
      Vcs.node,
      VideoGeneration.node,
      Watcher.node,
      WebSearch.node,
      Worktree.node,
      WorktreeStrategies.node,
    ]),
    [
      Location.node.replace(tempLocationLayer),
      Npm.node.replace(npmLayer),
      Config.node.replace(configLayer),
      Mcp.node.replace(emptyMcpLayer),
      Generate.node.replace(generate),
      Permission.node.replace(permission),
      offlineModels,
      ...replacements,
    ],
  ).pipe(Layer.provideMerge(configLayer))

export const PluginTestLayer = makePluginTestLayer()
