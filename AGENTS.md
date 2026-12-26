# Working on SHANNON CLI

- Use Bun 1.4. Run tests inside a package (`cd packages/core && bun test`), not from the root.
- Check with `bun run typecheck` and `bun run lint`. Format with Prettier: no semicolons, 120 columns.
- `packages/core` must not import from `packages/tui` or `packages/cli`. Schema comes first, then core and protocol, then server.
- Never edit generated files. After a change to the server's API run `bun run generate` in `packages/client`; after a change to the providers in `packages/ai` run `bun run --cwd packages/core script/provider-packages.ts`.
- Database changes are new migrations in `packages/core/src/database/migration`. Never edit an existing one.
- Pick theme colours by their role, not by how they look today, and check a dark and a light theme.
- The model list, prices and limits always come from the server. Don't write model names into the code.
- Keep tests offline.
