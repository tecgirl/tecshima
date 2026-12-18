import { Component, PropTypes, Entity, Player, CodeBlockEvents, NetworkEvent } from 'horizon/core';

// Define the network event that will be sent when the trigger is entered.
// This should match the event definition in the script that will receive it (e.g., CoinCollectionScript).
export const CoinCollectedEvent = new NetworkEvent<{ collector: Player }>('CoinCollectedEvent');

export class TriggerDetector extends Component<typeof TriggerDetector> {
  static propsDefinition = {
    // The entity that will receive the collection event.
    // This should be the coin entity that has the CoinCollectionScript.
    targetEntity: { type: PropTypes.Entity },
  };

  override preStart() {
    // Connect to the trigger event. When a player enters, the callback is executed.
    this.connectCodeBlockEvent(
      this.entity, // The trigger gizmo this script is attached to.
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => {
        this.onPlayerEnter(player);
      }
    );
  }

  override start() {
    // No specific initialization needed in the start method for this component.
  }

  private onPlayerEnter(player: Player) {
    // Check if a target entity has been assigned in the editor.
    if (this.props.targetEntity) {
      // Send the network event to the target entity (the coin).
      // The payload includes the player who collected the coin.
      this.sendNetworkEvent(this.props.targetEntity, CoinCollectedEvent, {
        collector: player,
      });
    } else {
      console.warn('TriggerDetector: targetEntity property is not set. Cannot send event.');
    }
  }
}

// Register the component with the Horizon Worlds system.
Component.register(TriggerDetector);