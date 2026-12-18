import { Component, PropTypes, Entity, Player, CodeBlockEvents, AudioGizmo, DynamicLightGizmo } from 'horizon/core';

export class PlaySoundOnTouch extends Component<typeof PlaySoundOnTouch> {
  static propsDefinition = {
    soundToPlay: { type: PropTypes.Entity },
    lightToToggle: { type: PropTypes.Entity },
    soundToPlayOnExit: { type: PropTypes.Entity },
  };

  private playersInTrigger = new Set<Player>();

  override preStart() {
    // Connect to the trigger enter and exit events
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player)
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerExitTrigger,
      (player: Player) => this.onPlayerExit(player)
    );
  }

  override start() {
    // Ensure the light is off at the start
    if (this.props.lightToToggle) {
      this.props.lightToToggle.as(DynamicLightGizmo)?.enabled.set(false);
    }
  }

  private onPlayerEnter(player: Player) {
    // Add the player to our set to track who is inside
    this.playersInTrigger.add(player);

    // Play the sound only when the first player enters
    if (this.playersInTrigger.size === 1) {
      if (this.props.soundToPlay) {
        const audio = this.props.soundToPlay.as(AudioGizmo);
        if (audio) {
          audio.play();
        } else {
          console.warn("PlaySoundOnTouch: The 'soundToPlay' entity is not an AudioGizmo.");
        }
      }
    }

    // Turn the light on
    if (this.props.lightToToggle) {
      const light = this.props.lightToToggle.as(DynamicLightGizmo);
      if (light) {
        light.enabled.set(true);
      } else {
        console.warn("PlaySoundOnTouch: The 'lightToToggle' entity is not a DynamicLightGizmo.");
      }
    }
  }

  private onPlayerExit(player: Player) {
    // Remove the player from the tracking set
    this.playersInTrigger.delete(player);

    // Only turn off the light and play exit sound if no players are left in the trigger
    if (this.playersInTrigger.size === 0) {
      if (this.props.lightToToggle) {
        const light = this.props.lightToToggle.as(DynamicLightGizmo);
        if (light) {
          light.enabled.set(false);
        }
      }
      if (this.props.soundToPlayOnExit) {
        const exitAudio = this.props.soundToPlayOnExit.as(AudioGizmo);
        if (exitAudio) {
          exitAudio.play();
        } else {
          console.warn("PlaySoundOnTouch: The 'soundToPlayOnExit' entity is not an AudioGizmo.");
        }
      }
    }
  }
}

Component.register(PlaySoundOnTouch);