// ComprehensiveWaterController.ts
// v1.1 — 2026-09-29 — Removed swimController (and its ownership hand-off) and
// waterFloor. Added safetyNetTrigger. Detects players/entities in water,
// broadcasts enter/exit events to the SafetyNet trigger, plays splash effects,
// and manages fog volume visibility.
import {
  Component,
  PropTypes,
  Entity,
  Player,
  AudioGizmo,
  ParticleGizmo,
  Vec3,
  NetworkEvent,
  World,
  PlayerVisibilityMode,
  PhysicalEntity,
  CodeBlockEvents,
  EntityTagMatchOperation,
} from 'horizon/core';

// This event is expected to be sent by a 'RespawnController' script when a player respawns.
export const PlayerRespawnedEvent = new NetworkEvent<{ player: Player }>('PlayerRespawnedEvent');

// Sent to the SafetyNet trigger when a player enters the water.
export const PlayerEnteredWaterEvent = new NetworkEvent<{ player: Player; surfaceY: number }>('PlayerEnteredWaterEvent');

// Sent to the SafetyNet trigger when a player leaves the water (including on respawn).
export const PlayerExitedWaterEvent = new NetworkEvent<{ player: Player }>('PlayerExitedWaterEvent');

/**
 * SERVER script, attached to the water trigger volume.
 *
 * Responsibilities:
 *  - Detect which players are in the water (trigger enter/exit).
 *  - Send PlayerEnteredWaterEvent / PlayerExitedWaterEvent to the SafetyNet trigger.
 *  - Splash sound/particles for players and objects.
 *  - Per-player fog visibility.
 *  - Clear water state when a player respawns.
 */
export class ComprehensiveWaterController extends Component<typeof ComprehensiveWaterController> {
  static propsDefinition = {
    waterSurface: { type: PropTypes.Entity },
    entrySplashSound: { type: PropTypes.Entity },
    entrySplashEffect: { type: PropTypes.Entity },
    fogVolume: { type: PropTypes.Entity },
    // The SafetyNet trigger entity.
    safetyNetTrigger: { type: PropTypes.Entity },
  };

  private playersInWater = new Set<Player>();
  private previousEntityPositions = new Map<bigint, Vec3>();

  override preStart() {
    // Listen for the custom respawn event from the RespawnController.
    this.connectNetworkEvent(this.entity, PlayerRespawnedEvent, (data) => {
      this.handlePlayerRespawn(data.player);
    });

    // Trigger events on this entity detect players and entities entering/exiting the water.
    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnPlayerEnterTrigger, (player: Player) => {
      this.onPlayerEnterWater(player);
    });

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnPlayerExitTrigger, (player: Player) => {
      this.onPlayerExitWater(player);
    });

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnEntityEnterTrigger, (entity: Entity) => {
      this.onEntityEnterWater(entity);
    });

    this.connectLocalBroadcastEvent(World.onUpdate, () => this.onUpdate());
  }

  override start() {
    if (!this.props.waterSurface) {
      console.warn("ComprehensiveWaterController: 'waterSurface' property is not set.");
    }
    if (!this.props.safetyNetTrigger) {
      console.warn("ComprehensiveWaterController: 'safetyNetTrigger' property is not set.");
    }
    if (this.props.fogVolume) {
      this.props.fogVolume.visible.set(false);
    }
  }

  private onUpdate() {
    // Check for splashable entities crossing the water surface.
    if (!this.props.waterSurface) return;

    const waterSurfaceY = this.props.waterSurface.position.get().y;
    const splashableEntities = this.world.getEntitiesWithTags(['grabbable', 'lostItem'], EntityTagMatchOperation.HasAnyExact);
    const currentEntityIds = new Set<bigint>();

    for (const entity of splashableEntities) {
      currentEntityIds.add(entity.id);
      const currentPos = entity.position.get();
      const previousPos = this.previousEntityPositions.get(entity.id);

      if (previousPos && previousPos.y >= waterSurfaceY && currentPos.y < waterSurfaceY) {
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

  private handlePlayerRespawn(player: Player) {
    if (this.playersInWater.has(player)) {
      this.onPlayerExitWater(player);
    }
  }

  private onPlayerEnterWater(player: Player) {
    if (player.id === this.world.getServerPlayer().id || this.playersInWater.has(player)) {
      return;
    }
    this.playersInWater.add(player);
    this.playEffectAtPosition(player.position.get());

    if (this.props.safetyNetTrigger) {
      const surfaceY = this.props.waterSurface?.position.get().y ?? player.position.get().y;
      this.sendNetworkEvent(this.props.safetyNetTrigger, PlayerEnteredWaterEvent, { player, surfaceY });
    }

    if (this.props.fogVolume) {
      this.props.fogVolume.setVisibilityForPlayers([player], PlayerVisibilityMode.VisibleTo);
    }
  }

  private onPlayerExitWater(player: Player) {
    if (!this.playersInWater.has(player)) {
      return;
    }
    this.playersInWater.delete(player);

    if (this.props.safetyNetTrigger) {
      this.sendNetworkEvent(this.props.safetyNetTrigger, PlayerExitedWaterEvent, { player });
    }

    if (this.props.fogVolume) {
      this.props.fogVolume.setVisibilityForPlayers([player], PlayerVisibilityMode.HiddenFrom);
    }
  }

  private onEntityEnterWater(entity: Entity) {
    // Check if the entity exists before accessing its properties.
    if (!entity || !entity.exists()) return;

    // Get the position immediately to avoid races if the entity is destroyed.
    const entryPosition = entity.position.get();
    const physEntity = entity.as(PhysicalEntity);
    if (!physEntity) return;

    // Calculate impact force (momentum).
    const velocity = physEntity.velocity.get() ?? Vec3.zero;
    // 'mass' is not directly accessible on PhysicalEntity, so use a default of 1.
    const mass = 1.0;
    const impactForce = velocity.magnitude() * mass;

    // Min/max for scaling to avoid extreme values.
    const minForce = 1;
    const maxForce = 50;
    const minScale = 0.5;
    const maxScale = 3.0;
    const minVolume = 0.2;
    const maxVolume = 1.0;

    // Normalized force (0 to 1), clamped.
    let normalizedForce = (impactForce - minForce) / (maxForce - minForce);
    normalizedForce = Math.max(0, Math.min(1, normalizedForce));

    // Scale effects by normalized force (linear interpolation).
    const effectScale = minScale + (maxScale - minScale) * normalizedForce;
    const soundVolume = minVolume + (maxVolume - minVolume) * normalizedForce;

    // Splash sound at the entry position.
    const splashSound = this.props.entrySplashSound?.as(AudioGizmo);
    if (splashSound) {
      this.props.entrySplashSound!.position.set(entryPosition);
      splashSound.volume.set(soundVolume);
      splashSound.play();
    }

    // Splash particles at the entry position.
    const splashEffect = this.props.entrySplashEffect?.as(ParticleGizmo);
    if (splashEffect) {
      this.props.entrySplashEffect!.position.set(entryPosition);
      this.props.entrySplashEffect!.scale.set(new Vec3(effectScale, effectScale, effectScale));
      splashEffect.play({ oneShot: true });
    }
  }

  private playEffectAtPosition(position: Vec3) {
    if (this.props.entrySplashSound) {
      this.props.entrySplashSound.position.set(position);
      this.props.entrySplashSound.as(AudioGizmo)?.play();
    }

    if (this.props.entrySplashEffect) {
      this.props.entrySplashEffect.position.set(position);
      this.props.entrySplashEffect.as(ParticleGizmo)?.play({ oneShot: true });
    }
  }
}

Component.register(ComprehensiveWaterController);