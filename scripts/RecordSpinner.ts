import { Component, PropTypes, World, Quaternion, Vec3, EventSubscription } from 'horizon/core';

export class RecordSpinner extends Component<typeof RecordSpinner> {
  static propsDefinition = {
    spinSpeed: { type: PropTypes.Number, default: 33.3 },
  };

  private isSpinning: boolean = false;
  private updateSubscription: EventSubscription | null = null;

  override start() {
    // The component is ready but does not spin by default.
    // The startSpinning() method must be called from another script to begin rotation.
  }

  /**
   * Starts rotating the entity around its local Y-axis.
   */
  public startSpinning(): void {
    if (this.isSpinning) {
      return; // Already spinning, do nothing.
    }
    this.isSpinning = true;

    // Connect to the world update loop to apply rotation every frame.
    this.updateSubscription = this.connectLocalBroadcastEvent(World.onUpdate, (data) => {
      this.spin(data.deltaTime);
    });
  }

  /**
   * Stops the entity's rotation.
   */
  public stopSpinning(): void {
    if (!this.isSpinning) {
      return; // Already stopped, do nothing.
    }
    this.isSpinning = false;

    // Disconnect from the update loop to stop the rotation.
    if (this.updateSubscription) {
      this.updateSubscription.disconnect();
      this.updateSubscription = null;
    }
  }

  private spin(deltaTime: number): void {
    // Calculate the rotation amount for this frame.
    const rotationAmount = this.props.spinSpeed * deltaTime;

    // Create a quaternion representing the rotation around the local Y-axis (up).
    const rotationDelta = Quaternion.fromAxisAngle(Vec3.up, rotationAmount);

    // Apply the rotation to the entity's current rotation.
    const currentRotation = this.entity.rotation.get();
    this.entity.rotation.set(rotationDelta.mul(currentRotation));
  }

  override dispose() {
    // Ensure the update subscription is disconnected when the component is destroyed.
    if (this.updateSubscription) {
      this.updateSubscription.disconnect();
      this.updateSubscription = null;
    }
    super.dispose();
  }
}

Component.register(RecordSpinner);