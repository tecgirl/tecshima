// OceanWaterController.ts
// v1.10 — 2026-11-14 — 'debug' property logs the buoyancy hand-off.
// v1.9 — 2026-11-14 — buoyancyHelper1-8 slots for the helper objects (tag lookup kept as backup).
// v1.8 — 2026-11-14 — Clearer helper warnings (none found vs. all in use); helper count logged at start.
// v1.7 — 2026-11-14 — oceanBuoyancyReady handler converts its data to { player } itself
// (fixes "Property 'player' does not exist on type ...").
// v1.5 — 2026-11-14 — Buoyancy moved to OceanBuoyancyLocal (local script on helper objects
// tagged 'oceanBuoyancy'); this script hands a helper to each swimmer. Jump-splash
// speed now measured from position, fixing the GetPlayerVelocity error.
// v1.4 — 2026-11-14 — Buoyancy fix: low gravity only while under water; rise speed steered toward a depth-based target, so players float and bob instead of sinking or drifting up.
// v1.3 — 2026-11-13 — Player buoyancy (floatHeight, buoyancyStrength, waterDrag, waterGravity, maxRiseSpeed).
// v1.2 — 2026-11-09 — Volume properties (controlVolume, entryVolume, minVolume, maxVolume).
// v1.1 — 2026-11-09 — Splashes when players in the ocean jump and land back in,
// and when VR players' hands go down through the water surface.
// v1.0 — 2026-11-09 — ocean variant of ComprehensiveWaterController.
// No fog volume, no SafetyNet trigger, no respawn handling.
import {
  Component,
  PropTypes,
  Entity,
  Player,
  PlayerDeviceType,
  AudioGizmo,
  ParticleGizmo,
  Vec3,
  World,
  PhysicalEntity,
  CodeBlockEvents,
  EntityTagMatchOperation,
} from 'horizon/core';
import { oceanBuoyancyActiveEvent, oceanBuoyancyReadyEvent } from 'OceanBuoyancyLocal';

/** Last known heights and splash times for one player in the ocean. */
type PlayerSplashState = {
  prevBodyY?: number;
  prevFeetY?: number;
  prevLeftHandY?: number;
  prevRightHandY?: number;
  lastBodySplash: number;
  lastLeftHandSplash: number;
  lastRightHandSplash: number;
};

/**
 * SERVER script, attached to the ocean's trigger volume.
 *
 * The trigger volume should extend a little ABOVE the water surface (about 1 m),
 * so a player who jumps stays inside it and the landing is caught by the
 * surface check, not by a new trigger enter.
 *
 * Responsibilities:
 *  - Splash when a player enters the ocean.
 *  - Splash when a player in the ocean jumps and drops back through the surface.
 *  - Splash when a VR player's hand goes down through the surface.
 *  - Splash for objects (tagged 'grabbable' or 'lostItem'), scaled by impact.
 *  - Buoyancy: hands each swimmer a helper object (tagged 'oceanBuoyancy')
 *    running OceanBuoyancyLocal on their device, and turns it on/off as they
 *    enter/leave the ocean. Buoyancy settings live on the helpers.
 */
export class oceanWaterController extends Component<typeof oceanWaterController> {
  static propsDefinition = {
    waterSurface: { type: PropTypes.Entity },
    entrySplashSound: { type: PropTypes.Entity },
    entrySplashEffect: { type: PropTypes.Entity },
    // Height above the player's feet that counts as "their body" crossing the
    // water. Set it to a bit above the ocean's water depth so that standing in
    // the ocean keeps this point under water and jumping lifts it out.
    bodyCrossHeight: { type: PropTypes.Number, default: 0.6 },
    // Minimum seconds between splashes from the same body part.
    splashCooldown: { type: PropTypes.Number, default: 0.35 },
    // Hands moving down slower than this (m/s) don't splash, so resting a hand
    // at the surface doesn't keep triggering.
    minHandSpeed: { type: PropTypes.Number, default: 0.5 },

    // --- Volume ---
    // When off, the script never changes the sound gizmo's volume, so the
    // volume set on the gizmo itself is used for every splash.
    controlVolume: { type: PropTypes.Boolean, default: true },
    // Volume (0-1) for the splash when a player first enters the ocean.
    entryVolume: { type: PropTypes.Number, default: 1.0 },
    // Volume range (0-1) for jump, hand and object splashes: soft hits use
    // minVolume, the hardest hits use maxVolume.
    minVolume: { type: PropTypes.Number, default: 0.2 },
    maxVolume: { type: PropTypes.Number, default: 1.0 },

    // --- Buoyancy ---
    // Settings are on the OceanBuoyancyLocal helpers; this only turns it on or off.
    buoyancyEnabled: { type: PropTypes.Boolean, default: true },
    // Print buoyancy hand-off steps to the console while setting up.
    debug: { type: PropTypes.Boolean, default: true },
    // Drag the OceanBuoyancyLocal helper objects here, one per possible swimmer.
    // (Objects tagged 'oceanBuoyancy' are also used, as a backup.)
    buoyancyHelper1: { type: PropTypes.Entity },
    buoyancyHelper2: { type: PropTypes.Entity },
    buoyancyHelper3: { type: PropTypes.Entity },
    buoyancyHelper4: { type: PropTypes.Entity },
    buoyancyHelper5: { type: PropTypes.Entity },
    buoyancyHelper6: { type: PropTypes.Entity },
    buoyancyHelper7: { type: PropTypes.Entity },
    buoyancyHelper8: { type: PropTypes.Entity },
  };

  private playersInWater = new Map<Player, PlayerSplashState>();
  private previousEntityPositions = new Map<bigint, Vec3>();
  private elapsed = 0;
  private buoyancyHelpers: Entity[] = [];
  private helperByPlayer = new Map<Player, Entity>();

  override preStart() {
    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnPlayerEnterTrigger, (player: Player) => {
      this.onPlayerEnterWater(player);
    });

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnPlayerExitTrigger, (player: Player) => {
      this.onPlayerExitWater(player);
    });

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnPlayerExitWorld, (player: Player) => {
      this.playersInWater.delete(player);
      this.releaseHelper(player);
    });

    // A helper's local script started on its new owner's device: send the current state.
    this.connectNetworkBroadcastEvent(oceanBuoyancyReadyEvent, (data) => {
      // The editor types imported event data loosely, so convert it here.
      const player = (data as unknown as { player: Player }).player;
      const helper = this.helperByPlayer.get(player);
      this.log(`ready from ${player?.name.get()}; helper ${helper ? 'found' : 'NOT found'}`);
      if (helper) {
        this.sendNetworkEvent(helper, oceanBuoyancyActiveEvent, { active: this.playersInWater.has(player) });
      }
    });

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnEntityEnterTrigger, (entity: Entity) => {
      this.onEntityEnterWater(entity);
    });

    this.connectLocalBroadcastEvent(World.onUpdate, (data) => this.onUpdate(data.deltaTime));
  }

  override start() {
    if (!this.props.waterSurface) {
      console.warn("oceanWaterController: 'waterSurface' property is not set.");
    }
    this.buoyancyHelpers = this.findHelpers();
    if (this.props.buoyancyEnabled) {
      console.log(`oceanWaterController: found ${this.buoyancyHelpers.length} 'oceanBuoyancy' helper(s).`);
    }
  }

  private onUpdate(deltaTime: number) {
    this.elapsed += deltaTime;
    if (!this.props.waterSurface) return;

    const surfaceY = this.props.waterSurface.position.get().y;
    this.checkPlayers(surfaceY, deltaTime);
    this.checkEntities(surfaceY);
  }

  // ---------------------------------------------------------------- players

  private checkPlayers(surfaceY: number, deltaTime: number) {
    const cooldown = this.props.splashCooldown;

    for (const [player, state] of Array.from(this.playersInWater.entries())) {
      if (!this.world.getPlayers().includes(player)) {
        this.playersInWater.delete(player);
        continue;
      }

      const feet = player.position.get();

      // Body: a point bodyCrossHeight above the feet going down through the surface.
      const bodyY = feet.y + this.props.bodyCrossHeight;
      if (
        state.prevBodyY !== undefined &&
        state.prevBodyY >= surfaceY &&
        bodyY < surfaceY &&
        this.elapsed - state.lastBodySplash >= cooldown
      ) {
        state.lastBodySplash = this.elapsed;
        // Player velocity can't be read on the server, so measure it from position.
        const fallSpeed = state.prevFeetY !== undefined && deltaTime > 0
          ? Math.max(0, (state.prevFeetY - feet.y) / deltaTime)
          : 0;
        this.playSplash(new Vec3(feet.x, surfaceY, feet.z), fallSpeed);
      }
      state.prevBodyY = bodyY;
      state.prevFeetY = feet.y;

      // Hands: VR only, since desktop and mobile hands are animated, not tracked.
      if (player.deviceType.get() !== PlayerDeviceType.VR) continue;

      const left = player.leftHand.position.get();
      if (this.handCrossed(state.prevLeftHandY, left.y, surfaceY, deltaTime, state.lastLeftHandSplash)) {
        state.lastLeftHandSplash = this.elapsed;
        this.playSplash(new Vec3(left.x, surfaceY, left.z), (state.prevLeftHandY! - left.y) / deltaTime);
      }
      state.prevLeftHandY = left.y;

      const right = player.rightHand.position.get();
      if (this.handCrossed(state.prevRightHandY, right.y, surfaceY, deltaTime, state.lastRightHandSplash)) {
        state.lastRightHandSplash = this.elapsed;
        this.playSplash(new Vec3(right.x, surfaceY, right.z), (state.prevRightHandY! - right.y) / deltaTime);
      }
      state.prevRightHandY = right.y;
    }
  }

  private handCrossed(prevY: number | undefined, y: number, surfaceY: number, deltaTime: number, lastSplash: number) {
    if (prevY === undefined || deltaTime <= 0) return false;
    if (!(prevY >= surfaceY && y < surfaceY)) return false;
    if (this.elapsed - lastSplash < this.props.splashCooldown) return false;
    const downSpeed = (prevY - y) / deltaTime;
    return downSpeed >= this.props.minHandSpeed;
  }

  private onPlayerEnterWater(player: Player) {
    if (player.id === this.world.getServerPlayer().id || this.playersInWater.has(player)) {
      return;
    }
    // Start the body cooldown now so the entry splash and a body-crossing
    // splash on the same frame don't both play.
    this.playersInWater.set(player, {
      lastBodySplash: this.elapsed,
      lastLeftHandSplash: -Infinity,
      lastRightHandSplash: -Infinity,
    });
    this.playEffectAtPosition(player.position.get());
    this.startBuoyancy(player);
  }

  private onPlayerExitWater(player: Player) {
    if (!this.playersInWater.has(player)) return;
    this.playersInWater.delete(player);
    const helper = this.helperByPlayer.get(player);
    if (helper) {
      this.sendNetworkEvent(helper, oceanBuoyancyActiveEvent, { active: false });
    }
  }

  // ---------------------------------------------------------------- buoyancy

  /**
   * A player keeps their helper until they leave the world, so re-entering the
   * ocean doesn't hand ownership back and forth.
   */
  private startBuoyancy(player: Player) {
    if (!this.props.buoyancyEnabled) return;

    const existing = this.helperByPlayer.get(player);
    if (existing) {
      this.sendNetworkEvent(existing, oceanBuoyancyActiveEvent, { active: true });
      return;
    }

    // Look again in case helpers weren't found at start.
    if (this.buoyancyHelpers.length === 0) {
      this.buoyancyHelpers = this.findHelpers();
    }
    if (this.buoyancyHelpers.length === 0) {
      console.warn("oceanWaterController: no buoyancy helpers. Drag OceanBuoyancyLocal objects into buoyancyHelper1-8 on this script.");
      return;
    }

    const inUse = new Set(Array.from(this.helperByPlayer.values()));
    const helper = this.buoyancyHelpers.find((h) => !inUse.has(h));
    if (!helper) {
      console.warn(`oceanWaterController: all ${this.buoyancyHelpers.length} 'oceanBuoyancy' helpers are in use; add more for more swimmers.`);
      return;
    }
    this.helperByPlayer.set(player, helper);
    this.log(`giving helper '${helper.name.get()}' to ${player.name.get()}`);
    // The helper's local script starts on the player's device and sends
    // oceanBuoyancyReadyEvent, which answers with the current state.
    helper.owner.set(player);
  }

  private log(msg: string) {
    if (this.props.debug) console.log(`oceanWaterController: ${msg}`);
  }

  /** Helpers from the buoyancyHelper1-8 slots, plus any tagged 'oceanBuoyancy'. */
  private findHelpers(): Entity[] {
    const p = this.props;
    const slots = [
      p.buoyancyHelper1, p.buoyancyHelper2, p.buoyancyHelper3, p.buoyancyHelper4,
      p.buoyancyHelper5, p.buoyancyHelper6, p.buoyancyHelper7, p.buoyancyHelper8,
    ];
    const helpers: Entity[] = [];
    const seen = new Set<bigint>();
    const add = (e: Entity | undefined | null) => {
      if (e && !seen.has(e.id)) {
        seen.add(e.id);
        helpers.push(e);
      }
    };
    slots.forEach(add);
    this.world.getEntitiesWithTags(['oceanBuoyancy'], EntityTagMatchOperation.HasAnyExact).forEach(add);
    return helpers;
  }

  private releaseHelper(player: Player) {
    const helper = this.helperByPlayer.get(player);
    if (!helper) return;
    this.helperByPlayer.delete(player);
    helper.owner.set(this.world.getServerPlayer());
  }

  // ---------------------------------------------------------------- objects

  private checkEntities(surfaceY: number) {
    const splashableEntities = this.world.getEntitiesWithTags(['grabbable', 'lostItem'], EntityTagMatchOperation.HasAnyExact);
    const currentEntityIds = new Set<bigint>();

    for (const entity of splashableEntities) {
      currentEntityIds.add(entity.id);
      const currentPos = entity.position.get();
      const previousPos = this.previousEntityPositions.get(entity.id);

      if (previousPos && previousPos.y >= surfaceY && currentPos.y < surfaceY) {
        this.onEntityEnterWater(entity);
      }

      this.previousEntityPositions.set(entity.id, currentPos);
    }

    // Clean up map from destroyed entities.
    for (const id of Array.from(this.previousEntityPositions.keys())) {
      if (!currentEntityIds.has(id)) {
        this.previousEntityPositions.delete(id);
      }
    }
  }

  private onEntityEnterWater(entity: Entity) {
    if (!entity || !entity.exists()) return;

    // Get the position immediately to avoid races if the entity is destroyed.
    const entryPosition = entity.position.get();
    const physEntity = entity.as(PhysicalEntity);
    if (!physEntity) return;

    // Impact force (momentum). Mass isn't exposed on PhysicalEntity, so use 1.
    const velocity = physEntity.velocity.get() ?? Vec3.zero;
    this.playSplash(entryPosition, velocity.magnitude());
  }

  // ---------------------------------------------------------------- effects

  /** Plays a splash whose size and volume scale with impact speed (m/s). */
  private playSplash(position: Vec3, impactSpeed: number) {
    const minForce = 1;
    const maxForce = 50;
    const minScale = 0.5;
    const maxScale = 3.0;

    const t = Math.max(0, Math.min(1, (impactSpeed - minForce) / (maxForce - minForce)));
    const effectScale = minScale + (maxScale - minScale) * t;

    const splashSound = this.props.entrySplashSound?.as(AudioGizmo);
    if (splashSound) {
      this.props.entrySplashSound!.position.set(position);
      if (this.props.controlVolume) {
        const minVolume = this.clampVolume(this.props.minVolume);
        const maxVolume = this.clampVolume(this.props.maxVolume);
        splashSound.volume.set(minVolume + (maxVolume - minVolume) * t);
      }
      splashSound.play();
    }

    const splashEffect = this.props.entrySplashEffect?.as(ParticleGizmo);
    if (splashEffect) {
      this.props.entrySplashEffect!.position.set(position);
      this.props.entrySplashEffect!.scale.set(new Vec3(effectScale, effectScale, effectScale));
      splashEffect.play({ oneShot: true });
    }
  }

  private clampVolume(v: number) {
    return Math.max(0, Math.min(1, v));
  }

  /** Full-size splash used when a player first enters the ocean. */
  private playEffectAtPosition(position: Vec3) {
    if (this.props.entrySplashSound) {
      this.props.entrySplashSound.position.set(position);
      const sound = this.props.entrySplashSound.as(AudioGizmo);
      if (this.props.controlVolume) {
        sound?.volume.set(this.clampVolume(this.props.entryVolume));
      }
      sound?.play();
    }

    if (this.props.entrySplashEffect) {
      this.props.entrySplashEffect.position.set(position);
      this.props.entrySplashEffect.scale.set(Vec3.one);
      this.props.entrySplashEffect.as(ParticleGizmo)?.play({ oneShot: true });
    }
  }
}

Component.register(oceanWaterController);