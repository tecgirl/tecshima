import { Component, PropTypes, Entity, AudioGizmo, AudioOptions } from 'horizon/core';

export class RandomSoundPlayer extends Component<typeof RandomSoundPlayer> {
  static propsDefinition = {
    sound1: { type: PropTypes.Entity },
    sound2: { type: PropTypes.Entity },
    sound3: { type: PropTypes.Entity },
    sound4: { type: PropTypes.Entity },
    sound5: { type: PropTypes.Entity },
    sound6: { type: PropTypes.Entity },
    sound7: { type: PropTypes.Entity },
    sound8: { type: PropTypes.Entity },
    minDelay: { type: PropTypes.Number, default: 1 },
    maxDelay: { type: PropTypes.Number, default: 5 },
    audioSpread: { type: PropTypes.Number, default: 0 },
  };

  private soundGizmos: AudioGizmo[] = [];

  override start() {
    // Collect all valid sound entities from props into an array of AudioGizmos.
    const soundProps = [
      this.props.sound1,
      this.props.sound2,
      this.props.sound3,
      this.props.sound4,
      this.props.sound5,
      this.props.sound6,
      this.props.sound7,
      this.props.sound8,
    ];

    for (const prop of soundProps) {
      if (prop) {
        const gizmo = prop.as(AudioGizmo);
        if (gizmo) {
          this.soundGizmos.push(gizmo);
        }
      }
    }

    if (this.soundGizmos.length > 0) {
      this.playAndScheduleNext();
    } else {
      console.warn(
        'RandomSoundPlayer: No sound entities have been assigned in the properties.',
      );
    }
  }

  private playAndScheduleNext() {
    const randomIndex = Math.floor(Math.random() * this.soundGizmos.length);
    const soundToPlay = this.soundGizmos[randomIndex];

    // Play the sound with the specified spread.
    // The 'spread' property is used here as per the user's correction.
    soundToPlay.play({ spread: this.props.audioSpread } as any);

    const min = Math.min(this.props.minDelay, this.props.maxDelay);
    const max = Math.max(this.props.minDelay, this.props.maxDelay);
    const delayInMs = (Math.random() * (max - min) + min) * 1000;

    this.async.setTimeout(() => {
      this.playAndScheduleNext();
    }, delayInMs);
  }
}

Component.register(RandomSoundPlayer);