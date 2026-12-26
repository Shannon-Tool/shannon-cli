import path from "node:path"
import { SHANNON_CHANNEL } from "./version"

export function databasePath(data: string) {
  const filename =
    process.env.SHANNON_DB ??
    (["latest", "dev", "beta", "next", "prod"].includes(SHANNON_CHANNEL) ||
    process.env.SHANNON_DISABLE_CHANNEL_DB === "1" ||
    process.env.SHANNON_DISABLE_CHANNEL_DB === "true"
      ? "shannon.db"
      : `shannon-${SHANNON_CHANNEL.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`)
  return filename === ":memory:" ? filename : path.resolve(data, filename)
}
