import {
  Component,
  PropTypes,
  Player,
  CodeBlockEvents,
  SpawnPointGizmo,
} from 'horizon/core';

export class WaterRespawnController extends Component<
  typeof WaterRespawnController
> {
  static propsDefinition = {
    respawnTarget: { type: PropTypes.Entity },
  };

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player),
    );
  }

  override start() {
    // No initialization needed in start.
  }

  private onPlayerEnter(player: Player) {
    if (this.props.respawnTarget) {
      const spawnGizmo = this.props.respawnTarget.as(SpawnPointGizmo);
      if (spawnGizmo) {
        spawnGizmo.teleportPlayer(player);
        console.log(
          `Teleported player ${player.name.get()} to respawn target.`,
        );
      } else {
        console.warn(
          "WaterRespawnController: The 'respawnTarget' entity is not a SpawnPointGizmo.",
        );
      }
    } else {
      console.warn(
        "WaterRespawnController: 'respawnTarget' property is not set.",
      );
    }
  }
}

Component.register(WaterRespawnController);