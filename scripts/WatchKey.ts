// =====================================================================
// WatchToggleInput.ts   (LOCAL script — on an empty child of the SkyRig asset)
// Version: 1.0.2   (2026-11-10)
//
// Desktop shortcut for the watch HUD: pressing the chosen Horizon input
// action toggles that player's watch between full and icon, so desktop
// players don't have to click it (which also swings the camera).
// Lives in the SkyRig because that asset is already owned by each player,
// which a script needs in order to read that player's input.
//
// The key/button is decided by Horizon per action, not by this script.
// Pick a free action with the `action` prop:
//   LeftPrimary, LeftSecondary, LeftTertiary,
//   RightPrimary, RightSecondary, RightTertiary
//
// Changelog
//  1.0.2
//   - Also sends tod.watchToggleLocal on this device, for a WatchHud that
//     runs on the client. No-op listener keeps it from warning.
//  1.0.1
//   - Logs key down/up so you can see the press arrive.
//  1.0.0
//   - First version.
// =====================================================================

import * as hz from "horizon/core";

const WATCH_TOGGLE_VERSION = "1.0.2";

// Must match WatchHud.ts
const WatchToggle = new hz.NetworkEvent<{ playerId: number }>("tod.watchToggle");
// Same-device copy, for a WatchHud running on this player's client
const WatchToggleLocal = new hz.LocalEvent<{ playerId: number }>("tod.watchToggleLocal");

class WatchToggleInput extends hz.Component<typeof WatchToggleInput>
{
  static propsDefinition = {
    action: { type: hz.PropTypes.String, default: "RightSecondary" },
    desktopOnly: { type: hz.PropTypes.Boolean, default: true }, // mobile already taps, VR has the wrist watch
  };

  private _input?: hz.PlayerInput;

  start()
  {
    const owner = this.entity.owner.get();
    if (!owner || owner.id === this.world.getServerPlayer().id) return; // wait for hand-off to the player

    if (this.props.desktopOnly) {
      let device: any;
      try { device = owner.deviceType.get(); } catch {}
      if (device !== hz.PlayerDeviceType.Desktop) {
        console.log(`[ToD] WatchToggleInput skipped (device=${String(device)})`);
        return;
      }
    }

    const actionName = String(this.props.action) as keyof typeof hz.PlayerInputAction;
    const action = hz.PlayerInputAction[actionName];
    if (action === undefined) {
      console.warn(`[ToD] WatchToggleInput: unknown action "${this.props.action}"`);
      return;
    }
    if (!hz.PlayerControls.isInputActionSupported(action)) {
      console.warn(`[ToD] WatchToggleInput: ${actionName} not supported on this device`);
      return;
    }

    this._input = hz.PlayerControls.connectLocalInput(action, hz.ButtonIcon.RightChevron, this);
    this._input.registerCallback((_a: hz.PlayerInputAction, pressed: boolean) => {
      console.log(`[ToD] WatchToggleInput ${actionName} ${pressed ? "down" : "up"}`);
      if (!pressed) return;
      this.sendNetworkBroadcastEvent(WatchToggle, { playerId: owner.id }); // server-side HUD
      this.sendLocalBroadcastEvent(WatchToggleLocal, { playerId: owner.id }); // HUD on this device
    });
    // no-op listener so the local send never warns "no listeners" when the HUD is on the server
    this.connectLocalBroadcastEvent(WatchToggleLocal, () => {});

    console.log(`[ToD] WatchToggleInput v${WATCH_TOGGLE_VERSION} using ${actionName} for ${owner.name.get()}`);
  }

  dispose()
  {
    this._input?.disconnect();
    this._input = undefined;
  }
}

hz.Component.register(WatchToggleInput);