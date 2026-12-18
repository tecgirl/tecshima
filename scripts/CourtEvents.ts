import * as hz from 'horizon/core';

/**
 * Shared events for the court proximity gate.
 * Network events are used (not local) so gated scripts work whether they're
 * owned by the server or transferred to a player (e.g. a held ball).
 */
export const CourtEvents = {
  /** Broadcast by ProximityGate whenever a court switches between active and idle. */
  stateChanged: new hz.NetworkEvent<{ courtId: string; active: boolean }>('court:stateChanged'),

  /** Sent by a gated script when it starts (or changes owner) so it learns the current state. */
  requestState: new hz.NetworkEvent<{ courtId: string }>('court:requestState'),
};