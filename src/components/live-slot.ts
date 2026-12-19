import { useSyncExternalStore } from "react";

/**
 * One live site at a time, page-wide. Every frame that is on show asks for the slot; the latest to ask runs its iframe
 * and the rest show their poster (their iframes are removed, which frees those sites' memory). When the running frame
 * lets go, the slot passes to the latest frame still asking, so a hand-over never leaves the slot empty. A pinned ask
 * (a live window the visitor opened) wins over every other until it lets go.
 */
let asking: string[] = [];
let pinned: string[] = [];
let owner: string | null = null;
const subs = new Set<() => void>();
const settle = () => {
  const next = pinned.length ? pinned[pinned.length - 1] : asking.length ? asking[asking.length - 1] : null;
  if (next === owner) return;
  owner = next;
  subs.forEach((f) => f());
};

export function claimLive(id: string, pin = false) {
  if (pin) pinned = [...pinned.filter((a) => a !== id), id];
  else asking = [...asking.filter((a) => a !== id), id];
  settle();
}

export function releaseLive(id: string) {
  if (!asking.includes(id) && !pinned.includes(id)) return;
  asking = asking.filter((a) => a !== id);
  pinned = pinned.filter((a) => a !== id);
  settle();
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export function useLiveOwner() {
  return useSyncExternalStore(subscribe, () => owner, () => null);
}
