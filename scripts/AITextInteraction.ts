import { Component, PropTypes, Player, TextGizmo, Vec3, Quaternion } from 'horizon/core';

export class AITextInteraction extends Component<typeof AITextInteraction> {
  static propsDefinition = {
    greetingText: { type: PropTypes.Entity },
  };

  private originalRotation!: Quaternion;
  private isPlayerInside: boolean = false;
  private textGizmo?: TextGizmo;

  override start() {
    // Store the initial rotation of the AI entity.
    this.originalRotation = this.entity.rotation.get();

    // Cache the TextGizmo if it exists and ensure it's hidden initially.
    if (this.props.greetingText) {
      this.textGizmo = this.props.greetingText.as(TextGizmo);
      if (this.textGizmo) {
        this.textGizmo.visible.set(false);
      } else {
        console.warn("AITextInteraction: 'greetingText' property is not a TextGizmo.");
      }
    }
  }

  public activateForPlayer(player: Player) {
    this.isPlayerInside = true;

    // Show and update the greeting text.
    if (this.textGizmo) {
      this.textGizmo.visible.set(true);
      this.textGizmo.text.set(`Hello there, ${player.name.get()}!`);
    }

    // Rotate the AI to face the player on the horizontal plane.
    const playerPos = player.position.get();
    const aiPos = this.entity.position.get();
    const direction = new Vec3(playerPos.x - aiPos.x, 0, playerPos.z - aiPos.z);

    // Only rotate if the direction is valid (player is not directly on top).
    if (direction.magnitudeSquared() > 0.001) {
      direction.normalizeInPlace();
      const lookRotation = Quaternion.lookRotation(direction);
      this.entity.rotation.set(lookRotation);
    }
  }

  public deactivateForPlayer(player: Player) {
    this.isPlayerInside = false;

    // Hide the greeting text.
    if (this.textGizmo) {
      this.textGizmo.visible.set(false);
    }

    // After a delay, check if no other player has entered, then revert rotation.
    this.async.setTimeout(() => {
      if (!this.isPlayerInside) {
        this.entity.rotation.set(this.originalRotation);
      }
    }, 1000); // 1-second delay
  }
}

Component.register(AITextInteraction);