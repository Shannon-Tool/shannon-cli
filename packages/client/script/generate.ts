import { NodeFileSystem } from "@effect/platform-node"
import { compile, emitEffectImported, emitEffectShape, emitPromise, write } from "@shannon/httpapi-codegen"
import {
  ClientApi,
  clientNamespace,
  deprecatedClientPaths,
  effectOmitEndpoints,
  groupNames,
  promiseOmitEndpoints,
} from "@shannon/protocol/client"
import { Agent } from "@shannon/schema/agent"
import { Artifact } from "@shannon/schema/artifact"
import { Automation } from "@shannon/schema/automation"
import { BlobStore } from "@shannon/schema/blob-store"
import { Command } from "@shannon/schema/command"
import { Config } from "@shannon/schema/config"
import { Credential } from "@shannon/schema/credential"
import { Event } from "@shannon/schema/event"
import { EventLog } from "@shannon/schema/event-log"
import { FileDiff } from "@shannon/schema/file-diff"
import { FileSystem } from "@shannon/schema/filesystem"
import { Form } from "@shannon/schema/form"
import { Generate } from "@shannon/schema/generate"
import { Instruction } from "@shannon/schema/instruction"
import { InstructionEntry } from "@shannon/schema/instruction-entry"
import { Integration } from "@shannon/schema/integration"
import { Job } from "@shannon/schema/job"
import { Location } from "@shannon/schema/location"
import { Mcp } from "@shannon/schema/mcp"
import { Model } from "@shannon/schema/model"
import { Money } from "@shannon/schema/money"
import { Permission } from "@shannon/schema/permission"
import { PermissionSaved } from "@shannon/schema/permission-saved"
import { Plugin } from "@shannon/schema/plugin"
import { Project } from "@shannon/schema/project"
import { Worktree } from "@shannon/schema/worktree"
import { AgentAttachment, FileAttachment, Prompt, PromptMention } from "@shannon/schema/prompt"
import { PromptInput } from "@shannon/schema/prompt-input"
import { Provider } from "@shannon/schema/provider"
import { Pty } from "@shannon/schema/pty"
import { Push } from "@shannon/schema/push"
import { PtyTicket } from "@shannon/schema/pty-ticket"
import { Question } from "@shannon/schema/question"
import { Reference } from "@shannon/schema/reference"
import { AbsolutePath, RelativePath } from "@shannon/schema/schema"
import { Session } from "@shannon/schema/session"
import { SessionAsset } from "@shannon/schema/session-asset"
import { SessionContextUsage } from "@shannon/schema/session-context-usage"
import { SessionMessage } from "@shannon/schema/session-message"
import { SessionInbox } from "@shannon/schema/session-inbox"
import { Shell } from "@shannon/schema/shell"
import { Skill } from "@shannon/schema/skill"
import { Snapshot } from "@shannon/schema/snapshot"
import { UsageLimits } from "@shannon/schema/usage-limits"
import { Vcs } from "@shannon/schema/vcs"
import { WebSearch } from "@shannon/schema/websearch"
import { Workspace } from "@shannon/schema/workspace"
import { Effect, Schema } from "effect"
import { fileURLToPath } from "url"

const promiseContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: promiseOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: effectOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectTypeReferences = [
  ...namespaceTypes("Agent", "@shannon/schema/agent", Agent),
  ...namespaceTypes("Artifact", "@shannon/schema/artifact", Artifact),
  ...namespaceTypes("BlobStore", "@shannon/schema/blob-store", BlobStore),
  ...namespaceTypes("Automation", "@shannon/schema/automation", Automation),
  ...namespaceTypes("Command", "@shannon/schema/command", Command),
  ...namespaceTypes("Config", "@shannon/schema/config", Config),
  ...namespaceTypes("Credential", "@shannon/schema/credential", Credential),
  ...namespaceTypes("Event", "@shannon/schema/event", Event),
  ...namespaceTypes("EventLog", "@shannon/schema/event-log", EventLog),
  ...namespaceTypes("FileDiff", "@shannon/schema/file-diff", FileDiff),
  ...namespaceTypes("FileSystem", "@shannon/schema/filesystem", FileSystem),
  ...namespaceTypes("Form", "@shannon/schema/form", Form),
  ...namespaceTypes("Generate", "@shannon/schema/generate", Generate),
  ...namespaceTypes("Instruction", "@shannon/schema/instruction", Instruction),
  ...namespaceTypes("InstructionEntry", "@shannon/schema/instruction-entry", InstructionEntry),
  ...namespaceTypes("Integration", "@shannon/schema/integration", Integration),
  ...namespaceTypes("Job", "@shannon/schema/job", Job),
  typeReference("Location.PublicRef", "@shannon/schema/location", Location.PublicRef),
  typeReference("Location.PublicInfo", "@shannon/schema/location", Location.PublicInfo),
  ...namespaceTypes("Mcp", "@shannon/schema/mcp", Mcp),
  ...namespaceTypes("Model", "@shannon/schema/model", Model),
  ...namespaceTypes("Money", "@shannon/schema/money", Money),
  ...namespaceTypes("Permission", "@shannon/schema/permission", Permission),
  ...namespaceTypes("PermissionSaved", "@shannon/schema/permission-saved", PermissionSaved),
  ...namespaceTypes("Plugin", "@shannon/schema/plugin", Plugin),
  ...namespaceTypes("Project", "@shannon/schema/project", Project),
  ...namespaceTypes("Worktree", "@shannon/schema/worktree", Worktree),
  ...namespaceTypes("PromptInput", "@shannon/schema/prompt-input", PromptInput),
  ...namespaceTypes("Provider", "@shannon/schema/provider", Provider),
  ...namespaceTypes("Pty", "@shannon/schema/pty", Pty),
  ...namespaceTypes("Push", "@shannon/schema/push", Push),
  ...namespaceTypes("PtyTicket", "@shannon/schema/pty-ticket", PtyTicket),
  ...namespaceTypes("Question", "@shannon/schema/question", Question),
  ...namespaceTypes("Reference", "@shannon/schema/reference", Reference),
  ...namespaceTypes("Session", "@shannon/schema/session", Session),
  ...namespaceTypes("SessionAsset", "@shannon/schema/session-asset", SessionAsset),
  ...namespaceTypes("SessionContextUsage", "@shannon/schema/session-context-usage", SessionContextUsage),
  ...namespaceTypes("SessionMessage", "@shannon/schema/session-message", SessionMessage),
  ...namespaceTypes("SessionInbox", "@shannon/schema/session-inbox", SessionInbox),
  ...namespaceTypes("Shell", "@shannon/schema/shell", Shell),
  ...namespaceTypes("Skill", "@shannon/schema/skill", Skill),
  ...namespaceTypes("Snapshot", "@shannon/schema/snapshot", Snapshot),
  ...namespaceTypes("UsageLimits", "@shannon/schema/usage-limits", UsageLimits),
  ...namespaceTypes("Vcs", "@shannon/schema/vcs", Vcs),
  ...namespaceTypes("WebSearch", "@shannon/schema/websearch", WebSearch),
  ...namespaceTypes("Workspace", "@shannon/schema/workspace", Workspace),
  typeReference("Prompt", "@shannon/schema/prompt", Prompt),
  typeReference("PromptMention", "@shannon/schema/prompt", PromptMention),
  typeReference("FileAttachment", "@shannon/schema/prompt", FileAttachment),
  typeReference("AgentAttachment", "@shannon/schema/prompt", AgentAttachment),
  typeReference("AbsolutePath", "@shannon/schema/schema", AbsolutePath),
  typeReference("RelativePath", "@shannon/schema/schema", RelativePath),
]

await Effect.runPromise(
  Effect.all(
    [
      write(
        emitPromise(promiseContract, {
          mutableOutputs: true,
        }),
        fileURLToPath(new URL("../src/promise/generated", import.meta.url)),
      ),
      write(
        emitEffectImported(effectContract, {
          module: "../../contract",
          api: "ClientApi",
          shapeModule: "../api/api.js",
        }),
        fileURLToPath(new URL("../src/effect/generated", import.meta.url)),
      ),
      write(
        emitEffectShape(effectContract, {
          typeReferences: effectTypeReferences,
          outputTypes: {
            "event.subscribe": {
              name: "ShannonEvent",
              import: 'import type { ShannonEvent } from "@shannon/protocol/groups/event"',
            },
          },
        }),
        fileURLToPath(new URL("../src/effect/api", import.meta.url)),
      ),
    ],
    { concurrency: 3, discard: true },
  ).pipe(Effect.provide(NodeFileSystem.layer)),
)

function namespaceTypes(namespace: string, module: string, values: object) {
  return Object.entries(values).flatMap(([name, schema]) =>
    Schema.isSchema(schema) ? [typeReference(`${namespace}.${name}`, module, schema)] : [],
  )
}

function typeReference(name: string, module: string, schema: Schema.Top) {
  return {
    schema,
    name,
    import: `import type { ${name.split(".")[0]} } from ${JSON.stringify(module)}`,
  }
}
