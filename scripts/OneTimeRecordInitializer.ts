import { Component, Entity, EntityInteractionMode } from 'horizon/core';

export class OneTimeRecordInitializer extends Component<
  typeof OneTimeRecordInitializer
> {
  static propsDefinition = {};

  override start() {
    // Wait for 2 seconds after the world starts before executing the logic.
    this.async.setTimeout(() => {
      // An array of the names of the record entities to find and configure.
      const recordNames = ['Record 01', 'Record 02', 'Record 03'];

      for (const name of recordNames) {
        // Find each entity by its exact name.
        const recordEntity = this.world.findEntity(name);

        if (recordEntity) {
          // Make the record and its children visible.
          recordEntity.visible.set(true);
          const children = recordEntity.children.get();
          for (const child of children) {
            child.visible.set(true);
          }

          // Set the entity to be collidable.
          recordEntity.collidable.set(true);
          // Set the interaction mode to 'Both' to make it grabbable and physical.
          recordEntity.interactionMode.set(EntityInteractionMode.Both);

          console.log(
            `OneTimeRecordInitializer: Configured record '${name}' to be visible, collidable, and interactive.`,
          );
        } else {
          // Log a warning if an entity with the specified name could not be found.
          console.warn(
            `OneTimeRecordInitializer: Could not find entity named '${name}'.`,
          );
        }
      }
    }, 2000); // 2000 milliseconds = 2 seconds
  }
}

Component.register(OneTimeRecordInitializer);