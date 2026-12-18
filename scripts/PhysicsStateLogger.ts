import { Component, Entity } from 'horizon/core';

export class PhysicsStateLogger extends Component<typeof PhysicsStateLogger> {
  static propsDefinition = {};

  override start() {
    // An array of the names of the entities we want to check.
    const recordNames = ['Record 01', 'Record 02', 'Record 03'];

    // Loop through each name in the array.
    for (const name of recordNames) {
      // Find the entity in the world by its exact name.
      const recordEntity = this.world.findEntity(name);

      if (recordEntity) {
        // If the entity is found, get its interactionMode property.
        const mode = recordEntity.interactionMode.get();
        // Log the entity's name and its interaction mode to the console.
        console.log(`Record '${name}' has interactionMode: ${mode}`);
      } else {
        // If the entity is not found, log a warning.
        console.warn(`PhysicsStateLogger: Could not find entity named '${name}'.`);
      }
    }

    // After checking all records, log an informational message explaining the modes.
    console.log(
      "Info: InteractionMode 'Grabbable' is kinematic. 'Physics' is dynamic but not grabbable. 'Both' is dynamic and grabbable/throwable.",
    );

    // The 'destroy()' method does not exist. To "destroy" a static entity,
    // we make it invisible and non-collidable.
    this.entity.visible.set(false);
    this.entity.collidable.set(false);
  }
}

Component.register(PhysicsStateLogger);