import { Component, PropTypes, Entity, Player, CodeBlockEvents, ParticleGizmo, AudioGizmo } from 'horizon/core';

/**
 * This script manages the visibility of a target particle effect based on whether
 * any players are inside the trigger volume it is attached to. It plays the effect
 * when occupied and stops it when vacant.
 */
export class GraveTriggerController extends Component<typeof GraveTriggerController> {
  // Define the properties that can be set in the Horizon Worlds editor.
  static propsDefinition = {
    // The particle effect entity to control.
    targetEffect: { type: PropTypes.Entity },
    // The sound effect to play when the first player enters.
    soundEffect: { type: PropTypes.Entity },
    // The second sound effect to play when the first player enters.
    soundEffect2: { type: PropTypes.Entity },
  };

  // A set to keep track of players currently inside the trigger.
  private playersInTrigger = new Set<Player>();
  private particleGizmo?: ParticleGizmo;
  private audioGizmo?: AudioGizmo;
  private audioGizmo2?: AudioGizmo;

  override preStart() {
    // Connect to the trigger enter and exit events.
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
    // Ensure the target effect is assigned and cache the gizmo component.
    if (this.props.targetEffect) {
      this.particleGizmo = this.props.targetEffect.as(ParticleGizmo);
      if (this.particleGizmo) {
        // Ensure the effect is stopped initially.
        this.particleGizmo.stop();
      } else {
        console.warn("GraveTriggerController: 'targetEffect' is not a ParticleGizmo.");
      }
    } else {
      console.warn("GraveTriggerController: 'targetEffect' prop is not set.");
    }

    // Cache the first sound effect gizmo component.
    if (this.props.soundEffect) {
      this.audioGizmo = this.props.soundEffect.as(AudioGizmo);
      if (!this.audioGizmo) {
        console.warn("GraveTriggerController: 'soundEffect' is not an AudioGizmo.");
      }
    } else {
      console.warn("GraveTriggerController: 'soundEffect' prop is not set.");
    }

    // Cache the second sound effect gizmo component.
    if (this.props.soundEffect2) {
      this.audioGizmo2 = this.props.soundEffect2.as(AudioGizmo);
      if (!this.audioGizmo2) {
        console.warn("GraveTriggerController: 'soundEffect2' is not an AudioGizmo.");
      }
    }
  }

  private onPlayerEnter(player: Player) {
    // If this is the first player entering, play the effects.
    if (this.playersInTrigger.size === 0) {
      this.particleGizmo?.play();
      this.audioGizmo?.play();
      this.audioGizmo2?.play();
    }
    // Add the entering player to the set.
    this.playersInTrigger.add(player);
  }

  private onPlayerExit(player: Player) {
    // Remove the exiting player from the set.
    this.playersInTrigger.delete(player);
    
    // If this was the last player to leave, stop the particle effect.
    if (this.playersInTrigger.size === 0) {
      this.particleGizmo?.stop();
    }
  }
}

// Register the component with the Horizon Worlds system.
Component.register(GraveTriggerController);