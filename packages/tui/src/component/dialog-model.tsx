import type { ModelInfo, UsageLimitsAccount } from "@shannon/client"
import { useRenderer } from "@opentui/solid"
import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js"
import { useLocal } from "../context/local"
import { DialogSelect } from "../ui/dialog-select"
import { DIALOG_LIST_INSET, useDialog } from "../ui/dialog"
import { DialogIntegration } from "./dialog-integration"
import { DialogVariant } from "./dialog-variant"
import * as fuzzysort from "fuzzysort"
import { useConnected } from "./use-connected"
import { useData } from "../context/data"
import { modelPreferenceKey } from "../model-preference"
import { useLocation } from "../context/location"
import { useNewDesigns } from "../config"
import { FavoriteMarker, isFreeModel, prioritizeFavorites, sortModelOptions } from "./model-options"
import { Spinner } from "./spinner"
import { useTheme } from "../context/theme"
import { Link } from "../ui/link"
import { useTerminalDimensions } from "../util/terminal-dimensions"
import {
  formatPrice,
  formatSpend,
  formatTasksLeft,
  formatTimeLeft,
  fundsSummary,
  modelFunds,
  outOfFunds,
  rate,
} from "../util/model-funds"
import { useUsageLimits } from "./usage"
import { usePace } from "./use-pace"
import type { Pace } from "../util/pace"

const signInDefaults = new Map([["google-ai-plan", { modelID: "gemini-helium", variant: "high" }]])

/** After a sign-in: selects the provider's recommended model, or lists the models the integration just connected. */
export function openAfterSignIn(
  local: ReturnType<typeof useLocal>,
  dialog: ReturnType<typeof useDialog>,
  integrationID?: string,
) {
  const preset = integrationID ? signInDefaults.get(integrationID) : undefined
  const model = integrationID && preset ? { providerID: integrationID, modelID: preset.modelID } : undefined
  if (!preset || !model || !local.model.available(model)) {
    dialog.replace(() => <DialogModel integrationID={integrationID} />)
    return
  }
  local.model.set(model, { recent: true })
  if (local.model.variant.list().includes(preset.variant)) local.model.variant.set(preset.variant)
  dialog.clear()
}

export function DialogModel(props: { integrationID?: string }) {
  const local = useLocal()
  const dialog = useDialog()

  function select(providerID: string, modelID: string) {
    local.model.set({ providerID, modelID }, { recent: true })
    const list = local.model.variant.list()
    const cur = local.model.variant.current()
    if (cur && list.includes(cur)) {
      dialog.clear()
      return
    }
    if (list.length > 0) {
      dialog.replace(() => <DialogVariant />)
      return
    }
    dialog.clear()
  }

  function connect() {
    dialog.replace(() => (
      <DialogIntegration onConnected={(integrationID) => openAfterSignIn(local, dialog, integrationID)} />
    ))
  }

  return <DialogConnectedModels integrationID={props.integrationID} onSelect={select} onConnect={connect} />
}

function DialogConnectedModels(props: {
  // Lists only the models of this integration's providers.
  integrationID?: string
  onSelect: (providerID: string, modelID: string) => void
  onConnect: () => void
}) {
  const local = useLocal()
  const newDesigns = useNewDesigns()
  const data = useData()
  const location = useLocation()
  const [query, setQuery] = createSignal("")
  // Under new designs, favoriting does not reorder the list until the dialog is reopened.
  const favoritesAtOpen = [...local.model.favorite()]
  const favoritePriority = new Set(favoritesAtOpen.map(modelPreferenceKey))
  const isFavorite = (value: { providerID: string; modelID: string } | undefined) =>
    value !== undefined &&
    local.model.favorite().some((item) => item.providerID === value.providerID && item.modelID === value.modelID)
  const connected = useConnected()
  const providers = createMemo(
    () => new Map((data.location.provider.list(location.ref) ?? []).map((item) => [item.id, item])),
  )
  const models = createMemo(() => data.location.model.list(location.ref) ?? [])

  const theme = useTheme().surface("dialog")
  const dialog = useDialog()
  const dimensions = useTerminalDimensions()
  onMount(() => {
    dialog.setSize("xlarge")
    dialog.setFit(true)
  })
  // Also asks the server for a fresh model list, so a new model or price is there when the list opens.
  const limits = useUsageLimits()
  const pace = usePace()
  onMount(() => {
    limits.load(true)
    pace.load(true)
  })
  const account = () => limits.info()?.account
  // Below this the price would push model names off the row; the selected model's line shows it instead.
  const wide = () => dimensions().width >= 90
  const funds = createMemo(() => new Map(models().map((model) => [model, modelFunds(model, account(), pace.info())])))
  const widths = createMemo(() => {
    const all = [...funds().values()].filter((item) => item !== undefined)
    return {
      price: Math.max(0, ...all.map((item) => (item.price ? formatPrice(item.price).length : 0))),
      tasks: Math.max(0, ...all.map((item) => formatTasksLeft(item).length)),
      time: Math.max(0, ...all.map((item) => formatTimeLeft(item).length)),
    }
  })
  // Prices and what is left line up as columns.
  const trailing = (model: ModelInfo, favorite: boolean) => {
    const item = funds().get(model)
    if (!item) {
      if (newDesigns()) return favorite ? <FavoriteMarker /> : undefined
      return isFreeModel(model) ? "Free" : undefined
    }
    return [
      favorite ? "*" : "",
      ...(wide() ? [(item.price ? formatPrice(item.price) : "").padStart(widths().price)] : []),
      ...(widths().tasks ? [formatTasksLeft(item).padStart(widths().tasks)] : []),
      ...(widths().time ? [formatTimeLeft(item).padStart(widths().time)] : []),
    ].join("  ")
  }
  const trailingColor = (model: ModelInfo) =>
    outOfFunds(funds().get(model)) ? theme.text.feedback.error.base : undefined
  const mark = (model: ModelInfo) => (funds().get(model)?.heavy ? "Heavy Duty" : undefined)
  const detail = (model: ModelInfo) => {
    if (!funds().get(model)) return undefined
    return () => <ModelFundsDetail model={model} account={account()} pace={pace.info()} price={!wide()} />
  }

  // Right after a sign-in, some providers are still discovering their models, such as a LiteLLM proxy's deployments,
  // so an empty list says it is loading for a while before saying it is empty. A gateway such as LiteLLM adds its
  // provider only once it has discovered them, so an integration still without one by then, such as a web search
  // key, lists every model instead.
  const renderer = useRenderer()
  const [discovering, setDiscovering] = createSignal(props.integrationID !== undefined)
  const [integrationID, setIntegrationID] = createSignal(props.integrationID)
  if (props.integrationID) {
    const id = props.integrationID
    const timer = renderer.clock.setTimeout(() => {
      setDiscovering(false)
      if (![...providers().values()].some((provider) => provider.integrationID === id || provider.id === id))
        setIntegrationID(undefined)
    }, 10_000)
    onCleanup(() => renderer.clock.clearTimeout(timer))
  }

  const showExtra = createMemo(() => connected() && !integrationID())

  // Built apart from the query so that typing reuses the same options and the list keeps its rows instead of
  // rebuilding one per model on every key.
  const modelOptions = createMemo(() =>
    sortModelOptions(
      models()
        .filter((model) => model.status !== "deprecated")
        .filter(
          (model) =>
            !integrationID() ||
            model.providerID === integrationID() ||
            providers().get(model.providerID)?.integrationID === integrationID(),
        )
        .map((model) => {
          const provider = providers().get(model.providerID)
          const value = { providerID: model.providerID, modelID: model.id }
          const favorite = isFavorite(value)
          return {
            value,
            providerID: model.providerID,
            providerName: provider?.name ?? model.providerID,
            title: model.name,
            releaseDate: model.time.released,
            description: mark(model) ?? (!newDesigns() && favorite ? "(Favorite)" : undefined),
            category: connected() ? (provider?.name ?? model.providerID) : undefined,
            footer: trailing(model, favorite),
            footerColor: trailingColor(model),
            detail: detail(model),
            // Search results name the provider inline. The trailing slot keeps the favorite marker instead of
            // falling back to the provider name.
            searchDescription: newDesigns()
              ? (mark(model) ?? (funds().get(model) ? undefined : (provider?.name ?? model.providerID)))
              : undefined,
            searchFooter: newDesigns() ? (trailing(model, favorite) ?? "") : undefined,
            free: isFreeModel(model),
            onSelect() {
              props.onSelect(model.providerID, model.id)
            },
          }
        }),
      connected(),
    ),
  )

  const options = createMemo(() => {
    const needle = query().trim()
    if (needle)
      return prioritizeFavorites(
        sortModelOptions(
          fuzzysort.go(needle, modelOptions(), { keys: ["title", "category"] }).map((item) => item.obj),
          false,
        ),
        favoritePriority,
      )

    const showSections = showExtra()
    const favorites = connected() ? (newDesigns() ? favoritesAtOpen : local.model.favorite()) : []
    const recents = local.model.recent()

    function toOptions(items: typeof favorites, category: string) {
      if (!showSections) return []
      return items.flatMap((item) => {
        const model = models().find((model) => model.providerID === item.providerID && model.id === item.modelID)
        if (!model) return []
        const provider = providers().get(model.providerID)
        return [
          {
            key: item,
            value: { providerID: model.providerID, modelID: model.id },
            title: model.name,
            releaseDate: model.time.released,
            description: mark(model) ?? provider?.name ?? model.providerID,
            category,
            footer: trailing(model, isFavorite(item)),
            footerColor: trailingColor(model),
            detail: detail(model),
            onSelect: () => {
              props.onSelect(model.providerID, model.id)
            },
          },
        ]
      })
    }

    const favoriteOptions = toOptions(favorites, "Favorites")
    const recentOptions = toOptions(
      recents.filter(
        (item) => !favorites.some((fav) => fav.providerID === item.providerID && fav.modelID === item.modelID),
      ),
      "Recent",
    )

    const listed = modelOptions().filter((option) => {
      if (!showSections) return true
      if (
        favorites.some((item) => item.providerID === option.value.providerID && item.modelID === option.value.modelID)
      )
        return false
      if (recents.some((item) => item.providerID === option.value.providerID && item.modelID === option.value.modelID))
        return false
      return true
    })

    if (!connected()) return prioritizeFavorites(listed, favoritePriority)

    return [...favoriteOptions, ...recentOptions, ...listed]
  })

  const title = createMemo(
    () =>
      (integrationID() &&
        data.location.integration.list(location.ref)?.find((item) => item.id === integrationID())?.name) ||
      "Select model",
  )

  return (
    <DialogSelect<ReturnType<typeof options>[number]["value"]>
      searchInTitle
      titlePlaceholder="Search models"
      summary={
        <Show when={[...funds().values()].some((item) => item !== undefined)}>
          <Show when={account()}>
            {(value) => (
              <text fg={theme.text.base} wrapMode="word">
                {fundsSummary(value())}
              </text>
            )}
          </Show>
          <text fg={theme.text.muted} wrapMode="word">
            {!wide()
              ? account() && "Coding tasks and hours of work left on each model"
              : `Price per 1M tokens, input / output${account() ? " · coding tasks and hours of work left" : ""}`}
          </text>
        </Show>
      }
      options={options()}
      actions={[
        {
          command: "model.dialog.provider",
          title: newDesigns()
            ? connected()
              ? "connect integration"
              : "view all integrations"
            : connected()
              ? "Connect an integration"
              : "View all integrations",
          selection: "none",
          onTrigger: props.onConnect,
        },
        {
          command: "model.dialog.favorite",
          title: newDesigns() ? (option) => (isFavorite(option?.value) ? "unfavorite" : "favorite") : "Favorite",
          onTrigger: (option) => {
            local.model.toggleFavorite(option.value as { providerID: string; modelID: string })
          },
        },
      ]}
      onFilter={setQuery}
      emptyView={
        discovering() ? (
          <box paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET}>
            <Spinner>Loading models…</Spinner>
          </box>
        ) : undefined
      }
      flat={true}
      skipFilter={true}
      title={title()}
      current={local.model.current()}
    />
  )
}

/** The selected model: what pays for it, and the facts that don't fit on its row. */
function ModelFundsDetail(props: {
  model: ModelInfo
  account: UsageLimitsAccount | undefined
  pace: Pace
  price: boolean
}) {
  const theme = useTheme().surface("dialog")
  const funds = createMemo(() => modelFunds(props.model, props.account, props.pace))
  const spend = () => {
    const item = funds()
    return item && formatSpend(item, props.pace)
  }
  const facts = () => {
    const item = funds()
    const sources = item?.left?.sources ?? []
    const paid = sources.length > 0 && `Paid from ${sources.join(", then ")}`
    return [
      props.price && item?.price && `${formatPrice(item.price)} per 1M`,
      paid,
      item?.discount ? `${item.discount}% member discount` : undefined,
      item?.price && item.price.cached < item.price.input && `cached ${rate(item.price.cached)}`,
      `${contextSize(props.model.limit.context)} context`,
      props.model.capabilities.input.includes("image") ? "images" : "no images",
    ]
      .filter(Boolean)
      .join(" · ")
  }
  return (
    <box>
      <Show when={outOfFunds(funds()) && props.account}>
        {(account) => (
          <box flexDirection="row" gap={1}>
            <text fg={theme.text.feedback.error.base} flexShrink={0}>
              {funds()?.heavy && ((account().gpuPlan?.left ?? 0) > 0 || (account().starter ?? 0) > 0)
                ? "Heavy Duty needs balance. Top up:"
                : "Top up:"}
            </text>
            <Link href={account().topUpURL} fg={theme.text.base} />
          </box>
        )}
      </Show>
      <Show when={spend()}>
        {(text) => (
          <text fg={theme.text.base} wrapMode="word">
            {text()}
          </text>
        )}
      </Show>
      <text fg={theme.text.muted} wrapMode="word">
        {facts()}
      </text>
    </box>
  )
}

function contextSize(value: number) {
  return value >= 1_000_000 ? `${Number((value / 1_000_000).toFixed(1))}M` : `${Math.round(value / 1_000)}K`
}
