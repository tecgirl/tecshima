import {
  Component,
  Player,
  CodeBlockEvents,
  SpawnPointGizmo,
  PropTypes,
} from 'horizon/core';

export class SafetyNetController extends Component<typeof SafetyNetController> {
  static propsDefinition = {
    spawnPoint: { type: PropTypes.Entity },
  };

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player),
    );
  }

  override start() {
    // No initialization needed in start
  }

  private onPlayerEnter(player: Player) {
    // Check if the spawnPoint property is set
    if (this.props.spawnPoint) {
      // Cast the entity to a SpawnPointGizmo
      const spawnGizmo = this.props.spawnPoint.as(SpawnPointGizmo);
      if (spawnGizmo) {
        // Teleport the player to the spawn point
        spawnGizmo.teleportPlayer(player);
        console.log(
          `Caught player ${player.name.get()} and teleported them to ${this.props.spawnPoint.name.get()}.`,
        );
      } else {
        console.warn(
          `SafetyNetController: The assigned 'spawnPoint' entity '${this.props.spawnPoint.name.get()}' is not a SpawnPointGizmo.`,
        );
      }
    } else {
      console.warn(
        "SafetyNetController: The 'spawnPoint' property is not set. Cannot teleport player.",
      );
    }
  }
}

Component.register(SafetyNetController);