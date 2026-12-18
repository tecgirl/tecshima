import * as hz from 'horizon/core';

/**
 * Attach to the basketball. Sends the ball back to the court whenever it
 * drops below `resetHeight` (set this just above your ocean surface).
 */
class BallRespawn extends hz.Component<typeof BallRespawn> {
  static propsDefinition = {
    // Optional: an empty object placed where the ball should reappear.
    // If left empty, the ball returns to where it started.
    respawnPoint: { type: hz.PropTypes.Entity },
    // World Y value. Below this, the ball counts as "in the ocean".
    resetHeight: { type: hz.PropTypes.Number, default: 0 },
    // How often to check, in seconds.
    checkInterval: { type: hz.PropTypes.Number, default: 0.25 },
  };

  private startPos: hz.Vec3 = hz.Vec3.zero;
  private startRot: hz.Quaternion = hz.Quaternion.one;

  start() {
    this.startPos = this.entity.position.get();
    this.startRot = this.entity.rotation.get();

    this.async.setInterval(() => {
      if (this.entity.position.get().y < this.props.resetHeight) {
        this.respawn();
      }
    }, this.props.checkInterval * 1000);
  }

  private respawn() {
    const target = this.props.respawnPoint
      ? this.props.respawnPoint.position.get()
      : this.startPos;

    // Drop the ball out of anyone's hand, kill its momentum, then move it.
    this.entity.as(hz.GrabbableEntity).forceRelease();
    this.entity.as(hz.PhysicalEntity).zeroVelocity();
    this.entity.position.set(target);
    this.entity.rotation.set(this.startRot);
  }
}

hz.Component.register(BallRespawn);