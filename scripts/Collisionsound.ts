import * as hz from 'horizon/core';

/**
 * CollisionSound v1.2.0
 *
 * Plays a sound when this entity collides with an entity that has a given tag.
 * Attach to the object that should detect the collision.
 *
 * Changes in v1.2.0:
 *  - Removed debug logging and the "debug" property
 *  - Kept a single start-up warning if no sound entity is assigned
 */

class CollisionSound extends hz.Component<typeof CollisionSound> {
  static propsDefinition = {
    // Tag the other object must have for the sound to play
    targetTag: { type: hz.PropTypes.String, default: 'target' },
    // Sound to play: drag an audio entity from the Hierarchy into this slot
    sfx: { type: hz.PropTypes.Entity },
    // Minimum seconds between plays, so one bouncy impact doesn't spam the sound
    cooldownSeconds: { type: hz.PropTypes.Number, default: 0.2 },
  };

  private lastPlayedAt = 0;

  preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnEntityCollision,
      (collidedWith: hz.Entity) => this.onCollision(collidedWith),
    );
  }

  start() {
    if (this.props.sfx === undefined) {
      console.warn('[CollisionSound] No sfx entity assigned, so nothing will play.');
    }
  }

  private onCollision(collidedWith: hz.Entity) {
    if (!collidedWith.tags.get().includes(this.props.targetTag)) {
      return;
    }

    const now = Date.now();
    if (now - this.lastPlayedAt < this.props.cooldownSeconds * 1000) {
      return;
    }
    this.lastPlayedAt = now;

    this.props.sfx?.as(hz.AudioGizmo)?.play();
  }
}

hz.Component.register(CollisionSound);
