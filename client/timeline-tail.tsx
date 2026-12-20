import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Markdown } from "@getpaseo/plugin/client/ui";
import React, { useSyncExternalStore, type ComponentType } from "react";

type TailProps = Omit<PluginTimelineItemProps, "item"> & { text: string; messageId: string };
type Registry = {
  renderers: Map<string, ComponentType<TailProps>>;
  listeners: Set<() => void>;
};

// Trusted Paseo bundles share this optional, versioned slot. It is scoped to the reply's host.
const timelineTailKey = Symbol.for("paseo.genui.timeline-tail.v1");
const app = globalThis as typeof globalThis & { [timelineTailKey]?: Registry };
const registry = app[timelineTailKey] ??= { renderers: new Map(), listeners: new Set() };

function subscribe(listener: () => void) {
  registry.listeners.add(listener);
  return () => { registry.listeners.delete(listener); };
}

export function TimelineTail({ messageId, text, ...props }: TailProps) {
  const Tail = useSyncExternalStore(subscribe, () => registry.renderers.get(props.host.id));
  return Tail
    ? <Tail {...props} messageId={messageId} text={text} />
    : <Markdown>{text}</Markdown>;
}
