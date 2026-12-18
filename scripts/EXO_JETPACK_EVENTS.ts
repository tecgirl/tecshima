// EXO_JETPACK_EVENTS — v1.1
//
// Shared events between EXO_JETPACK and EXO_JETPACK_MOBILE_UI.
// Both scripts import from this file so the event names always match.
//
// Changelog:
//   v1.0  Initial: thruster press/release from the mobile UI, and
//         show/hide of the mobile UI from the jetpack.
//   v1.1  Show event gains `showKeys` (desktop: label buttons F / G).
//         New JetpackThrusterState: jetpack -> UI, lights a button when the
//         thruster is fired from the keyboard.

import { NetworkEvent, Player, Entity } from 'horizon/core';

export const EXO_JETPACK_EVENTS_VERSION = '1.1';

// Mobile UI -> jetpack: a thruster button was pressed or released.
export const JetpackThrusterInput = new NetworkEvent<{
  player: Player;
  side: string;      // 'left' | 'right'
  pressed: boolean;
}>('EXO_JetpackThrusterInput');

// Jetpack -> mobile UI: show or hide the thruster buttons for one player.
// `jetpack` is the entity that should receive that player's button presses.
export const JetpackMobileUIShow = new NetworkEvent<{
  player: Player;
  show: boolean;
  jetpack: Entity;
  showKeys: boolean; // true on desktop: show F / G under the buttons
}>('EXO_JetpackMobileUIShow');

// Jetpack -> UI: a thruster turned on/off from the keyboard, so the on-screen
// button lights up to match.
export const JetpackThrusterState = new NetworkEvent<{
  player: Player;
  side: string;      // 'left' | 'right'
  active: boolean;
}>('EXO_JetpackThrusterState');