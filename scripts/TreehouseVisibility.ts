import * as hz from 'horizon/core';
import { CourtEvents } from 'CourtEvents';

/**
 * Who is in the treehouse, by player id. RadioPanel listens for this to show
 * itself only to those players (Horizon ignores entity visibility on Custom UI,
 * so tagging the panel treehouseOnly can't hide it).
 */
export const TreehouseEvents = {
  occupants: new hz.NetworkEvent<{ gateId: string; playerIds: number[] }>('TreehouseOccupants'),
};

/**
 * TreehouseVisibility
 *
 * - Treehouse: visible ONLY to players currently inside the treehouse trigger
 *   area (arrived by aerial means or spawned at the treehouse spawn point).
 *   Hidden from everyone else, and hidden again the moment a player leaves.
 * - Particles: visible to everyone EXCEPT players currently in the treehouse area.
 *
 * - Area gate: also broadcasts whether anyone is in the treehouse, on the same
 *   CourtEvents channel ProximityGate uses for the court, with id `gateId`
 *   ('treehouse'). The Radio and RadioPanel listen for it (useGate on) to
 *   pause the music and dim the panel when the treehouse empties. It also
 *   broadcasts the list of players inside (TreehouseEvents.occupants), which
 *   RadioPanel uses to show itself only to them.
 *
 * Start-up: the "is anyone here?" listener is connected in preStart, so it is
 * ready before any other script's start() asks. A second pass one second after
 * start re-checks players who were already in the world at the treehouse spawn
 * and re-announces the current state, in case a listener started late.
 *
 * Attach to any empty object. Keep the script in Default (server) execution mode.
 * Keep the treehouse and particle gizmo "Visible" checked in the editor;
 * per-player visibility only works on entities that are visible overall.
 */
class TreehouseVisibility extends hz.Component<typeof TreehouseVisibility> {
  static propsDefinition = {
    treehouse: { type: hz.PropTypes.Entity },          // the treehouse (group or single object)
    // Any object with this Gameplay Tag follows the treehouse's visibility, no matter
    // where it sits in the hierarchy. Add/remove the tag in the Properties panel;
    // no code changes needed. Groups work too (children are included).
    hiddenTag: { type: hz.PropTypes.String, default: 'treehouseOnly' },
    // Optional fixed slots (kept so existing wiring still works). Leave empty if unused.
    extraObject1: { type: hz.PropTypes.Entity },
    extraObject2: { type: hz.PropTypes.Entity },
    extraObject3: { type: hz.PropTypes.Entity },
    particles: { type: hz.PropTypes.Entity },          // particle gizmo to hide for players inside
    areaTrigger: { type: hz.PropTypes.Entity },        // trigger zone around the treehouse
    treehouseSpawn: { type: hz.PropTypes.Entity },     // spawn point in the treehouse
    spawnCheckRadius: { type: hz.PropTypes.Number, default: 4 },
    spawnCheckDelayMs: { type: hz.PropTypes.Number, default: 500 },
    // Gate id broadcast for the radio (match gateId on Radio and RadioPanel)
    gateId: { type: hz.PropTypes.String, default: 'treehouse' },
  };

  // Last occupancy broadcast to the gate listeners (null = not sent yet)
  private gateActive: boolean | null = null;

  // Players currently inside the treehouse area (keyed by player id).
  private inside = new Map<number, hz.Player>();
  // The treehouse and all of its descendants, so groups are fully covered.
  private treehouseParts: hz.Entity[] = [];
  // The particle gizmo, if the `particles` prop points at one.
  private particleFx?: hz.ParticleGizmo;

  preStart() {
    // Connected before any start() runs, so a request sent from Radio/RadioPanel
    // start() can never be missed.
    this.connectNetworkBroadcastEvent(CourtEvents.requestState, ({ courtId }) => {
      if (courtId !== this.props.gateId) return;
      this.announce();
    });
  }

  start() {
    const roots: (hz.Entity | undefined | null)[] = [
      this.props.treehouse,
      this.props.extraObject1,
      this.props.extraObject2,
      this.props.extraObject3,
    ];
    if (this.props.hiddenTag) {
      const tagged = this.world.getEntitiesWithTags([this.props.hiddenTag]);
      roots.push(...tagged);
      console.log(`[TreehouseVisibility] Found ${tagged.length} object(s) tagged "${this.props.hiddenTag}".`);
    }

    // Collect everything once, skipping duplicates (e.g. a tagged child of a tagged group).
    const seen = new Set<string>();
    for (const root of roots) {
      if (!root) continue;
      for (const part of this.collectWithDescendants(root)) {
        const key = part.id.toString();
        if (!seen.has(key)) {
          seen.add(key);
          this.treehouseParts.push(part);
        }
      }
    }

    if (!this.props.particles) {
      console.warn('[TreehouseVisibility] "particles" prop is not set.');
    } else {
      this.particleFx = this.props.particles.as(hz.ParticleGizmo) ?? undefined;
      if (!this.particleFx) {
        console.warn('[TreehouseVisibility] "particles" is not a Particle gizmo; only visibility will be toggled.');
      }
    }

    // Start hidden from everyone (treehouse) / visible to everyone (particles).
    this.applyVisibility();

    const trigger = this.props.areaTrigger;
    if (trigger) {
      this.connectCodeBlockEvent(trigger, hz.CodeBlockEvents.OnPlayerEnterTrigger, (player: hz.Player) => {
        this.setInside(player, true);
      });
      this.connectCodeBlockEvent(trigger, hz.CodeBlockEvents.OnPlayerExitTrigger, (player: hz.Player) => {
        this.setInside(player, false);
      });
    }

    // Fallback for spawning at the treehouse: a trigger doesn't always fire for a
    // player who appears inside it, so check their position shortly after joining.
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerEnterWorld, (player: hz.Player) => {
      this.async.setTimeout(() => this.checkSpawnedAtTreehouse(player), this.props.spawnCheckDelayMs);
    });

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (player: hz.Player) => {
      this.setInside(player, false);
    });

    // Second pass: players who were in the world before this script started never
    // get OnPlayerEnterWorld here, and a listener may have started after us.
    this.async.setTimeout(() => {
      for (const player of this.world.getPlayers()) this.checkSpawnedAtTreehouse(player);
      console.log(`[TreehouseVisibility] start-up check: ${this.inside.size} inside`);
      this.announce();
    }, 1000);
  }

  /** Sends the current occupancy (gate state + who is inside) to every listener. */
  private announce() {
    this.sendNetworkBroadcastEvent(CourtEvents.stateChanged, { courtId: this.props.gateId, active: this.inside.size > 0 });
    this.sendNetworkBroadcastEvent(TreehouseEvents.occupants, { gateId: this.props.gateId, playerIds: Array.from(this.inside.keys()) });
  }

  private checkSpawnedAtTreehouse(player: hz.Player) {
    const spawn = this.props.treehouseSpawn;
    if (!spawn) return;
    // The player might have left during the delay.
    if (!this.world.getPlayers().some(p => p.id === player.id)) return;

    const dist = player.position.get().distance(spawn.position.get());
    if (dist <= this.props.spawnCheckRadius) {
      this.setInside(player, true);
    }
  }

  private setInside(player: hz.Player, isInside: boolean) {
    if (isInside === this.inside.has(player.id)) return; // no change
    if (isInside) {
      this.inside.set(player.id, player);
    } else {
      this.inside.delete(player.id);
    }
    this.applyVisibility();
    this.updateParticlesFor(player, isInside);
    this.broadcastGate();
  }

  /**
   * Who's inside changed: always send the occupant list (the panel shows itself
   * per player); send the gate state only when the treehouse goes from empty to
   * occupied or back.
   */
  private broadcastGate() {
    this.sendNetworkBroadcastEvent(TreehouseEvents.occupants, { gateId: this.props.gateId, playerIds: Array.from(this.inside.keys()) });
    const active = this.inside.size > 0;
    if (active === this.gateActive) return;
    this.gateActive = active;
    console.log(`[TreehouseVisibility] gate '${this.props.gateId}' ${active ? 'active' : 'empty'} (${this.inside.size} inside)`);
    this.sendNetworkBroadcastEvent(CourtEvents.stateChanged, { courtId: this.props.gateId, active });
  }

  // Per-player visibility doesn't reliably hide particle effects, so also stop /
  // restart the effect for just this player.
  private updateParticlesFor(player: hz.Player, isInside: boolean) {
    const fx = this.particleFx;
    if (!fx) return;
    // Skip players who already left the world.
    if (!this.world.getPlayers().some(p => p.id === player.id)) return;

    if (isInside) {
      fx.stop({ players: [player] });
    } else {
      fx.play({ players: [player] });
    }
  }

  private applyVisibility() {
    const players = Array.from(this.inside.values());

    // VisibleTo with an empty list = hidden from everyone.
    for (const part of this.treehouseParts) {
      part.setVisibilityForPlayers(players, hz.PlayerVisibilityMode.VisibleTo);
    }

    // HiddenFrom with an empty list = visible to everyone.
    this.props.particles?.setVisibilityForPlayers(players, hz.PlayerVisibilityMode.HiddenFrom);
  }

  private collectWithDescendants(root: hz.Entity): hz.Entity[] {
    const result: hz.Entity[] = [root];
    for (const child of root.children.get()) {
      result.push(...this.collectWithDescendants(child));
    }
    return result;
  }
}

hz.Component.register(TreehouseVisibility);