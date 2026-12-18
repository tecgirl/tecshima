/**
 * ProximityGate.ts
 * Version: 1.2.0
 * Works with: Scoreboard.ts 2.4.0 or later, Basketball.ts 1.8.0 or later.
 *
 * Attach to a Trigger Gizmo that covers the court (plus a few meters of buffer).
 * Trigger gizmo settings: "Trigger On" = Players.
 *
 * - Tracks every player inside the zone.
 * - Broadcasts active=true the moment the first player enters.
 * - Broadcasts active=false only after the zone has been empty for
 *   `exitGraceSeconds`, so players stepping out for a second don't make
 *   everything flicker on and off.
 * - Handles players who leave the world while inside the zone (no exit
 *   trigger fires in that case).
 * - Optional sounds (Sound gizmos, all can be left empty):
 *     courtActiveSound  the first player arrives and the court wakes up
 *     playerEnterSound  another player joins an already-active court
 *     courtIdleSound    the court has been empty for exitGraceSeconds
 *
 * Changelog
 *   1.2.0  Finds players who are already inside. Horizon only fires "player
 *          entered" when someone crosses into the trigger, so a player who
 *          starts (or spawns, or respawns) inside the court was never
 *          counted, and the court stayed idle: the boombox ignored its
 *          buttons. The gate now also checks where players actually are,
 *          every checkSeconds (default 1), and before going idle. The check
 *          runs on the server and sends nothing unless the state changes.
 *          A player has to be outsideMargin metres (default 0.5) past the
 *          trigger's edge before the check counts them as gone, so it never
 *          fights the trigger's own events at the edge.
 *   1.1.0  Three optional sound fields: courtActiveSound, playerEnterSound,
 *          courtIdleSound. Waking and going idle each stop the other's sound
 *          so they never overlap. A player already counted in the zone
 *          doesn't replay the join sound.
 *   1.0.0  First version.
 */
import * as hz from 'horizon/core';
import { CourtEvents } from 'CourtEvents';

const VERSION = '1.2.0';

class ProximityGate extends hz.Component<typeof ProximityGate> {
  static propsDefinition = {
    courtId: { type: hz.PropTypes.String, default: 'court1' },
    exitGraceSeconds: { type: hz.PropTypes.Number, default: 5 },

    // --- Sounds (Sound gizmos; leave empty for silence) ---
    // First player arrives, court wakes up.
    courtActiveSound: { type: hz.PropTypes.Entity },
    // Another player joins while the court is already active.
    playerEnterSound: { type: hz.PropTypes.Entity },
    // Court has been empty for exitGraceSeconds and goes idle.
    courtIdleSound: { type: hz.PropTypes.Entity },

    // 1.2.0 — How often (seconds) to check where players actually are.
    checkSeconds: { type: hz.PropTypes.Number, default: 1 },
    // 1.2.0 — A player must be this far (m) outside the trigger before the
    // position check counts them as gone.
    outsideMargin: { type: hz.PropTypes.Number, default: 0.5 },

    debug: { type: hz.PropTypes.Boolean, default: false },
  };

  private playersInZone = new Set<number>();
  private active = false;
  private idleTimer: number | undefined;

  preStart() {
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerEnterTrigger, (player: hz.Player) =>
      this.onPlayerEnter(player),
    );
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitTrigger, (player: hz.Player) =>
      this.onPlayerExit(player),
    );
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (player: hz.Player) =>
      this.onPlayerExit(player),
    );

    // Late-starting or re-owned scripts ask for the current state.
    this.connectNetworkBroadcastEvent(CourtEvents.requestState, ({ courtId }) => {
      if (courtId === this.props.courtId) this.broadcastState();
    });
  }

  start() {
    const linked = [
      this.props.courtActiveSound ? 'active' : '',
      this.props.playerEnterSound ? 'enter' : '',
      this.props.courtIdleSound ? 'idle' : '',
    ].filter((s) => s !== '');
    console.log(
      `ProximityGate script v${VERSION} | court: ${this.props.courtId} | ` +
      `sounds: ${linked.length > 0 ? linked.join(', ') : 'none'} | ` +
      `position check: ${this.props.checkSeconds > 0 ? `every ${this.props.checkSeconds}s` : 'start only'}`
    );
    // Everything starts idle until someone shows up. No sound here.
    this.broadcastState();

    // 1.2.0 — Catch players who are already inside (no enter event fires).
    this.checkPositions();
    if (this.props.checkSeconds > 0) {
      this.async.setInterval(() => this.checkPositions(), this.props.checkSeconds * 1000);
    }
  }

  // 1.2.0 — Where is the player relative to the trigger's box? Returns
  // 'in' (inside the box), 'out' (more than outsideMargin outside it), or
  // 'edge' (in between: leave it to the trigger's own events).
  private where(pos: hz.Vec3): 'in' | 'out' | 'edge' {
    const centre = this.entity.position.get();
    const half = this.entity.scale.get().mul(0.5);
    const d = pos.sub(centre);
    // Distances along the trigger's own axes, so a rotated trigger works.
    const x = Math.abs(d.dot(this.entity.right.get()));
    const y = Math.abs(d.dot(this.entity.up.get()));
    const z = Math.abs(d.dot(this.entity.forward.get()));
    if (x <= half.x && y <= half.y && z <= half.z) {
      return 'in';
    }
    const m = Math.max(0, this.props.outsideMargin);
    if (x > half.x + m || y > half.y + m || z > half.z + m) {
      return 'out';
    }
    return 'edge';
  }

  // 1.2.0 — Count players by where they actually are.
  private checkPositions() {
    const present = new Set<number>();
    for (const player of this.world.getPlayers()) {
      present.add(player.id);
      const place = this.where(player.position.get());
      const counted = this.playersInZone.has(player.id);
      if (place === 'in' && !counted) {
        this.log(`${player.name.get()} found inside (no enter event)`);
        this.onPlayerEnter(player);
      } else if (place === 'out' && counted) {
        this.log(`${player.name.get()} found outside (no exit event)`);
        this.onPlayerExit(player);
      }
    }
    // Anyone counted who isn't in the world any more.
    this.playersInZone.forEach((id) => {
      if (!present.has(id)) {
        this.playersInZone.delete(id);
        this.log(`player ${id} no longer in the world`);
      }
    });
    if (this.playersInZone.size === 0 && this.active && this.idleTimer === undefined) {
      this.startIdleTimer();
    }
  }

  private onPlayerEnter(player: hz.Player) {
    const isNew = !this.playersInZone.has(player.id);
    this.playersInZone.add(player.id);
    this.cancelIdleTimer();
    this.log(`${player.name.get()} entered (${this.playersInZone.size} in zone)`);

    if (!this.active) {
      this.setActive(true); // plays courtActiveSound
    } else if (isNew) {
      this.play(this.props.playerEnterSound);
    }
  }

  private onPlayerExit(player: hz.Player) {
    if (!this.playersInZone.delete(player.id)) return; // wasn't in the zone
    this.log(`${player.name.get()} left (${this.playersInZone.size} in zone)`);

    if (this.playersInZone.size === 0 && this.active && this.idleTimer === undefined) {
      this.startIdleTimer();
    }
  }

  private startIdleTimer() {
    this.idleTimer = this.async.setTimeout(() => {
      this.idleTimer = undefined;
      // 1.2.0 — Check where everyone is one last time before going idle.
      this.checkPositions();
      if (this.playersInZone.size === 0 && this.active) this.setActive(false);
    }, this.props.exitGraceSeconds * 1000);
  }

  private cancelIdleTimer() {
    if (this.idleTimer !== undefined) {
      this.async.clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
  }

  private setActive(active: boolean) {
    this.active = active;
    this.log(active ? 'Court ACTIVE' : 'Court IDLE');
    if (active) {
      this.stop(this.props.courtIdleSound);
      this.play(this.props.courtActiveSound);
    } else {
      this.stop(this.props.courtActiveSound);
      this.stop(this.props.playerEnterSound);
      this.play(this.props.courtIdleSound);
    }
    this.broadcastState();
  }

  private broadcastState() {
    this.sendNetworkBroadcastEvent(CourtEvents.stateChanged, {
      courtId: this.props.courtId,
      active: this.active,
    });
  }

  private play(sound: hz.Entity | undefined) {
    sound?.as(hz.AudioGizmo).play();
  }

  private stop(sound: hz.Entity | undefined) {
    sound?.as(hz.AudioGizmo).stop();
  }

  private log(msg: string) {
    if (this.props.debug) console.log(`[ProximityGate:${this.props.courtId}] ${msg}`);
  }
}

hz.Component.register(ProximityGate);
