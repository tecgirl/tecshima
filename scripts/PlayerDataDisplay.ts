import { Component, PropTypes, Player, CodeBlockEvents, TextGizmo, NetworkEvent, SerializableState } from 'horizon/core';

// Define the shape of the data we expect to receive for updates.
// It must be a valid SerializableState to be used in network events.
type PlayerData = {
  id: number;
  name: string;
  coins: number;
} & SerializableState;

// Define the network event that this script will listen for.
// This should be sent by a manager script whenever a player's data changes.
export const PlayerDataUpdatedEvent = new NetworkEvent<PlayerData>('PlayerDataUpdated');

/**
 * PlayerDataDisplay shows the local player's coin count on a TextGizmo.
 * It updates whenever it receives a 'PlayerDataUpdated' event.
 */
export class PlayerDataDisplay extends Component<typeof PlayerDataDisplay> {
  static propsDefinition = {
    // The TextGizmo entity where the player's coin count will be displayed.
    displayText: { type: PropTypes.Entity },
  };

  private textGizmo?: TextGizmo;

  override preStart() {
    // Listen for the PlayerDataUpdatedEvent to know when to refresh the display.
    this.connectNetworkEvent(this.entity, PlayerDataUpdatedEvent, (data) => {
      this.updateDisplay(data);
    });

    // Listen for players entering the world to initialize their display.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterWorld,
      (player: Player) => this.onPlayerEnter(player)
    );

    // Listen for players leaving to clear their display if necessary.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerExitWorld,
      (player: Player) => this.onPlayerExit(player)
    );
  }

  override start() {
    // Cache the TextGizmo component for performance.
    if (this.props.displayText) {
      this.textGizmo = this.props.displayText.as(TextGizmo);
    }

    if (!this.textGizmo) {
      console.warn("PlayerDataDisplay: 'displayText' property is not assigned or is not a TextGizmo.");
    }
    
    // Set initial text for the local player who is already in the world
    const localPlayer = this.world.getLocalPlayer();
    if(localPlayer.id !== this.world.getServerPlayer().id) {
       this.textGizmo?.text.set("Coins: 0");
    }
  }

  /**
   * Called when a player enters the world. Sets the initial display for the local player.
   * @param player The player who entered.
   */
  private onPlayerEnter(player: Player) {
    if (player.id === this.world.getLocalPlayer().id) {
      this.textGizmo?.text.set("Coins: 0");
    }
  }

  /**
   * Called when a player exits the world. Clears the display if it was the local player.
   * @param player The player who exited.
   */
  private onPlayerExit(player: Player) {
    if (player.id === this.world.getLocalPlayer().id) {
      this.textGizmo?.text.set("");
    }
  }

  /**
   * Updates the text display if the event is for the local player.
   * @param data The player data from the network event.
   */
  private updateDisplay(data: PlayerData) {
    const localPlayer = this.world.getLocalPlayer();
    if (this.textGizmo && data.id === localPlayer.id) {
      this.textGizmo.text.set(`Coins: ${data.coins}`);
    }
  }
}

Component.register(PlayerDataDisplay);