import {
  Component,
  PropTypes,
  Entity,
  Player,
  CodeBlockEvents,
  TextGizmo,
  Quaternion,
  Vec3,
} from 'horizon/core';

export class AllInOneInteraction extends Component<typeof AllInOneInteraction> {
  static propsDefinition = {
    targetToRotate: { type: PropTypes.Entity },
    textToShow: { type: PropTypes.Entity },
  };

  private originalRotation!: Quaternion;
  private playersInTrigger = new Set<Player>();

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player),
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerExitTrigger,
      (player: Player) => this.onPlayerExit(player),
    );
  }

  override start() {
    if (this.props.targetToRotate) {
      this.originalRotation = this.props.targetToRotate.rotation.get();
    }

    if (this.props.textToShow) {
      this.props.textToShow.visible.set(false);
    }
  }

  private onPlayerEnter(player: Player) {
    this.playersInTrigger.add(player);

    if (this.props.textToShow) {
      const textGizmo = this.props.textToShow.as(TextGizmo);
      if (textGizmo) {
        textGizmo.visible.set(true);
        textGizmo.text.set(`Hello, ${player.name.get()}!`);
      }
    }

    if (this.props.targetToRotate) {
      const targetPos = this.props.targetToRotate.position.get();
      const playerPos = player.position.get();

      // Calculate direction on the horizontal plane (XZ)
      const direction = new Vec3(
        playerPos.x - targetPos.x,
        0,
        playerPos.z - targetPos.z,
      );

      // Avoid issues if player is directly above/below
      if (direction.magnitudeSquared() > 0.001) {
        const lookRotation = Quaternion.lookRotation(direction.normalize());
        this.props.targetToRotate.rotation.set(lookRotation);
      }
    }
  }

  private onPlayerExit(player: Player) {
    this.playersInTrigger.delete(player);

    if (this.playersInTrigger.size === 0) {
      if (this.props.textToShow) {
        this.props.textToShow.visible.set(false);
      }

      this.async.setTimeout(() => {
        // Check again in case another player entered during the delay
        if (this.playersInTrigger.size === 0 && this.props.targetToRotate) {
          this.props.targetToRotate.rotation.set(this.originalRotation);
        }
      }, 1000); // 1-second delay
    }
  }
}

Component.register(AllInOneInteraction);