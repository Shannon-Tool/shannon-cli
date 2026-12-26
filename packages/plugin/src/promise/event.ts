import type { ShannonEvent } from "@shannon/client"
import type { SelectedEvent, SubscribeOptions } from "@shannon/client/promise/api"

// Space events go only to event stream subscribers of their space, never to plugins.
type EventType = Exclude<ShannonEvent["type"], "server.connected" | `experimental.space.${string}`>

export interface EventDomain {
  readonly subscribe: <Type extends EventType = EventType>(
    options?: SubscribeOptions<Type>,
  ) => AsyncIterable<SelectedEvent<ShannonEvent, Type>>
}
