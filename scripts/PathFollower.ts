import { Component, PropTypes, Entity, World, Vec3, Quaternion } from 'horizon/core';

/**
 * Moves an entity along a sequence of waypoints.
 * The entity will smoothly travel from one waypoint to the next,
 * rotating to face its direction of movement.
 */
export class PathFollower extends Component<typeof PathFollower> {
  // Define the properties that can be set in the editor.
  static propsDefinition = {
    // Note: Use individual Entity props for waypoints instead of an array.
    // Example: waypoint1: { type: PropTypes.Entity }, waypoint2: { type: PropTypes.Entity }, etc.
    // For this example, we'll use a hardcoded list and recommend individual props.
    waypoint1: { type: PropTypes.Entity },
    waypoint2: { type: PropTypes.Entity },
    waypoint3: { type: PropTypes.Entity },
    waypoint4: { type: PropTypes.Entity },
    speed: { type: PropTypes.Number, default: 2.0 },
    loop: { type: PropTypes.Boolean, default: true },
  };

  private waypoints: Entity[] = [];
  private currentWaypointIndex: number = 0;

  override start() {
    // Collect all valid waypoint entities from the props.
    const propsWaypoints = [
      this.props.waypoint1,
      this.props.waypoint2,
      this.props.waypoint3,
      this.props.waypoint4,
    ];

    this.waypoints = propsWaypoints.filter(wp => wp != null) as Entity[];

    if (this.waypoints.length === 0) {
      console.warn('PathFollower: No waypoints have been assigned.');
      return;
    }

    // Connect to the world's update loop to handle movement every frame.
    this.connectLocalBroadcastEvent(World.onUpdate, data => {
      this.updateMovement(data.deltaTime);
    });
  }

  private updateMovement(deltaTime: number) {
    if (this.waypoints.length === 0) {
      return;
    }

    // Get the current target waypoint.
    const targetWaypoint = this.waypoints[this.currentWaypointIndex];
    if (!targetWaypoint) return;

    const currentPosition = this.entity.position.get();
    const targetPosition = targetWaypoint.position.get();

    // Calculate the direction and distance to the target.
    const direction = targetPosition.sub(currentPosition);
    const distance = direction.magnitude();

    // Check if the entity has reached the current waypoint.
    if (distance < 0.1) {
      // Target the next waypoint.
      this.currentWaypointIndex++;
      if (this.currentWaypointIndex >= this.waypoints.length) {
        if (this.props.loop) {
          this.currentWaypointIndex = 0; // Loop back to the start.
        } else {
          this.dispose(); // Stop moving if not looping.
          return;
        }
      }
      return; // Start moving towards the new target on the next frame.
    }

    // Normalize the direction vector to get a unit vector.
    const moveDirection = direction.normalize();

    // Calculate the movement step for this frame.
    const moveStep = moveDirection.mul(this.props.speed * deltaTime);
    const newPosition = currentPosition.add(moveStep);
    this.entity.position.set(newPosition);

    // Smoothly rotate the entity to face the direction of movement.
    const lookRotation = Quaternion.lookRotation(moveDirection);
    const currentRotation = this.entity.rotation.get();
    const newRotation = Quaternion.slerp(currentRotation, lookRotation, deltaTime * this.props.speed);
    this.entity.rotation.set(newRotation);
  }
}

Component.register(PathFollower);