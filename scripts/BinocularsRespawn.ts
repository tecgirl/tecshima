// ============================================================
// BinocularsRespawn.ts — Server side of the binoculars
// (Default/server execution, on an empty object)
// VERSION: 1.3.0
//
// CHANGELOG
// 1.3.0 — Hears Nocs' held/dropped reports as a network broadcast, so the
//         Binoculars entity no longer needs a `respawner` link.
// 1.2.0 — Hands the zoom button gadget (new `zoomButton` prop) to whoever
//         picks up the binoculars, and takes it back on drop/respawn, so
//         the button runs on the holder's device (ZoomButton 2.0.0).
//         Logs both connections at start.
// 1.1.0 — Guaranteed respawn within respawnDelay of ANY player's drop:
//         also listens to the binoculars' own grab events, and uses a
//         holder heartbeat — if it stops, the drop is assumed and the delay
//         counts from the last heartbeat.
// 1.0.0 — Initial: remembers the binoculars' start position. Returns them
//         after respawnDelay seconds on the ground, immediately if they
//         fall fallDistance below their start height, and after the delay
//         if the holder leaves the world. Never moves them while held.
// ============================================================
import * as hz from 'horizon/core';
import { BinocularsEvents } from './Nocs';

const VERSION = '1.3.0';
const TAG = `[BinocularsRespawn v${VERSION}]`;

class BinocularsRespawn extends hz.Component<typeof BinocularsRespawn> {
  static propsDefinition = {
    binoculars:       { type: hz.PropTypes.Entity },
    zoomButton:       { type: hz.PropTypes.Entity },                // NocsButtonUI
    respawnDelay:     { type: hz.PropTypes.Number, default: 30 },  // seconds after a drop
    fallDistance:     { type: hz.PropTypes.Number, default: 15 },  // meters below start = lost
    heartbeatTimeout: { type: hz.PropTypes.Number, default: 8 },   // seconds of silence = dropped
  };

  private homePos = hz.Vec3.zero;
  private homeRot = hz.Quaternion.one;
  private held = false;
  private holder: hz.Player | null = null;
  private lastHeldAt = 0;
  private atHome = true;
  private timer: number | null = null;

  start() {
    const b = this.props.binoculars;
    console.log(`${TAG} start() — binoculars: ${b ? b.name.get() : 'EMPTY'}, zoomButton: ${this.props.zoomButton ? this.props.zoomButton.name.get() : 'EMPTY'}`);
    if (!b) return;

    this.homePos = b.position.get();
    this.homeRot = b.rotation.get();
    console.log(`${TAG} home ${this.homePos.toString()}, delay ${this.props.respawnDelay}s`);

    // Source 1: reports + heartbeat from Nocs
    this.connectNetworkBroadcastEvent(BinocularsEvents.heldChanged, ({ player, held }) => {
      held ? this.onHeld(player, 'report') : this.onDropped(player, 'report');
    });

    // Source 2: the binoculars' own grab events (backup, and usually the fastest)
    this.connectCodeBlockEvent(b, hz.CodeBlockEvents.OnGrabStart, (_isRight: boolean, player: hz.Player) => {
      this.onHeld(player, 'grab event');
    });
    this.connectCodeBlockEvent(b, hz.CodeBlockEvents.OnGrabEnd, (player: hz.Player) => {
      this.onDropped(player, 'grab event');
    });

    // Holder left the world
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (player: hz.Player) => {
      if (this.holder && player.id === this.holder.id) this.onDropped(player, 'holder left');
    });

    // Watchdog: heartbeat lost, or fell off the island
    this.async.setInterval(() => {
      if (this.atHome) return;

      if (this.held) {
        const silent = (Date.now() - this.lastHeldAt) / 1000;
        if (silent > this.props.heartbeatTimeout) {
          console.log(`${TAG} no heartbeat for ${silent.toFixed(0)}s — treating as dropped`);
          this.held = false;
          this.holder = null;
          this.reclaimButton();
          this.startTimer(this.props.respawnDelay - silent);
        }
        return;
      }

      const y = b.position.get().y;
      if (y < this.homePos.y - this.props.fallDistance) {
        console.log(`${TAG} fell to y=${y.toFixed(1)}`);
        this.respawn('fell');
      }
    }, 1000);
  }

  private onHeld(player: hz.Player, source: string) {
    if (!this.held) console.log(`${TAG} picked up by ${player.name.get()} (${source})`);
    this.held = true;
    this.holder = player;
    this.atHome = false;
    this.lastHeldAt = Date.now();
    this.cancelTimer();
    this.giveButton(player);
  }

  private onDropped(player: hz.Player, source: string) {
    if (!this.held) return;   // already handled by another source
    console.log(`${TAG} dropped by ${player.name.get()} (${source})`);
    this.held = false;
    this.holder = null;
    this.reclaimButton();
    this.startTimer(this.props.respawnDelay);
  }

  // Zoom button runs on the holder's device
  private giveButton(player: hz.Player) {
    const zb = this.props.zoomButton;
    if (!zb || zb.owner.get().id === player.id) return;
    console.log(`${TAG} handing zoom button to ${player.name.get()}`);
    zb.owner.set(player);
  }

  private reclaimButton() {
    const zb = this.props.zoomButton;
    const server = this.world.getServerPlayer();
    if (!zb || zb.owner.get().id === server.id) return;
    console.log(`${TAG} taking zoom button back`);
    zb.owner.set(server);
  }

  private startTimer(seconds: number) {
    this.cancelTimer();
    const s = Math.max(0, seconds);
    console.log(`${TAG} respawning in ${s.toFixed(0)}s unless picked up`);
    this.timer = this.async.setTimeout(() => {
      this.timer = null;
      if (!this.held) this.respawn('timer');
    }, s * 1000);
  }

  private cancelTimer() {
    if (this.timer !== null) {
      this.async.clearTimeout(this.timer);
      this.timer = null;
      console.log(`${TAG} respawn timer cancelled`);
    }
  }

  private respawn(reason: string) {
    const b = this.props.binoculars!;
    this.cancelTimer();
    this.reclaimButton();
    console.log(`${TAG} respawning (${reason})`);

    // Take ownership back first so a player's device doesn't overwrite the move
    b.owner.set(this.world.getServerPlayer());
    this.async.setTimeout(() => {
      b.position.set(this.homePos);
      b.rotation.set(this.homeRot);
      b.as(hz.PhysicalEntity).zeroVelocity();
      this.atHome = true;
      console.log(`${TAG} back home`);
    }, 200);
  }
}
hz.Component.register(BinocularsRespawn);