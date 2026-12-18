import { Component, PropTypes, Player, Entity, CodeBlockEvents } from 'horizon/core';

// Define an interface for the component we expect to find on the target entity.
// This helps with type-checking and makes the code's intent clearer.
interface ILightningController extends Component {
  triggerLightning(): void;
}

export class LightningTrigger extends Component<typeof LightningTrigger> {
  static propsDefinition = {
    // The entity that has the LightningController component attached.
    lightningControllerEntity: { type: PropTypes.Entity },
  };

  override preStart() {
    // Connect to the trigger event. It's best practice to connect events in preStart.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player)
    );
  }

  override start() {
    // No initialization is needed in the start method for this component.
  }

  private onPlayerEnter(player: Player) {
    console.log(`Player ${player.name.get()} entered the LightningTrigger.`);

    // Check if the target entity has been assigned in the properties panel.
    if (!this.props.lightningControllerEntity) {
      console.warn("LightningTrigger: 'lightningControllerEntity' property is not set.");
      return;
    }

    // Get all components from the target entity.
    const components = this.props.lightningControllerEntity.getComponents();
    let controllerFound = false;

    // Iterate through the components to find one with a 'triggerLightning' method.
    for (const component of components) {
      const lightningController = component as ILightningController;
      if (lightningController && typeof lightningController.triggerLightning === 'function') {
        // Found the component, call its method.
        lightningController.triggerLightning();
        controllerFound = true;
        break; // Stop searching once we've found and called the method.
      }
    }

    if (!controllerFound) {
      console.warn("LightningTrigger: No component with a 'triggerLightning()' method was found on the 'lightningControllerEntity'.");
    }
  }
}

Component.register(LightningTrigger);