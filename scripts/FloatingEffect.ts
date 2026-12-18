import { Component, PropTypes, Vec3, World } from 'horizon/core';

/**
 * This component creates a smooth, continuous bobbing motion for an entity.
 * The speed and height of the bobbing effect can be customized through properties
 * in the editor.
 */
export class FloatingEffect extends Component<typeof FloatingEffect> {
  // Define the properties that can be adjusted in the Horizon Worlds editor.
  static propsDefinition = {
    // The speed of the up-and-down bobbing motion.
    speed: { type: PropTypes.Number, default: 1.0 },
    // The total vertical distance the entity will travel.
    height: { type: PropTypes.Number, default: 0.5 },
  };

  // Store the entity's initial position to calculate the bobbing offset from.
  private initialPosition!: Vec3;
  // A counter that increments over time to drive the sine wave.
  private time: number = 0;

  override start() {
    // Record the starting position of the entity when the world begins.
    this.initialPosition = this.entity.position.get();

    // Connect to the world's update loop to animate the entity every frame.
    this.connectLocalBroadcastEvent(World.onUpdate, data => {
      this.updateBobbing(data.deltaTime);
    });
  }

  /**
   * This method is called every frame to update the entity's position.
   * @param deltaTime The time elapsed since the last frame, used for smooth, frame-rate independent animation.
   */
  private updateBobbing(deltaTime: number) {
    // Increment the time counter by the delta time, scaled by the speed property.
    this.time += deltaTime * this.props.speed;

    // Calculate the vertical offset using a sine wave. This creates a smooth oscillation.
    // The result of Math.sin() is between -1 and 1, which we multiply by half the desired height.
    const yOffset = Math.sin(this.time) * (this.props.height / 2);

    // Create a new position vector by adding the calculated offset to the initial Y position.
    const newPosition = new Vec3(
      this.initialPosition.x,
      this.initialPosition.y + yOffset,
      this.initialPosition.z,
    );

    // Apply the new position to the entity.
    this.entity.position.set(newPosition);
  }
}

// Register the component with the Horizon Worlds system so it can be used on entities.
Component.register(FloatingEffect);