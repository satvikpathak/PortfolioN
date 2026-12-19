/* Ported from Northstar's landing-page particle engine (Satvik Pathak's own project), for the footer wordmark.
   Changed: only the helpers the wordmark uses; the intro ends once the grain has solidified. */
/**
 * Measured curves of the reference intro, sampled every frame (30 fps) and replayed by linear interpolation,
 * plus the easing helpers the engine and the landing page share.
 */
import { PARTICLE_CONFIG } from "./config";

const T = PARTICLE_CONFIG.timeline;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Grain -> crisp type. */
export function solidProgress(t: number): number {
  return smoothstep(T.solidifyStart, T.solidifyEnd, t);
}

/** End of everything the intro animates. */
export const INTRO_END = T.solidifyEnd + 0.1;
