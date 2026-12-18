// ============================================================
// Nocs.ts — Binoculars (Local execution)
// VERSION: 1.10.0
//
// CHANGELOG
// 1.10.0 — No more entity wiring: removed the `respawner` and `zoomButton`
//          props. Held/dropped reports are network broadcasts (heard by
//          BinocularsRespawn wherever it is), and button events are
//          same-device local broadcasts (heard by ZoomButton). Fixes
//          "respawner is empty" and the button never appearing.
// 1.9.0 — Zoom button runs on the holder's device (ZoomButton 2.0.0);
//         LocalEvents instead of server round trips.
// 1.8.0 — "Still holding" heartbeat every 3s while held.
// 1.7.0 — Respawn support: heldChanged event.
// 1.6.2 — Logs the magnification levels and baseFov it reads at start.
// 1.6.1 — Removed all switches to third person (world is first person).
// 1.6.0 — Magnification props (mag1/mag2/mag3) with FOV computed from
//         baseFov; label always matches the real zoom.
// 1.5.0 — Zoom levels: each tap cycles through levels and back to off.
// 1.4.0 — Zoom off resets FOV only.
// 1.3.1 — Restored step-by-step logging.
// 1.3.0 — Zoom button moved to Custom UI (ZoomButton.ts).
// 1.2.0 — Switched input to PlayerControls.connectLocalInput.
// 1.1.0 — Fixed lost holder after ownership transfer; added logging.
// 1.0.0 — Initial: FOV zoom on trigger.
// ============================================================
import * as hz from 'horizon/core';
import LocalCamera from 'horizon/camera';

const VERSION = '1.10.0';
const TAG = `[Binoculars v${VERSION}]`;
const HEARTBEAT_SECONDS = 3;

// To the server (BinocularsRespawn) — broadcast, no entity link needed
export const BinocularsEvents = {
  heldChanged: new hz.NetworkEvent<{ player: hz.Player; held: boolean }>('binocularsHeldChanged'),
};

// Same-device broadcasts between Nocs and ZoomButton (both run on the holder's device)
export const BinocularsLocalEvents = {
  zoomPressed:   new hz.LocalEvent<{}>('nocsZoomPressed'),
  levelChanged:  new hz.LocalEvent<{ level: number; label: string }>('nocsLevelChanged'),
  buttonVisible: new hz.LocalEvent<{ show: boolean }>('nocsButtonVisible'),
};

class Binoculars extends hz.Component<typeof Binoculars> {
  static propsDefinition = {
    baseFov:    { type: hz.PropTypes.Number, default: 70 },
    mag1:       { type: hz.PropTypes.Number, default: 4 },
    mag2:       { type: hz.PropTypes.Number, default: 10 },
    mag3:       { type: hz.PropTypes.Number, default: 20 },
    transition: { type: hz.PropTypes.Number, default: 0.25 },
  };

  private level = 0;               // 0 = off, 1..3 = mag1..mag3
  private heartbeat: number | null = null;

  private get mags(): number[] {
    return [this.props.mag1, this.props.mag2, this.props.mag3];
  }

  // True optical zoom: narrow the view so objects appear `mag` times larger
  private fovFor(mag: number): number {
    const halfBase = (this.props.baseFov / 2) * (Math.PI / 180);
    return 2 * Math.atan(Math.tan(halfBase) / mag) * (180 / Math.PI);
  }

  start() {
    const owner = this.entity.owner.get();
    const isServer = owner === this.world.getServerPlayer();
    console.log(`${TAG} start() on "${this.entity.name.get()}" — owner: ${owner.name.get()} (server=${isServer})`);
    if (isServer) {
      console.log(`${TAG} levels ${this.mags.map(m => `${m}×`).join(' / ')} (baseFov ${this.props.baseFov})`);
      return;
    }

    // The pick-up that just moved ownership to us (all devices, VR included)
    this.setHeld(true);

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnGrabStart, () => {
      console.log(`${TAG} grab start`);
      this.setHeld(true);
      this.showButton(true);
    });

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnGrabEnd, () => {
      console.log(`${TAG} grab end — resetting zoom`);
      this.setHeld(false);
      if (!this.isVR()) this.setLevel(0);
      this.showButton(false);
    });

    if (this.isVR()) {
      console.log(`${TAG} VR player — camera API unavailable`);
      return;
    }

    this.connectLocalBroadcastEvent(BinocularsLocalEvents.zoomPressed, () => {
      const next = (this.level + 1) % (this.mags.length + 1);
      console.log(`${TAG} zoom pressed — level ${this.level} → ${next}`);
      this.setLevel(next);
    });
  }

  private isVR(): boolean {
    return this.entity.owner.get().deviceType.get() === hz.PlayerDeviceType.VR;
  }

  // Report held state to the server; while held, repeat it as a heartbeat
  private setHeld(held: boolean) {
    this.sendHeld(held);

    if (held && this.heartbeat === null) {
      this.heartbeat = this.async.setInterval(() => this.sendHeld(true), HEARTBEAT_SECONDS * 1000);
    } else if (!held && this.heartbeat !== null) {
      this.async.clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }

  private sendHeld(held: boolean) {
    this.sendNetworkBroadcastEvent(BinocularsEvents.heldChanged, {
      player: this.entity.owner.get(), held,
    });
  }

  private showButton(show: boolean) {
    if (this.isVR()) return;
    this.sendLocalBroadcastEvent(BinocularsLocalEvents.buttonVisible, { show });
  }

  private setLevel(level: number) {
    if (level === this.level) return;
    const t = this.props.transition;
    let label = '';

    if (level === 0) {
      console.log(`${TAG} zoom off`);
      LocalCamera.resetCameraFOV({ duration: t });
    } else {
      const mag = this.mags[level - 1];
      const fov = this.fovFor(mag);
      label = `${mag}×`;
      console.log(`${TAG} zoom ${label} (fov ${fov.toFixed(1)})`);
      LocalCamera.overrideCameraFOV(fov, { duration: t });
    }

    this.level = level;
    this.sendLocalBroadcastEvent(BinocularsLocalEvents.levelChanged, { level, label });
  }
}
hz.Component.register(Binoculars);