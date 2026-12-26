import { createRoot, createSignal } from "solid-js"
import { useClient } from "../context/client"
import { choosePace, typicalPace, type Pace } from "../util/pace"

const day = 24 * 60 * 60 * 1_000

// One pace for the whole program: it is about the person, not the session.
const [pace, setPace] = createRoot(() => createSignal<Pace>(typicalPace))
let loaded = false

/** How fast this user spends tokens, from the sessions on this computer. Loads once; `load(true)` reads them again. */
export function usePace() {
  const client = useClient()
  const load = (refresh = false) => {
    if (loaded && !refresh) return
    loaded = true
    const now = Date.now()
    const read = (days: number) =>
      client.api.experimental.session.stats({ from: now - days * day, tools: "none" }).catch(() => undefined)
    void Promise.all([read(1), read(7)]).then(([last, week]) => setPace(choosePace(last, week)))
  }
  load()
  return { info: pace, load }
}
