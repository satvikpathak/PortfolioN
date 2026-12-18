/**
 * What the build overlay shares with the visitor's cursor: where its agents are right now, and whether any are out.
 * Written by Swarm every frame it draws, read by Cursor to show the "you" tag when agents are near.
 */
export const swarmBus: { agents: readonly { x: number; y: number; off: boolean }[]; active: boolean } = {
  agents: [],
  active: false,
};
