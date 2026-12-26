# Contributing

Bug reports, focused fixes and better texts are welcome. By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).

## Set up

You need [Bun](https://bun.sh) 1.4 and Git.

```bash
git clone https://github.com/Shannon-Tool/shannon-cli.git
cd shannon-cli
bun install
bun run dev
```

`SHANNON_URL` points the program at another server, `SHANNON_API_KEY` signs it in.

## Where things are

| Folder                                                    | What it holds                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| `packages/cli`                                            | The `shannon` command, the updater, the builds, the npm package   |
| `packages/tui`                                            | The terminal screens                                              |
| `packages/core`                                           | Sessions, tools, permissions, settings, the connection to SHANNON |
| `packages/server`, `packages/protocol`, `packages/client` | The local server and its API                                      |
| `packages/ai`                                             | Requests to language models                                       |
| `packages/schema`, `packages/util`, `packages/theme`      | Shared types, helpers and colours                                 |
| `packages/plugin`, `packages/plugin-browser`              | The plugin interface and the browser tool                         |

`packages/core/src/plugin/provider/shannon.ts` is where sign-in, the model list and prices come from.

## Before a pull request

1. Open an issue first for anything bigger than a small fix.
2. Add a test that fails without your change.
3. Run the checks:

```bash
bun run typecheck
bun run lint
(cd packages/core && bun test)     # and in every other package you touched
```

After a change to the server's API, run `bun run generate` in `packages/client`. Never put keys or private data in code, tests or issues.
