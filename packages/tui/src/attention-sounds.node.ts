import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const resolve = (name: string) => {
  const key = `@shannon/ui/audio/${name}`
  return process.env.SHANNON_NODE_ASSETS_DIR
    ? path.join(process.env.SHANNON_NODE_ASSETS_DIR, key)
    : require.resolve(key)
}

export const defaultSoundPath = resolve("shannon-done.wav")
export const questionSoundPath = resolve("shannon-question.wav")
export const permissionSoundPath = resolve("shannon-permission.wav")
export const errorSoundPath = resolve("shannon-error.wav")
export const subagentDoneSoundPath = resolve("shannon-subagent.wav")
