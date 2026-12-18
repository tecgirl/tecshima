import { Component, PropTypes, Player, CodeBlockEvents } from 'horizon/core';

/**
 * Sets all players' jump height when the world starts and for new players who join.
 */
export class JumpHeightModifier extends Component<typeof JumpHeightModifier> {
  // Define the properties that can be set in the Horizon Worlds editor.
  static propsDefinition = {
    // The jump height to apply to players.
    newJumpHeight: { type: PropTypes.Number, default: 3.0 },
  };

  override preStart() {
    // Connect to the player enter event to handle players who join after the world has started.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterWorld,
      (player: Player) => {
        this.setPlayerJumpHeight(player);
      }
    );
  }

  override start() {
    // Set jump height for all players currently in the world.
    const allPlayers = this.world.getPlayers();
    allPlayers.forEach(player => {
      this.setPlayerJumpHeight(player);
    });
  }

  /**
   * Sets the jumpSpeed for a given player.
   * @param player The player whose jump height will be modified.
   */
  private setPlayerJumpHeight(player: Player) {
    // The jumpSpeed property controls the height of a player's jump.
    player.jumpSpeed.set(this.props.newJumpHeight);
    console.log(`Set jump height for ${player.name.get()} to ${this.props.newJumpHeight}`);
  }
}

// Register the component with the Horizon Worlds system.
Component.register(JumpHeightModifier);