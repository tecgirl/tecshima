import { Component, PropTypes, Entity, Player, CodeBlockEvents } from 'horizon/core';

// This interface is for clarity and defines the method we expect to find.
// It helps with understanding the code's intent and enables type-checking.
interface IRecordPlayerController extends Component {
  releaseRecord(): void;
}

export class GrabbableRecordHandler extends Component<typeof GrabbableRecordHandler> {
  static propsDefinition = {
    // An entity reference to the Record Player that has the controller script.
    recordPlayerControllerEntity: { type: PropTypes.Entity },
  };

  override preStart() {
    // Connect to the OnGrabStart event to detect when this record is picked up.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabStart,
      (isRightHand: boolean, player: Player) => this.onRecordGrabbed(player)
    );
  }

  override start() {
    // No initialization needed in start for this component.
  }

  private onRecordGrabbed(player: Player) {
    console.log(`Record '${this.entity.name.get()}' was grabbed by ${player.name.get()}.`);

    if (!this.props.recordPlayerControllerEntity) {
      console.warn("GrabbableRecordHandler: 'recordPlayerControllerEntity' property is not set.");
      return;
    }

    // Find the RecordPlayerController component by checking for its public method.
    const components = this.props.recordPlayerControllerEntity.getComponents();
    let controllerFound = false;

    for (const component of components) {
      // Cast to the interface to check for the method's existence.
      const recordPlayerController = component as IRecordPlayerController;
      if (recordPlayerController && typeof recordPlayerController.releaseRecord === 'function') {
        // Call the public method to stop the music and snapping.
        recordPlayerController.releaseRecord();
        console.log(`Called 'releaseRecord' on entity '${this.props.recordPlayerControllerEntity.name.get()}'.`);
        controllerFound = true;
        break; // Stop searching once the correct component is found and used.
      }
    }

    if (!controllerFound) {
      console.warn("GrabbableRecordHandler: Could not find a component with a 'releaseRecord' method on the target entity.");
    }
  }
}

Component.register(GrabbableRecordHandler);