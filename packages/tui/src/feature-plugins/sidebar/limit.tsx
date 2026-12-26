import { Plugin } from "@shannon/plugin/tui"
import { Show } from "solid-js"
import { useUsageLimits } from "../../component/usage"
import { formatDollars } from "../../util/usage-limits"

/** The credit left on the account; hidden until it is loaded. */
export function SidebarLimit(props: { context: Plugin.Context }) {
  const theme = props.context.theme
  const limits = useUsageLimits()
  return (
    <Show when={limits.info()?.account}>
      {(account) => (
        <box>
          <text fg={theme.text.base}>
            <b>Credit</b>
          </text>
          <Show when={account().gpuPlan}>
            {(plan) => (
              <text fg={plan().left <= 0 ? theme.text.feedback.error.base : theme.text.muted}>
                {formatDollars(plan().left)} of {formatDollars(plan().dailyCredit)} left today
              </text>
            )}
          </Show>
          <text fg={account().credit <= 0 && !account().gpuPlan ? theme.text.feedback.error.base : theme.text.muted}>
            {formatDollars(account().credit)} {account().gpuPlan ? "balance" : "left"}
          </text>
        </box>
      )}
    </Show>
  )
}

export default Plugin.define({
  id: "shannon.sidebar.limit",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: () => <SidebarLimit context={context} />,
    })
  },
})
