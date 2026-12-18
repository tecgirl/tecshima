import { Component, PropTypes, Entity, AudioGizmo, CodeBlockEvents, Player } from 'horizon/core';

/**
 * Plays one of three random sounds at random intervals.
 * Sound playback can be paused and resumed via public methods.
 */
export class ChickenController extends Component<typeof ChickenController> {
  static propsDefinition = {
    sound1: { type: PropTypes.Entity },
    sound2: { type: PropTypes.Entity },
    sound3: { type: PropTypes.Entity },
    minDelay: { type: PropTypes.Number, default: 1 },
    maxDelay: { type: PropTypes.Number, default: 5 },
    audioSpread: { type: PropTypes.Number, default: 0 },
  };

  private soundGizmos: AudioGizmo[] = [];
  private isPaused: boolean = false;
  private soundTimeoutId?: number;

  override preStart() {
    // Connect to grab and release events to control sound playback.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabStart,
      () => this.onGrab()
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabEnd,
      () => this.onRelease()
    );
  }

  override start() {
    // Collect all valid sound entities from props and cast them to AudioGizmos.
    const soundProps = [
      this.props.sound1,
      this.props.sound2,
      this.props.sound3,
    ];

    for (const prop of soundProps) {
      if (prop) {
        const gizmo = prop.as(AudioGizmo);
        if (gizmo) {
          this.soundGizmos.push(gizmo);
        }
      }
    }

    // If there are sounds available, start the random playback loop.
    if (this.soundGizmos.length > 0) {
      this.scheduleNextSound();
    } else {
      console.warn(
        'ChickenController: No sound entities have been assigned in the properties.',
      );
    }
  }

  /**
   * Pauses all sound playback and cancels any scheduled sounds.
   */
  public pause() {
    this.isPaused = true;
    // Stop any currently playing sounds.
    this.soundGizmos.forEach(sound => sound.stop());
    // Cancel the next scheduled sound.
    if (this.soundTimeoutId !== undefined) {
      this.async.clearTimeout(this.soundTimeoutId);
      this.soundTimeoutId = undefined;
    }
  }

  /**
   * Resumes the random sound playback scheduling.
   */
  public resume() {
    this.isPaused = false;
    // Resume playing sounds after a short delay.
    this.scheduleNextSound();
  }

  private onGrab() {
    this.pause();
  }

  private onRelease() {
    this.resume();
  }

  private scheduleNextSound() {
    // Don't schedule a new sound if paused or if there are no sounds.
    if (this.isPaused || this.soundGizmos.length === 0) {
      return;
    }

    // Calculate a random delay within the specified min/max range.
    const min = Math.min(this.props.minDelay, this.props.maxDelay);
    const max = Math.max(this.props.minDelay, this.props.maxDelay);
    const delayInMs = (Math.random() * (max - min) + min) * 1000;

    // Set a timer to play the next sound.
    this.soundTimeoutId = this.async.setTimeout(() => {
      this.playSound();
    }, delayInMs);
  }

  private playSound() {
    // If paused while the timeout was waiting, do nothing.
    if (this.isPaused) {
      return;
    }

    // Select a random sound from the array.
    const randomIndex = Math.floor(Math.random() * this.soundGizmos.length);
    const soundToPlay = this.soundGizmos[randomIndex];

    // Play the sound with the specified spread.
    soundToPlay.play({ spread: this.props.audioSpread } as any);

    // Schedule the next sound to continue the loop.
    this.scheduleNextSound();
  }

  override dispose() {
    // Clean up the timer when the component is destroyed.
    if (this.soundTimeoutId !== undefined) {
      this.async.clearTimeout(this.soundTimeoutId);
    }
  }
}

Component.register(ChickenController);