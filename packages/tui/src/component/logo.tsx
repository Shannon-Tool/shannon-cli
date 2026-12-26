import { RGBA, TextAttributes } from "@opentui/core"
import { For, onMount, Show, type JSX } from "solid-js"
import { useTerminalDimensions } from "../util/terminal-dimensions"
import { useTheme } from "../context/theme"
import { tint } from "../theme/color"
import { crimson, go, logo } from "../logo"
import { useConfig } from "../config"
import { createAnimatable, tween } from "../ui/animation"
import type { LogoSize } from "./logo-renderable"
import "./logo-renderable"

// The letters light up once per start, not on every return to the start screen.
let lit = false

/** The SHANNON logo: the site's moving picture where there is room for it, over the wordmark. */
export function Logo(props: { animated?: boolean }) {
  const red = RGBA.fromHex(crimson)
  const theme = useTheme()
  const dimensions = useTerminalDimensions()
  const config = useConfig().data
  const animated = () => props.animated === true && (config.animations ?? true)
  const sweep = createAnimatable(
    { value: animated() && !lit ? 0 : 1 },
    { enabled: animated, transition: tween({ duration: 0.8 }) },
  )
  onMount(() => {
    lit = true
    sweep.animate({ value: 1 })
  })
  const columns = logo.left[0]!.length + 1 + logo.right[0]!.length
  // Each column fades in as the light passes it, a few columns wide.
  const alpha = (column: number) => Math.min(1, Math.max(0.15, (sweep.value().value * (columns + 10) - column) / 10))
  const picture = (): LogoSize | undefined => {
    if (dimensions().height >= 32 && dimensions().width >= 96) return "large"
    if (dimensions().height >= 24 && dimensions().width >= 60) return "small"
  }

  const line = (text: string, color: RGBA, offset = 0): JSX.Element => (
    <text selectable={false} wrapMode="none">
      <For each={Array.from(text)}>
        {(char, index) => (
          <span
            style={{ fg: tint(theme.background.base, color, alpha(offset + index())), attributes: TextAttributes.BOLD }}
          >
            {char}
          </span>
        )}
      </For>
    </text>
  )

  return (
    <Show when={dimensions().height >= 12}>
      <box alignItems="center">
        <Show when={picture()} keyed>
          {(size) => <logo_picture size={size} background={theme.background.base} animated={animated()} />}
        </Show>
        <Show
          when={dimensions().width >= 50}
          fallback={<For each={go.left.slice(1)}>{(left, row) => line(left + " " + go.right[row() + 1]!, red)}</For>}
        >
          <For each={logo.left.slice(picture() ? 0 : 1)}>
            {(left, row) => (
              <box flexDirection="row" gap={1}>
                {line(left, red)}
                {line(logo.right.slice(picture() ? 0 : 1)[row()]!, theme.text.base, left.length + 1)}
              </box>
            )}
          </For>
        </Show>
      </box>
    </Show>
  )
}
