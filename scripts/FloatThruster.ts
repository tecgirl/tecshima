import * as hz from 'horizon/core';

// Execution mode: LOCAL
// Attach to each child object under FloatThrusterHolder.
// FloatZone hands this object to a player when they enter the zone trigger
// and takes it back when they leave, so this script only runs on a player's
// device while they are inside the zone.
// Stands down while the player has an EXO_JETPACK equipped, so the two never
// write to the player's movement at the same time.
class FloatThruster extends hz.Component<typeof FloatThruster> {
  static propsDefinition = {
    thrust: { type: hz.PropTypes.Number, default: 4 },
    drag: { type: hz.PropTypes.Number, default: 0.5 },
  };

  private boost?: hz.PlayerInput;
  private boosting = false;
  private active = false;
  private jetpackEquipped = false;

  start() {
    const player = this.entity.owner.get();
    // Unowned copy (world start, or after the player leaves the zone): do nothing.
    if (player === this.world.getServerPlayer()) return;
    console.log('FloatThruster started for', player.name.get(), 'on', this.entity.name.get());

    this.connectLocalBroadcastEvent(hz.World.onUpdate, (data: { deltaTime: number }) => {
      const jetpack = this.hasJetpack(player);
      if (jetpack !== this.jetpackEquipped) {
        this.jetpackEquipped = jetpack;
        console.log('FloatThruster: jetpack', jetpack ? 'equipped, standing down' : 'removed, resuming');
      }

      this.setActive(!jetpack);
      if (!this.active) return;

      const v = player.velocity.get();
      const push = this.boosting
        ? player.head.forward.get().mul(this.props.thrust)
        : v.mul(-this.props.drag);
      player.velocity.set(v.add(push.mul(data.deltaTime)));
    });
  }

  // True while this player has an EXO_JETPACK equipped. Reads the registry
  // that EXO_JETPACK already maintains; that script is not modified.
  private hasJetpack(player: hz.Player): boolean {
    const registry = (globalThis as any).GLOBAL_JETPACK_REGISTRY;
    return !!registry && typeof registry.has === 'function' && registry.has(player.id);
  }

  private setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    console.log('FloatThruster', on ? 'ON' : 'OFF');

    if (on) {
      // Take over the Jump button while floating.
      this.boost = hz.PlayerControls.connectLocalInput(
        hz.PlayerInputAction.Jump,
        hz.ButtonIcon.Jump,
        this
      );
      this.boost.registerCallback((_action, pressed) => {
        this.boosting = pressed;
      });
    } else {
      // Give the Jump button back.
      this.boost?.disconnect();
      this.boost = undefined;
      this.boosting = false;
    }
  }

  // Runs when FloatZone takes the object back: release the Jump button.
  override dispose() {
    this.setActive(false);
    super.dispose();
  }
}

hz.Component.register(FloatThruster);
