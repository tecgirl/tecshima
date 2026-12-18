import * as hz from 'horizon/core';

// Execution mode: DEFAULT
// Attach to the Trigger gizmo that covers the whole zero-g area,
// including the spawn point players arrive at.
// Entering the zone: gravity 0, and the player is handed a thruster object
// from FloatThrusterHolder (which starts their FloatThruster script).
// Leaving the zone: normal gravity, and the thruster object is taken back.
// Optional: drag audio gizmos into the sound slots. While a player is in the
// zone they hear one sound picked at random, and when it ends another random
// one starts. Each audio gizmo needs "Send Audio Complete" ON and Loop OFF.
class FloatZone extends hz.Component<typeof FloatZone> {
  static propsDefinition = {
    normalGravity: { type: hz.PropTypes.Number, default: 9.81 },
    thrusterHolder: { type: hz.PropTypes.Entity },
    sound: { type: hz.PropTypes.Entity },
    sound2: { type: hz.PropTypes.Entity },
    sound3: { type: hz.PropTypes.Entity },
    soundFade: { type: hz.PropTypes.Number, default: 0.5 },
  };

  // Players currently in the zone, which sound slot each one is hearing,
  // and which thruster object each one has been handed.
  private playersInZone = new Map<number, hz.Player>();
  private listening = new Map<number, number>();
  private thrusters = new Map<number, hz.Entity>();

  start() {
    console.log('FloatZone started on', this.entity.name.get());
    if (!this.props.thrusterHolder) {
      console.log('FloatZone: thrusterHolder slot is empty, thrusters will not be handed out');
    }

    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnPlayerEnterTrigger,
      (player: hz.Player) => {
        console.log('FloatZone:', player.name.get(), 'entered');
        player.gravity.set(0);
        this.playersInZone.set(player.id, player);
        this.giveThruster(player);
        this.playRandomSound(player, -1);
      }
    );

    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnPlayerExitTrigger,
      (player: hz.Player) => {
        console.log('FloatZone:', player.name.get(), 'left');
        player.gravity.set(this.props.normalGravity);
        this.takeThruster(player);
        this.forget(player);
        this.stopSounds(player);
      }
    );

    // If someone leaves the world while still in the zone, free their thruster.
    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnPlayerExitWorld,
      (player: hz.Player) => {
        this.takeThruster(player);
        this.forget(player);
      }
    );

    // When a sound finishes, start a new random one for whoever was hearing it.
    this.slots().forEach((slot, index) => {
      if (!slot) return;
      this.connectCodeBlockEvent(slot, hz.CodeBlockEvents.OnAudioCompleted, () => {
        this.onSoundFinished(index);
      });
    });
  }

  // ---------- Thruster handout ----------

  // Hands the player the first thruster object nobody is using.
  private giveThruster(player: hz.Player) {
    if (!this.props.thrusterHolder || this.thrusters.has(player.id)) return;
    const inUse = new Set<hz.Entity>(this.thrusters.values());
    const free = this.props.thrusterHolder.children.get().find((child) => !inUse.has(child));
    if (!free) {
      console.log('FloatZone: no free thruster object for', player.name.get());
      return;
    }
    this.thrusters.set(player.id, free);
    free.owner.set(player);
    console.log('FloatZone: gave', free.name.get(), 'to', player.name.get());
  }

  // Takes the player's thruster object back so its script stops on their device.
  private takeThruster(player: hz.Player) {
    const thruster = this.thrusters.get(player.id);
    if (!thruster) return;
    this.thrusters.delete(player.id);
    thruster.owner.set(this.world.getServerPlayer());
    console.log('FloatZone: took', thruster.name.get(), 'back from', player.name.get());
  }

  // ---------- Sounds ----------

  private slots(): (hz.Entity | undefined)[] {
    return [this.props.sound, this.props.sound2, this.props.sound3];
  }

  private forget(player: hz.Player) {
    this.playersInZone.delete(player.id);
    this.listening.delete(player.id);
  }

  // Plays one random filled slot for this player, skipping the slot in "avoid"
  // (the one they just heard) unless it is the only one filled.
  private playRandomSound(player: hz.Player, avoid: number) {
    const slots = this.slots();
    const choices: number[] = [];
    slots.forEach((slot, index) => {
      if (slot && index !== avoid) choices.push(index);
    });
    if (choices.length === 0 && avoid >= 0 && slots[avoid]) choices.push(avoid);
    if (choices.length === 0) return;

    const pick = choices[Math.floor(Math.random() * choices.length)];
    this.listening.set(player.id, pick);
    slots[pick]!.as(hz.AudioGizmo).play({ fade: this.props.soundFade, players: [player] });
  }

  private onSoundFinished(index: number) {
    const ids: number[] = [];
    this.listening.forEach((slotIndex, playerId) => {
      if (slotIndex === index) ids.push(playerId);
    });
    for (const id of ids) {
      const player = this.playersInZone.get(id);
      if (player) this.playRandomSound(player, index);
    }
  }

  // Stops every sound slot for this player.
  private stopSounds(player: hz.Player) {
    for (const slot of this.slots()) {
      slot?.as(hz.AudioGizmo).stop({ fade: this.props.soundFade, players: [player] });
    }
  }
}

hz.Component.register(FloatZone);
