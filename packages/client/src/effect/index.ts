// TODO: Keep additional network capabilities inside Schema and Protocol as the client grows; /effect must never import
// Core or Server. Preserve these datatype exports so internal model reorganizations do not require caller migrations.
import type { Effect } from "effect"
import type { Shannon } from "./client.js"

export * from "./generated/index"
export { Shannon } from "./client.js"
export type {
  AgentApi,
  AppApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcClient,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export { Agent } from "@shannon/schema/agent"
export { Command } from "@shannon/schema/command"
export { Config } from "@shannon/schema/config"
export { Credential } from "@shannon/schema/credential"
export { Event } from "@shannon/schema/event"
export { EventLog } from "@shannon/schema/event-log"
export { FileSystem } from "@shannon/schema/filesystem"
export { Form } from "@shannon/schema/form"
export { Integration } from "@shannon/schema/integration"
export { Location } from "@shannon/schema/location"
export { Model } from "@shannon/schema/model"
export { Permission } from "@shannon/schema/permission"
export { PermissionSaved } from "@shannon/schema/permission-saved"
export { Project } from "@shannon/schema/project"
export { Worktree } from "@shannon/schema/worktree"
export { Vcs } from "@shannon/schema/vcs"
export { Provider } from "@shannon/schema/provider"
export { Pty } from "@shannon/schema/pty"
export { Question } from "@shannon/schema/question"
export { Reference } from "@shannon/schema/reference"
export { WebSearch } from "@shannon/schema/websearch"
export { AbsolutePath, RelativePath } from "@shannon/schema/schema"
export { Session } from "@shannon/schema/session"
export { SessionInbox } from "@shannon/schema/session-inbox"
export { SessionMessage } from "@shannon/schema/session-message"
export { Skill } from "@shannon/schema/skill"
export { Prompt } from "@shannon/schema/prompt"
export { PromptInput } from "@shannon/schema/prompt-input"
export type { ShannonEvent } from "@shannon/protocol/groups/event"
export type ShannonClient = Effect.Success<ReturnType<typeof Shannon.make>>
