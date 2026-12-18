import * as hz from 'horizon/core';

class LighthouseBeam extends hz.Component<typeof LighthouseBeam> {
  static propsDefinition = {
    degreesPerSecond: { type: hz.PropTypes.Number, default: 45 },
  };

  private angle = 0;

  start() {
    this.connectLocalBroadcastEvent(hz.World.onUpdate, (data: { deltaTime: number }) => {
      this.angle = (this.angle + this.props.degreesPerSecond * data.deltaTime) % 360;
      this.entity.rotation.set(hz.Quaternion.fromEuler(new hz.Vec3(0, this.angle, 0)));
    });
  }
}

hz.Component.register(LighthouseBeam);