import {
  Component,
  PropTypes,
  Entity,
  Player,
  CodeBlockEvents,
  SpawnPointGizmo,
  NetworkEvent,
} from 'horizon/core';

// Define the network event that will be sent to the water controller.
// The water controller script should listen for this event.
export const PlayerRespawnedEvent = new NetworkEvent<{ player: Player }>(
  'PlayerRespawnedEvent',
);

export class RespawnController extends Component<typeof RespawnController> {
  static propsDefinition = {
    // The entity to teleport the player to. This should be a SpawnPointGizmo.
    respawnTarget: { type: PropTypes.Entity },
  };

  private oceanTriggerEntity: Entity | null = null;

  override preStart() {
    // Connect to the trigger event that fires when a player enters.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player),
    );
  }

  override start() {
    // Find the 'OceanTrigger' entity once at the start for efficiency.
    const foundEntity = this.world.findEntity('OceanTrigger');
    this.oceanTriggerEntity = foundEntity || null;

    if (!this.oceanTriggerEntity) {
      console.warn(
        "RespawnController: Could not find the 'OceanTrigger' entity. The respawn event will not be sent.",
      );
    }
  }

  private onPlayerEnter(player: Player) {
    // Check if the respawnTarget property has been assigned in the editor.
    if (this.props.respawnTarget) {
      // Cast the entity to a SpawnPointGizmo to access its teleport method.
      const spawnGizmo = this.props.respawnTarget.as(SpawnPointGizmo);

      if (spawnGizmo) {
        // Teleport the player who entered the trigger.
        spawnGizmo.teleportPlayer(player);
        console.log(
          `RespawnController: Teleported player ${player.name.get()} to ${this.props.respawnTarget.name.get()}.`,
        );

        // After teleporting, send the network event to the OceanTrigger.
        if (this.oceanTriggerEntity) {
          this.sendNetworkEvent(this.oceanTriggerEntity, PlayerRespawnedEvent, {
            player: player,
          });
        }
      } else {
        // Log a warning if the assigned entity is not a SpawnPointGizmo.
        console.warn(
          `RespawnController: The 'respawnTarget' entity '${this.props.respawnTarget.name.get()}' is not a SpawnPointGizmo.`,
        );
      }
    } else {
      // Log a warning if no respawnTarget has been set.
      console.warn(
        "RespawnController: 'respawnTarget' property is not set. Cannot teleport player.",
      );
    }
  }
}

Component.register(RespawnController);