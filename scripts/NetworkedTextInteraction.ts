import {
  Component,
  PropTypes,
  Entity,
  Player,
  TextGizmo,
  Quaternion,
  Vec3,
  NetworkEvent,
} from 'horizon/core';

// Define the network events. These must match the definitions in the sending script.
const PlayerEnteredEvent = new NetworkEvent<{ player: Player }>('PlayerEntered');
const PlayerExitedEvent = new NetworkEvent<{ player: Player }>('PlayerExited');

export class NetworkedTextInteraction extends Component<
  typeof NetworkedTextInteraction
> {
  static propsDefinition = {
    greetingText: { type: PropTypes.Entity },
  };

  private originalRotation!: Quaternion;
  private playersInTrigger = new Set<Player>();
  private textGizmo?: TextGizmo;

  override preStart() {
    // Listen for the network event when a player enters the trigger
    this.connectNetworkEvent(
      this.entity,
      PlayerEnteredEvent,
      (data: { player: Player }) => this.handlePlayerEntered(data.player),
    );

    // Listen for the network event when a player exits the trigger
    this.connectNetworkEvent(
      this.entity,
      PlayerExitedEvent,
      (data: { player: Player }) => this.handlePlayerExited(data.player),
    );
  }

  override start() {
    // Store the entity's original rotation to return to it later
    this.originalRotation = this.entity.rotation.get();

    // Cache the TextGizmo component and hide it initially
    if (this.props.greetingText) {
      this.textGizmo = this.props.greetingText.as(TextGizmo);
      if (this.textGizmo) {
        this.props.greetingText.visible.set(false);
      } else {
        console.warn(
          "NetworkedTextInteraction: 'greetingText' prop is not a TextGizmo.",
        );
      }
    }
  }

  private handlePlayerEntered(player: Player) {
    this.playersInTrigger.add(player);

    if (this.textGizmo) {
      this.props.greetingText!.visible.set(true);
      this.textGizmo.text.set(`Hello, ${player.name.get()}!`);
    }

    // Rotate the entity to face the player on the horizontal plane
    const playerPos = player.position.get();
    const aiPos = this.entity.position.get();
    const direction = new Vec3(
      playerPos.x - aiPos.x,
      0,
      playerPos.z - aiPos.z,
    );

    if (direction.magnitudeSquared() > 0.001) {
      const lookRotation = Quaternion.lookRotation(direction.normalize());
      this.entity.rotation.set(lookRotation);
    }
  }

  private handlePlayerExited(player: Player) {
    this.playersInTrigger.delete(player);

    // If this was the last player to leave, hide the text and reset rotation
    if (this.playersInTrigger.size === 0) {
      if (this.props.greetingText) {
        this.props.greetingText.visible.set(false);
      }

      // After a delay, check again if no one has re-entered, then revert rotation
      this.async.setTimeout(() => {
        if (this.playersInTrigger.size === 0) {
          this.entity.rotation.set(this.originalRotation);
        }
      }, 1000);
    }
  }
}

Component.register(NetworkedTextInteraction);