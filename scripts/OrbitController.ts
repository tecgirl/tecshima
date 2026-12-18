import { Component, PropTypes, Vec3, World, Quaternion } from 'horizon/core';

export class OrbitController extends Component<typeof OrbitController> {
  static propsDefinition = {
    orbitCenter: { type: PropTypes.Vec3, default: new Vec3(0, 0, 0) },
    orbitSpeed: { type: PropTypes.Number, default: 0.025 },
    orbitRadius: { type: PropTypes.Number, default: 79.0 },
    moonLight: { type: PropTypes.Entity },
    startAngle: { type: PropTypes.Number, default: 0 },
  };

  private angle: number = 0;
  private orbitEnabled: boolean = true;

  override start() {
    this.angle = this.props.startAngle ?? 0;
    this.connectLocalBroadcastEvent(World.onUpdate, data => {
      if (this.orbitEnabled) {
        this.updateOrbit(data.deltaTime);
      }
    });
  }

  private updateOrbit(deltaTime: number) {
    this.angle += this.props.orbitSpeed * deltaTime;

    const x = this.props.orbitCenter.x + Math.cos(this.angle) * this.props.orbitRadius;
    const z = this.props.orbitCenter.z + Math.sin(this.angle) * this.props.orbitRadius;
    const y = this.props.orbitCenter.y;

    const newPosition = new Vec3(x, y, z);

    this.entity.position.set(newPosition);

    if (this.props.moonLight) {
      this.props.moonLight.position.set(newPosition);
    }

    const directionToCenter = this.props.orbitCenter.sub(newPosition);
    if (directionToCenter.magnitudeSquared() > 0.001) {
      const lookRotation = Quaternion.lookRotation(directionToCenter.normalize());
      this.entity.rotation.set(lookRotation);
    }
  }

  // Called externally to enable orbit
  public enableOrbit() {
    this.orbitEnabled = true;
  }

  // Called externally to disable orbit
  public disableOrbit() {
    this.orbitEnabled = false;
  }
}

Component.register(OrbitController);