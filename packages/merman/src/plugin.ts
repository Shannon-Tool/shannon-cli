import { Plugin } from "@shannon/plugin/tui"
import { createMermaidCodeBlockRenderer } from "./markdown.js"
import { resolveShannonDiagramPalette } from "./palette.js"

export default Plugin.define({
  id: "shannon.merman",
  setup(context) {
    context.markdown.registerCodeBlockRenderer(
      "mermaid",
      createMermaidCodeBlockRenderer(context.renderer, () => ({
        colors: resolveShannonDiagramPalette(context.theme, context.themeMode),
      })),
    )
  },
})
