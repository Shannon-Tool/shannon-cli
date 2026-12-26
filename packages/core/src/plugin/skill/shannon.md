# SHANNON

This is an index of core SHANNON concepts. SHANNON is a terminal coding agent by
shannon-ai.com. Its models come from the SHANNON platform; the list is always
fetched, so read it with `shannon models` instead of guessing. Help for users is
at <https://shannon-ai.com/docs/cli>.

## CLI

Terminal and TUI preferences (`run`, `mini`, themes, input, sessions, tabs,
diffs, alerts, keybindings, terminal plugins, debugging) live in global
`~/.config/shannon/cli.json` (or `$XDG_CONFIG_HOME/shannon/cli.json`).
There is no project-local CLI config. `SHANNON_CLI_CONFIG_CONTENT` merges
inline JSON over it. Most settings are also under `Ctrl+P` → **Open settings**.

- CLI settings: terminal-only settings;
  do not put these in `shannon.json(c)`.
- Keybinds: configured under
  `keybinds` in `cli.json` (`keybinds.leader` for the leader key,
  `leader.timeout` for timing; values can be a string, string array, or object
  with `preventDefault`; disable with `"none"` or `false`). Never guess
  command IDs, defaults, or key syntax.

## SHANNON configuration

Server and project configuration uses JSON or JSONC with the published schema:

```jsonc
{
  "model": "shannon/shannon-coder-1",
}
```

Global config lives at `~/.config/shannon/shannon.json(c)`. Project config
lives in any directory as `shannon.json(c)` or `.shannon/shannon.json(c)`.
Discovery walks from the filesystem root down to the current Location directory,
merging direct `shannon.json(c)` files first, then `.shannon/shannon.json(c)`
files — so any `.shannon` config overrides any direct config, and both
override global config.

Common fields: `model`, `default_agent`, `permissions`, `agents`,
`commands`, `plugins`, `providers`, `mcp`, `skills`, `instructions`,
`references`, `formatter`, `lsp`.

Config changes apply live without a restart; SHANNON watches config files and
reloads agents, commands, skills, MCP servers, and plugins on save (and the TUI
watches `cli.json`). Use `/reload` to force a full reload. Don't tell the
user to restart SHANNON after editing config.

Preserve unrelated settings when editing, never guess field shapes, and keep
`$schema` in examples without fetching it as a V2 reference.

## MCP servers

Configured under `mcp.servers`. Prefer the CLI so unrelated config is
preserved; pass `--global` unless the user wants project-local config:

```sh
shannon mcp add <name> --global --url <remote-url>
shannon mcp list
```

Remote servers use OAuth by default. If `mcp list` shows a server needs auth,
tell the user to run `/mcps`, select it, and sign in. Do not run
`shannon mcp auth` through the shell tool (its interactive auth link can be
hidden). Report the server as awaiting sign-in until status confirms connected.

Do not ask for or store an API key when OAuth is supported. For header-based
auth, use `{env:MCP_API_KEY}` instead of inline secrets.


## Plugins

Covers hooks, transforms, tools, plugin context, and package entrypoints. Also
see CLI plugins for TUI
extensions and RPC for custom
methods and events shared across plugins or clients.

## Service

Clients such as the TUI connect to a shared background service that owns
sessions, config, plugins, permissions, and tool execution. It starts
automatically; only restart it if stuck or unhealthy, not for config changes:

```sh
shannon service restart
shannon service status
```

## API

The server exposes an HTTP API described at `/openapi.json` (and published at
the running server's `/openapi.json`).

Use your built-in tools first (including `tools.shannon.*` and other Code Mode
namespaces in `search(...)`). Only fall back to `shannon api` for things they
do not cover; it handles service discovery and auth and accepts either
`<method> <path>` or an OpenAPI operation ID:

```sh
shannon api get /api/info
shannon api post /api/example --data '{"key":"value"}'
shannon api get /api/example --header 'X-Example:value'
```

Request bodies default to `Content-Type: application/json`. When connected to
an explicit server, reuse its configured server and auth context.

## Client

`@shannon/client` is the generated TypeScript HTTP client. The default
entrypoint exposes Promise-based resource clients and async iterables for
streams; `@shannon/client/effect` exposes typed Effects, Streams, decoded
schemas, and a `Service` API for managing the local background service from
Node.

## SDK

Embeds SHANNON in-process without an HTTP listener. See the
Effect SDK and
Cloudflare Durable Objects SDK
guides.

## Troubleshooting

First determine whether the problem is in the client, shared server, or one
project:

- Check `shannon service status` and `shannon api get /api/info`.
- Run `shannon --standalone` (private server) to isolate shared-service issues.
- Inspect `~/.local/share/shannon/log/shannon.log` (`role=cli` for client
  startup, `role=server` for sessions, providers, plugins, permissions, tools).
- Reproduce once with `SHANNON_LOG_LEVEL=DEBUG` when normal logs aren't enough.
- Do not delete or edit the database, service registration, or service config
  while diagnosing; back up persistent data before inspecting externally.
- Redact API keys, auth headers, prompts, file contents, and other sensitive
  data before sharing diagnostics.
