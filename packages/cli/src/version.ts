import { Option, Schema } from "effect"

declare const SHANNON_VERSION: string
declare const SHANNON_CHANNEL: string
declare const SHANNON_ARTIFACT: string
declare const SHANNON_RELEASE_HIGHLIGHTS: string

const version = typeof SHANNON_VERSION === "string" ? SHANNON_VERSION : "local"
const channel = typeof SHANNON_CHANNEL === "string" ? SHANNON_CHANNEL : "local"
const artifact = typeof SHANNON_ARTIFACT === "string" ? SHANNON_ARTIFACT : "cli"
// Stable release builds embed the release notes' Highlights; every other build has none.
const highlights =
  typeof SHANNON_RELEASE_HIGHLIGHTS === "string"
    ? Option.getOrElse(
        Schema.decodeUnknownOption(
          Schema.fromJsonString(Schema.Array(Schema.Struct({ title: Schema.String, body: Schema.String }))),
        )(SHANNON_RELEASE_HIGHLIGHTS),
        () => [],
      )
    : []

export {
  version as SHANNON_VERSION,
  channel as SHANNON_CHANNEL,
  artifact as SHANNON_ARTIFACT,
  highlights as SHANNON_HIGHLIGHTS,
}
export const SHANNON_LOCAL = channel === "local"
