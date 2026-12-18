import { Component, PropTypes, Entity, Player, CodeBlockEvents, AudioGizmo } from 'horizon/core';

/**
 * This component plays up to 6 sounds simultaneously when a player enters
 * a trigger zone. It includes a cooldown to prevent the sounds from
 * playing too frequently.
 */
export class ProximitySoundPlayer extends Component<typeof ProximitySoundPlayer> {
  // Define the properties that can be set in the Horizon Worlds editor.
  static propsDefinition = {
    // Up to 6 AudioGizmo entities to play together when the trigger fires.
    sound1: { type: PropTypes.Entity },
    sound2: { type: PropTypes.Entity },
    sound3: { type: PropTypes.Entity },
    sound4: { type: PropTypes.Entity },
    sound5: { type: PropTypes.Entity },
    sound6: { type: PropTypes.Entity },
    // The cooldown duration in seconds before the sounds can be triggered again.
    cooldownInSeconds: { type: PropTypes.Number, default: 30.0 },
  };

  private audioGizmos: AudioGizmo[] = [];
  private isOnCooldown: boolean = false;

  override preStart() {
    // Connect to the trigger event. When a player enters, the onPlayerEnter method is called.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player)
    );
  }

  override start() {
    // Gather all assigned sound slots, cast each to AudioGizmo, and keep only valid ones.
    const soundProps = [
      this.props.sound1,
      this.props.sound2,
      this.props.sound3,
      this.props.sound4,
      this.props.sound5,
      this.props.sound6,
    ];

    this.audioGizmos = soundProps
      .filter((entity): entity is Entity => !!entity)
      .map((entity) => entity.as(AudioGizmo))
      .filter((gizmo): gizmo is AudioGizmo => !!gizmo);

    // Log a warning if none of the sound slots resolved to a valid AudioGizmo.
    if (this.audioGizmos.length === 0) {
      console.warn("ProximitySoundPlayer: No valid AudioGizmo entities assigned to sound1-sound6.");
    }
  }

  private onPlayerEnter(player: Player) {
    // Do nothing if on cooldown or if there are no valid audio gizmos.
    if (this.isOnCooldown || this.audioGizmos.length === 0) {
      return;
    }

    // Play every assigned sound at the same time.
    for (const gizmo of this.audioGizmos) {
      gizmo.play();
    }

    // Activate the cooldown.
    this.isOnCooldown = true;
    const cooldownMs = this.props.cooldownInSeconds * 1000;

    // Set a timer to reset the cooldown after the specified duration.
    this.async.setTimeout(() => {
      this.isOnCooldown = false;
    }, cooldownMs);
  }
}

// Register the component with the Horizon Worlds system so it can be used on entities.
Component.register(ProximitySoundPlayer);