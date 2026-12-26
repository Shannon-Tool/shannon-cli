import type { ModelInfo, SessionMessageAssistant } from "@shannon/client"
import { ShannonApi } from "@shannon/util/shannon-api"
import { TextAttributes } from "@opentui/core"
import { createEffect, createMemo, For, Match, onCleanup, onMount, Show, Switch } from "solid-js"
import { useData } from "../context/data"
import { Keymap } from "../context/keymap"
import { useLocal } from "../context/local"
import { useLocation } from "../context/location"
import { useTheme } from "../context/theme"
import { Frame } from "../ui/border"
import { Link } from "../ui/link"
import { DialogHeader, DialogLayout, useDialog } from "../ui/dialog"
import { useToast } from "../ui/toast"
import {
  formatDollars,
  formatReset,
  limitScope,
  modelUsage,
  servedByConsole,
  usageLevel,
  type ModelUsage,
} from "../util/usage-limits"
import {
  formatSpend,
  formatTasksLeft,
  formatTimeLeft,
  formatUtcTime,
  modelFunds,
  outOfFunds,
} from "../util/model-funds"
import { usePace } from "./use-pace"

/**
 * The usage limits on this location's models. Limits load once; `refresh` reloads them, since spend moves
 * with every request, and keeps showing the ones already loaded meanwhile.
 */
export function useUsageLimits() {
  const data = useData()
  const location = useLocation()
  const ref = () => location.ref ?? data.location.default()
  const providers = createMemo(() => new Map((data.location.provider.list(ref()) ?? []).map((item) => [item.id, item])))
  const info = () => data.location.usage.limits(ref())
  const usage = (model: ModelInfo) => {
    const value = info()
    return value ? modelUsage(value, model, providers().get(model.providerID)) : undefined
  }
  return {
    /** Undefined until loaded, and null when the location isn't signed in. */
    info,
    load: (refresh = false) => {
      if (refresh) data.location.usage.invalidate(ref())
      void data.location.usage.sync(ref()).catch(() => undefined)
    },
    models: () => data.location.model.list(ref()) ?? [],
    usage,
    served: (providerID: string) => servedByConsole(providers().get(providerID)),
    /** A paid model without any limit on it. */
    unlimited: (model: ModelInfo) =>
      Boolean(info()) &&
      servedByConsole(providers().get(model.providerID)) &&
      !model.cost.every((cost) => cost.input === 0) &&
      usage(model) === undefined,
  }
}

/** How a model's limits read where they are short on space: nothing while there's plenty left. */
export function limitLabel(usage: ModelUsage | undefined, model: ModelInfo) {
  if (!usage) return undefined
  const level = usageLevel(usage, model)
  if (level === "plenty") return undefined
  if (level === "reached") return { text: "Limit reached", danger: true }
  return { text: `${formatDollars(usage.left)} left`, danger: level === "out" }
}

function formatDay(at: number) {
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/** `/usage`: the account's plan, credit and use today. */
export function DialogUsage() {
  const limits = useUsageLimits()
  const theme = useTheme().surface("dialog")
  const local = useLocal()
  const pace = usePace()
  const dialog = useDialog()
  onMount(() => {
    dialog.setFit(true)
    limits.load(true)
    pace.load(true)
  })
  const model = () => {
    const selected = local.model.current()
    return limits.models().find((item) => item.providerID === selected?.providerID && item.id === selected?.modelID)
  }
  const funds = () => {
    const item = model()
    return item && modelFunds(item, limits.info()?.account, pace.info())
  }
  const row = (label: string, value: string, danger = false) => (
    <box flexDirection="row">
      <text fg={theme.text.muted} flexShrink={0}>
        {label.padEnd(16)}
      </text>
      <text fg={danger ? theme.text.feedback.error.base : theme.text.base}>{value}</text>
    </box>
  )
  return (
    <DialogLayout header={<DialogHeader title="Usage" />}>
      <Switch>
        <Match when={limits.info()?.account}>
          {(account) => (
            <box gap={1}>
              <box>
                <Show when={account().email}>{(email) => row("Account", email())}</Show>
                {row("Plan", account().plan)}
                <Show when={account().gpuPlan}>
                  {(plan) => (
                    <>
                      {row(
                        "GPU plan",
                        `${plan().name}${plan().trial ? " trial" : ""}, until ${formatDay(plan().endsAt)}`,
                      )}
                      {row(
                        "Daily credit",
                        `${formatDollars(plan().left)} of ${formatDollars(plan().dailyCredit)} left, resets ${formatUtcTime(plan().resetsAt)}`,
                        plan().left <= 0,
                      )}
                    </>
                  )}
                </Show>
                {row("Credit left", formatDollars(account().credit), account().credit <= 0)}
                <Show when={account().starter}>{(starter) => row("Starter credit", formatDollars(starter()))}</Show>
                {row("Used today", formatDollars(account().usedToday))}
              </box>
              <Show when={funds()?.left ? funds() : undefined}>
                {(item) => (
                  <box>
                    {row(
                      "Left to do",
                      outOfFunds(item())
                        ? `nothing on ${model()?.name}`
                        : `${formatTasksLeft(item())} or ${formatTimeLeft(item())} of work on ${model()?.name}`,
                      outOfFunds(item()),
                    )}
                    <text fg={theme.text.muted} wrapMode="word">
                      {formatSpend(item(), pace.info())}
                    </text>
                  </box>
                )}
              </Show>
              <box>
                <text fg={theme.text.muted}>Top up or see details:</text>
                <Link href={account().topUpURL} fg={theme.text.base} />
              </box>
            </box>
          )}
        </Match>
        <Match when={limits.info() === null}>
          <text fg={theme.text.muted} wrapMode="word">
            Sign in with /connect to see your plan and credit.
          </text>
        </Match>
        <Match when={true}>
          <text fg={theme.text.muted}>Loading…</text>
        </Match>
      </Switch>
    </DialogLayout>
  )
}

/** Every limit on one model, the one setting what's left marked. */
export function DialogUsageModel(props: { model: ModelInfo }) {
  const limits = useUsageLimits()
  const theme = useTheme().surface("dialog")
  const usage = () => limits.usage(props.model)
  const short = () => {
    const value = usage()
    if (!value) return false
    const level = usageLevel(value, props.model)
    return level === "out" || level === "reached"
  }
  const workspace = () => limits.info()?.workspace.name

  return (
    <DialogLayout
      header={
        <DialogHeader
          titleView={
            <text fg={theme.text.base}>
              <span style={{ fg: theme.text.muted }}>Usage › </span>
              {props.model.name}
            </text>
          }
        />
      }
    >
      <Show when={usage()} fallback={<text fg={theme.text.muted}>No limits apply to {props.model.name}.</text>}>
        {(value) => (
          <box gap={1}>
            <box>
              <text fg={short() ? theme.text.feedback.error.base : theme.text.base} attributes={TextAttributes.BOLD}>
                {formatDollars(value().left)} remaining
              </text>
              <text fg={theme.text.muted}>Resets {formatReset(value().resetsAt)}</text>
            </box>
            <box>
              <text fg={theme.text.muted}>Limits</text>
              <For each={value().limits}>
                {(item, index) => (
                  <box>
                    <text fg={theme.text.base}>
                      <span
                        style={{
                          fg:
                            index() > 0
                              ? theme.text.muted
                              : value().reached
                                ? theme.text.feedback.error.base
                                : theme.text.feedback.warning.base,
                        }}
                      >
                        {index() === 0 ? "•" : "-"}{" "}
                      </span>
                      {formatDollars(item.spent)} used of {formatDollars(item.budget.limit)}
                    </text>
                    <box paddingLeft={2}>
                      <text fg={theme.text.muted} wrapMode="word">
                        {limitScope(item.budget, workspace())}
                      </text>
                    </box>
                  </box>
                )}
              </For>
            </box>
          </box>
        )}
      </Show>
    </DialogLayout>
  )
}

// Each warning shows once per model while Shannon runs, however many sessions use the model.
const warned = new Set<string>()

/** Reloads limits as the session's turns end, and warns once as the selected model runs low and once at its limit. */
export function useUsageAlerts(sessionID: () => string) {
  const data = useData()
  const local = useLocal()
  const toast = useToast()
  const keymap = Keymap.use()
  const limits = useUsageLimits()
  const pace = usePace()
  onCleanup(
    data.on("session.execution.succeeded", (event) => {
      if (event.data.sessionID !== sessionID() || !limits.info()) return
      limits.load(true)
      pace.load(true)
    }),
  )
  createEffect(() => {
    const selected = local.model.current()
    const model = limits
      .models()
      .find((item) => item.providerID === selected?.providerID && item.id === selected?.modelID)
    const usage = model && limits.usage(model)
    if (!model || !usage) return
    const level = usageLevel(usage, model)
    if (level === "plenty") return
    const key = `${model.providerID}/${model.id}:${level === "reached" ? "reached" : "low"}`
    if (warned.has(key)) return
    warned.add(key)
    if (level === "reached") {
      toast.show({
        title: `${model.name} limit reached`,
        message: `Resets ${formatReset(usage.resetsAt)}`,
        variant: "error",
        action: { label: "Switch model", run: () => keymap.dispatch("model.list") },
      })
      return
    }
    toast.show({
      title: `Running low on ${model.name}`,
      message: `${formatDollars(usage.left)} left · resets ${formatReset(usage.resetsAt)}`,
      variant: "warning",
      action: { label: "View usage", run: () => keymap.dispatch("usage.show") },
    })
  })
}

/** Why a turn stopped for lack of credit, and where to add some; nothing for other errors. */
export function useLimitNotice(message: () => SessionMessageAssistant) {
  const limits = useUsageLimits()
  return createMemo(() => {
    const value = message()
    const error = value.error
    if (!error || value.model.providerID !== ShannonApi.id) return
    if (error.type !== "provider.quota" && error.status !== 402) return
    return {
      title: "Out of credit",
      body: error.message || "There is not enough credit for this request.",
      links: [{ label: "Top up:", href: limits.info()?.account?.topUpURL ?? ShannonApi.topUpURL }],
    }
  })
}

export function UsageLimitNotice(props: {
  notice: {
    title: string
    body: string
    links: ReadonlyArray<{ label: string; href: string }>
  }
}) {
  const theme = useTheme()
  return (
    <box marginLeft={2} {...Frame} borderColor={theme.border.base} paddingLeft={1} paddingRight={1}>
      <text fg={theme.text.base}>{props.notice.title}</text>
      <text fg={theme.text.muted} wrapMode="word">
        {props.notice.body}
      </text>
      <Show when={props.notice.links.length > 0}>
        <box paddingTop={1}>
          <For each={props.notice.links}>
            {(link, index) => (
              <box paddingTop={index() > 0 ? 1 : 0}>
                <text fg={theme.text.muted} wrapMode="word">
                  {link.label}
                </text>
                <Link href={link.href} fg={theme.text.base} />
              </box>
            )}
          </For>
        </box>
      </Show>
    </box>
  )
}
