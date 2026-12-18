/**
 * EnvironmentManager — v1.2.0
 *
 * Changelog:
 *   v1.2.0 - Cleanup fixes: track and delete every root entity per environment,
 *            delete the active environment on dispose, prevent overlapping cycles,
 *            and log failed deletes.
 *   v1.1.0 - Added `sunrise` slot (cycles after mistyMarsh). Removed unused
 *            `startupEnvGizmoName` slot and its logic.
 *   v1.0.0 - Original version.
 */
import { Component, PropTypes, Asset, Vec3, Quaternion, Entity } from 'horizon/core';

const SCRIPT_VERSION = '1.2.0';

/**
 * Manages and cycles through a list of environment assets at a specified interval.
 * Each new environment is spawned first, then every entity from the previous
 * environment is deleted, so only one environment exists at a time.
 */
export class EnvironmentManager extends Component<typeof EnvironmentManager> {
  static propsDefinition = {
    midnight: { type: PropTypes.Asset },
    mistyMarsh: { type: PropTypes.Asset },
    night: { type: PropTypes.Asset },
    starfield: { type: PropTypes.Asset },
    sunrise: { type: PropTypes.Asset },
    twilight: { type: PropTypes.Asset },
    twilightClouds: { type: PropTypes.Asset },
    sunset: { type: PropTypes.Asset },
    overcast: { type: PropTypes.Asset },
    daytimeClouds: { type: PropTypes.Asset },
    cycleIntervalSeconds: { type: PropTypes.Number, default: 180 },
  };

  private environments: Asset[] = [];
  private currentIndex: number = 0;
  // All root entities spawned for the current environment (an asset can have more than one).
  private activeEntities: Entity[] = [];
  private cycleIntervalId?: number;
  // Prevents a new cycle from starting while the previous spawn/delete is still in progress.
  private isCycling: boolean = false;
  private isDisposed: boolean = false;

  override async start() {
    console.log(`[EnvironmentManager] v${SCRIPT_VERSION} starting`);

    // 1. Gather all assigned environment assets into an array (this is the cycle order).
    this.environments = [
     
      this.props.night,
      this.props.mistyMarsh,
      this.props.twilight,
      this.props.sunrise,
      this.props.overcast,
      this.props.daytimeClouds,
      this.props.sunset,
      this.props.twilightClouds,
      this.props.starfield,
      this.props.midnight,





    ].filter((asset): asset is Asset => asset != null);

    // 2. If no assets are assigned, log an error and stop.
    if (this.environments.length === 0) {
      console.error('[EnvironmentManager] No environment assets have been assigned in the properties.');
      return;
    }

    // 3. Spawn the first environment from the list.
    const initialEntities = await this.spawnEnvironment(this.environments[0]);
    if (initialEntities.length === 0) {
      console.error('[EnvironmentManager] Failed to spawn the initial environment.');
      return;
    }

    // If the script was disposed while the spawn was in flight, clean up immediately.
    if (this.isDisposed) {
      await this.deleteEntities(initialEntities);
      return;
    }
    this.activeEntities = initialEntities;

    // 4. If there's more than one environment and the cycle interval is greater than 0, start the timer.
    if (this.environments.length > 1 && this.props.cycleIntervalSeconds > 0) {
      const intervalMs = this.props.cycleIntervalSeconds * 1000;
      this.cycleIntervalId = this.async.setInterval(() => this.cycleEnvironment(), intervalMs);
    }
  }

  private async cycleEnvironment() {
    // Skip this tick if the previous cycle hasn't finished yet.
    if (this.isCycling || this.isDisposed) {
      return;
    }
    this.isCycling = true;

    try {
      // 1. Determine the next environment in the cycle.
      const nextIndex = (this.currentIndex + 1) % this.environments.length;
      const nextAsset = this.environments[nextIndex];

      // 2. Spawn the new environment.
      const newEntities = await this.spawnEnvironment(nextAsset);

      // 3. If spawning failed, keep the current environment active.
      if (newEntities.length === 0) {
        console.error('[EnvironmentManager] Failed to spawn next environment. Keeping the current one active.');
        return;
      }

      // If the script was disposed mid-spawn, don't leave the new environment behind.
      if (this.isDisposed) {
        await this.deleteEntities(newEntities);
        return;
      }

      // 4. Swap in the new environment, then delete everything from the old one.
      const oldEntities = this.activeEntities;
      this.activeEntities = newEntities;
      this.currentIndex = nextIndex;
      await this.deleteEntities(oldEntities);
    } finally {
      this.isCycling = false;
    }
  }

  private async spawnEnvironment(asset: Asset): Promise<Entity[]> {
    try {
      const entities = await this.world.spawnAsset(asset, Vec3.zero, Quaternion.one);
      if (entities && entities.length > 0) {
        console.log(`[EnvironmentManager] Spawned environment: ${asset.toString()} (${entities.length} root entities)`);
        return entities;
      }
    } catch (error) {
      console.error(`[EnvironmentManager] Error spawning asset: ${asset.toString()}`, error);
    }
    return [];
  }

  private async deleteEntities(entities: Entity[]) {
    for (const entity of entities) {
      try {
        // fullDelete = true removes the entity and its entire child hierarchy.
        await this.world.deleteAsset(entity, true);
      } catch (error) {
        console.error(`[EnvironmentManager] Error deleting entity: ${entity.toString()}`, error);
      }
    }
  }

  override dispose() {
    this.isDisposed = true;
    if (this.cycleIntervalId !== undefined) {
      this.async.clearInterval(this.cycleIntervalId);
    }
    // Clean up the environment this script spawned so it isn't left behind
    // when the script is stopped or reloaded.
    const leftovers = this.activeEntities;
    this.activeEntities = [];
    this.deleteEntities(leftovers);
  }
}

Component.register(EnvironmentManager);