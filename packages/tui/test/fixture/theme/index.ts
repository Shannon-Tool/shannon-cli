import { parseThemeDocument, type ModeDefinition, type ThemeDocument } from "@shannon/theme/tui"
import type { ThemeV1Json } from "../../../src/theme"
import classic from "./classic.json" with { type: "json" }
import clear from "./v1-clear.json" with { type: "json" }

/** A theme the program doesn't ship, so tests of the theme engine don't follow the look of ours. */
export function getClassicTheme() {
  return parseThemeDocument(classic, "classic") as ThemeDocument & {
    readonly light: ModeDefinition
    readonly dark: ModeDefinition
  }
}

/** A theme in the old format whose panels are see-through. */
export const clearTheme = clear as ThemeV1Json
