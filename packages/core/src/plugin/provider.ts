import type { PluginInternal } from "./internal.js"
import { ShannonPlugin } from "./provider/shannon.js"

// SHANNON is the only provider.
export const ProviderPlugins: PluginInternal.InternalPlugin[] = [ShannonPlugin]
