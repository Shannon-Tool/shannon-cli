import { ensurePluginRuntime, provides } from "@shannon/plugin/runtime"
import { Plugin, PluginContextProvider, usePlugin } from "@shannon/plugin/tui"
import { ensureRuntimePluginSupport } from "@opentui/solid/runtime-plugin-support/configure"

ensurePluginRuntime()
ensureRuntimePluginSupport({
  additional: {
    "@shannon/plugin/tui": { Plugin, PluginContextProvider, usePlugin },
  },
  preserve: provides,
})
