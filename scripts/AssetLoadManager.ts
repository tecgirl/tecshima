import { Component, PropTypes, Entity, Vec3 } from 'horizon/core';

export class AssetLoadManager extends Component<typeof AssetLoadManager> {
  static propsDefinition = {
    // The property name is kept for backward compatibility with the scene setup.
    environmentManager: { type: PropTypes.Entity },
    table: { type: PropTypes.Entity },
    record05: { type: PropTypes.Entity },
    lostItem01: { type: PropTypes.Entity },
    lostItem02: { type: PropTypes.Entity },
    lostItem03: { type: PropTypes.Entity },
    lostItem04: { type: PropTypes.Entity },
    lostItem05: { type: PropTypes.Entity },
    lostItem06: { type: PropTypes.Entity },
    lostItem07: { type: PropTypes.Entity },
    lostItem08: { type: PropTypes.Entity },
    lostItem09: { type: PropTypes.Entity },
    lostItem10: { type: PropTypes.Entity },
  };

  /**
   * Checks if an entity is considered "ready" by verifying its existence,
   * visibility, and that its position is not at the world origin.
   * @param entity The entity to check.
   * @returns True if the entity is ready, false otherwise.
   */
  private isEntityReady(entity: Entity | undefined): boolean {
    if (!entity || !entity.exists() || !entity.visible.get()) {
      return false;
    }
    // Check if the entity has moved from the default spawn position
    const pos = entity.position.get();
    return pos.x !== 0 || pos.y !== 0 || pos.z !== 0;
  }

  /**
   * Asynchronously waits for a specified entity to be fully loaded and positioned.
   * @param entity The entity to wait for.
   * @param name A descriptive name for logging purposes.
   */
  private async waitForEntity(entity: Entity | undefined, name: string) {
    if (!entity) {
      console.warn(`AssetLoadManager: Entity '${name}' is not assigned.`);
      return;
    }

    console.log(`AssetLoadManager: Waiting for '${name}' to load...`);
    while (!this.isEntityReady(entity)) {
      // Wait for a short duration before checking again to avoid a tight loop.
      await new Promise(resolve => this.async.setTimeout(resolve, 100));
    }
    console.log(`AssetLoadManager: '${name}' has loaded.`);
  }

  /**
   * The main entry point of the script, orchestrating the sequential loading of assets.
   */
  override async start() {
    // Find the environment cycler by its correct name.
    const environmentCycler = this.world.findEntity('EnvironmentCycler');
    
    // 1. Wait for the environment and table to load first.
    await this.waitForEntity(environmentCycler, 'EnvironmentCycler');
    await this.waitForEntity(this.props.table, 'Table');

    // 2. Once the table is ready, position the record relative to it.
    if (this.props.table && this.props.record05) {
      const tablePosition = this.props.table.position.get();
      // Place the record slightly above the table's position.
      const recordPosition = new Vec3(tablePosition.x, tablePosition.y + 0.05, tablePosition.z);
      this.props.record05.position.set(recordPosition);
      console.log('AssetLoadManager: Positioned record on the table.');
    }

    // 3. Proceed to wait for all the lost items to load.
    await this.waitForEntity(this.props.lostItem01, 'LostItem01');
    await this.waitForEntity(this.props.lostItem02, 'LostItem02');
    await this.waitForEntity(this.props.lostItem03, 'LostItem03');
    await this.waitForEntity(this.props.lostItem04, 'LostItem04');
    await this.waitForEntity(this.props.lostItem05, 'LostItem05');
    await this.waitForEntity(this.props.lostItem06, 'LostItem06');

    console.log('AssetLoadManager: All assets loaded and positioned successfully.');
  }
}

Component.register(AssetLoadManager);