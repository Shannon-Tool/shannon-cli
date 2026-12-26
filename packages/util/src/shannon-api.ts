export * as ShannonApi from "./shannon-api.js"

/** Where SHANNON is reached: the API every request goes to, and the site a person opens. `SHANNON_URL` points both at another server. */
declare const SHANNON_DEFAULT_URL: string
const built = typeof SHANNON_DEFAULT_URL === "string" ? SHANNON_DEFAULT_URL : ""
const override = (process.env.SHANNON_URL || built).trim().replace(/\/+$/, "")
export const server = override || "https://api.shannon-ai.com"
export const site = override || "https://shannon-ai.com"

/** The integration and provider ID. */
export const id = "shannon"
/** The model a new user starts on, and the one that writes session titles. The model list itself always comes from the server. */
export const defaultModel = "shannon-coder-1"
export const smallModel = "shannon-1.6-lite"

export const topUpURL = `${site}/tokens`
export const keysURL = `${site}/docs/console`
