import * as hz from 'horizon/core';

// Execution mode: DEFAULT
// Attach to FloatThrusterHolder, whose ONLY children are the objects
// that have the FloatThruster script.
// Gives each player their own thruster object, and reports it in the console.
class FloatThrusterOwner extends hz.Component<typeof FloatThrusterOwner> {
  preStart() {
    // Connected early so the first player to join is never missed.
    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnPlayerEnterWorld,
      (player: hz.Player) => this.assign(player)
    );
  }

  start() {
    console.log(
      'FloatThrusterOwner started with',
      this.entity.children.get().length,
      'thruster objects'
    );
    // Catch anyone who was already in the world before this script started.
    this.world.getPlayers().forEach((player) => this.assign(player));
  }

  private assign(player: hz.Player) {
    const thruster = this.entity.children.get()[player.index.get()];
    if (!thruster) {
      console.log('FloatThrusterOwner: no thruster object for player slot', player.index.get());
      return;
    }
    if (thruster.owner.get() === player) return;
    thruster.owner.set(player);
    console.log('FloatThrusterOwner: gave', thruster.name.get(), 'to', player.name.get());
  }
}

hz.Component.register(FloatThrusterOwner);
