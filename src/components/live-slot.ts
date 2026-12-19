import { useSyncExternalStore } from "react";

/**
 * One live site at a time, page-wide. Every frame that is on show asks for the slot; the latest to ask runs its iframe
 * and the rest show their poster (their iframes are removed, which frees those sites' memory). When the running frame
 * lets go, the slot passes to the latest frame still asking, so a hand-over never leaves the slot empty. A pinned ask
 * (a live window the visitor opened) wins over every other until it lets go.
 *
 * The frame that last held the slot stays warm for WARM_MS: its iframe is kept (hidden, so the browser stops painting
 * it) and comes back instantly, without reloading the site and replaying its intro, if the visitor returns to it. So at
 * most two sites are alive: the one on show and the one just left.
 */
const WARM_MS = 25_000;
let asking: string[] = [];
let pinned: string[] = [];
let owner: string | null = null;
let warm: string | null = null;
let warmTimer = 0;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());
const settle = () => {
  const next = pinned.length ? pinned[pinned.length - 1] : asking.length ? asking[asking.length - 1] : null;
  if (next === owner) return;
  if (owner) {
    warm = owner;
    window.clearTimeout(warmTimer);
    warmTimer = window.setTimeout(() => {
      warm = null;
      notify();
    }, WARM_MS);
  }
  if (next === warm) warm = null;
  owner = next;
  notify();
};

/** A frame that went away for good (unmounted, or it failed): nothing to keep warm. */
export function forgetLive(id: string) {
  if (warm !== id) return;
  warm = null;
  notify();
}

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

export function useLiveWarm() {
  return useSyncExternalStore(subscribe, () => warm, () => null);
}
