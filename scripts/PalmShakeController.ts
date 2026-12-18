import { Component, PropTypes, Entity, Player, CodeBlockEvents, AudioGizmo, World, EventSubscription, EntityInteractionMode, PhysicalEntity, PhysicsForceMode, Quaternion, Vec3 } from 'horizon/core';

/**
 * PalmShakeController - version 1.1.1
 *
 * Change history:
 *  1.1.1 - Start-up message says how many coconuts have the tag before the distance check,
 *          and how far away the nearest one is, to show which of the two found nothing.
 *  1.1.0 - 'coconutRadius': each palm only takes the tagged coconuts within this distance of
 *          its trunk, so several palms can share one 'coconut' tag.
 *  1.0.0 - First version: palm sways when shaken and drops a few coconuts per shake.
 *
 * Attach this script to a Trigger gizmo placed around the base of the palm, reaching the
 * ground so a walking player passes through it. When a player enters, the palm sways and a
 * few coconuts fall. Walk out and back in to shake it again.
 *
 * Scene setup:
 *  - Palm: Motion = Animated. The sway rotates it around its pivot, so the pivot should be at
 *    the base of the trunk. If it isn't, group the palm under an empty object at the base and
 *    put that group in the 'palm' slot instead.
 *  - Coconuts: Motion = Interactive, Interaction = Grabbable, each tagged with 'coconutTag'.
 *    Keep them as separate objects, not grouped under the palm. Several palms can share the
 *    same tag: each palm takes only the coconuts within 'coconutRadius' of its trunk. If two
 *    palms are close enough to reach each other's coconuts, lower the radius, or give each
 *    palm's coconuts their own tag instead.
 *  - Trigger gizmo: set to detect players.
 */
export class PalmShakeController extends Component<typeof PalmShakeController> {
  static propsDefinition = {
    palm: { type: PropTypes.Entity },
    shakeSound: { type: PropTypes.Entity },                       // optional Audio gizmo, e.g. rustling fronds
    coconutTag: { type: PropTypes.String, default: 'coconut' },   // can be shared by several palms
    coconutRadius: { type: PropTypes.Number, default: 4 },        // metres from the trunk, measured across the ground; 0 = every tagged coconut
    coconutsPerShake: { type: PropTypes.Number, default: 2 },     // 0 = drop them all at once
    shakeAngle: { type: PropTypes.Number, default: 3 },           // max sway in degrees
    shakeDuration: { type: PropTypes.Number, default: 1.2 },      // seconds
    swaysPerSecond: { type: PropTypes.Number, default: 2.5 },     // palms sway slower than small trees
    dropSpreadMs: { type: PropTypes.Number, default: 600 },       // coconuts release at random times within this window
    nudgeSpeed: { type: PropTypes.Number, default: 0.4 },         // outward push in m/s to clear the trunk
    resetAfterSeconds: { type: PropTypes.Number, default: 0 },    // 0 = coconuts never return to the palm
  };

  static readonly VERSION = '1.1.1';

  private readonly WAKE_SPEED = 0.05;        // tiny downward push so a released coconut always starts moving
  private readonly WAKE_CHECK_MS = 400;      // how long to wait before checking a released coconut actually fell
  private readonly WAKE_RETRIES = 2;

  private audioGizmo?: AudioGizmo;
  private coconuts: Entity[] = [];
  private homePositions: Vec3[] = [];
  private homeRotations: Quaternion[] = [];
  private onPalm: Set<bigint> = new Set();   // coconuts still up in the palm
  private palmRestRotation: Quaternion | null = null;
  private updateSubscription: EventSubscription | null = null;
  private shakeTimeLeft: number = 0;

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player)
    );
  }

  override start() {
    console.log(`PalmShakeController v${PalmShakeController.VERSION} started.`);

    if (!this.props.palm) {
      console.warn("PalmShakeController: 'palm' prop is not set.");
      return;
    }
    this.palmRestRotation = this.props.palm.rotation.get();

    // The sound is optional, so there is no warning if the slot is left empty.
    if (this.props.shakeSound) {
      this.audioGizmo = this.props.shakeSound.as(AudioGizmo);
    }

    // Take only the tagged coconuts near this palm. Distance is measured across the ground,
    // so height in the crown doesn't count against it.
    const palmBase = this.props.palm.position.get();
    const radius = this.props.coconutRadius;
    const tagged = this.world.getEntitiesWithTags([this.props.coconutTag]);
    let nearest = Infinity;
    this.coconuts = tagged.filter((coconut) => {
      const p = coconut.position.get();
      const dx = p.x - palmBase.x;
      const dz = p.z - palmBase.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      nearest = Math.min(nearest, distance);
      return radius <= 0 || distance <= radius;
    });
    const palmName = this.props.palm.name.get();
    console.log(`PalmShakeController on '${palmName}': ${tagged.length} objects have the tag '${this.props.coconutTag}'; ` +
      `${this.coconuts.length} of them are within ${radius > 0 ? `${radius} m` : 'any distance'} and will be held.`);
    if (tagged.length > 0 && this.coconuts.length === 0) {
      console.warn(`PalmShakeController: the nearest '${this.props.coconutTag}' is ${nearest.toFixed(2)} m from '${palmName}' ` +
        `(measured from its pivot at ${palmBase.x.toFixed(2)}, ${palmBase.y.toFixed(2)}, ${palmBase.z.toFixed(2)}). ` +
        `Raise 'coconutRadius' above that, or set it to 0.`);
    }
    if (this.coconuts.length === 0) {
      console.warn(`PalmShakeController: no entities found with tag '${this.props.coconutTag}'.`);
    }

    // Coconuts hang in the crown with nothing under them, so hold each one in place
    // (Grabbable, physics paused) until the palm is shaken.
    this.coconuts.forEach((coconut) => {
      this.homePositions.push(coconut.position.get());
      this.homeRotations.push(coconut.rotation.get());
      coconut.interactionMode.set(EntityInteractionMode.Grabbable);
      this.onPalm.add(coconut.id);

      // A coconut picked straight off the palm gets physics back when it's let go,
      // otherwise it would float wherever the player dropped it.
      this.connectCodeBlockEvent(coconut, CodeBlockEvents.OnGrabEnd, () => this.onCoconutLetGo(coconut));
    });
  }

  private onCoconutLetGo(coconut: Entity) {
    if (!this.onPalm.has(coconut.id)) {
      return;
    }
    this.onPalm.delete(coconut.id);
    this.releaseCoconut(coconut, null);
  }

  private onPlayerEnter(player: Player) {
    if (!this.props.palm || !this.palmRestRotation) {
      return;
    }
    // Ignore new shakes while one is already running.
    if (this.updateSubscription) {
      return;
    }

    console.log(`Palm shaken by '${player.name.get()}' (${this.onPalm.size} coconuts left).`);
    this.startShake();
    this.dropCoconuts();
  }

  private startShake() {
    this.shakeTimeLeft = this.props.shakeDuration;

    if (this.audioGizmo) {
      this.audioGizmo.play();
    }

    this.updateSubscription = this.connectLocalBroadcastEvent(
      World.onUpdate,
      (data: { deltaTime: number }) => this.updateShake(data.deltaTime)
    );
  }

  private updateShake(deltaTime: number) {
    if (!this.props.palm || !this.palmRestRotation) {
      return;
    }

    this.shakeTimeLeft -= deltaTime;

    if (this.shakeTimeLeft <= 0) {
      // Sway finished: put the palm back exactly where it started.
      this.props.palm.rotation.set(this.palmRestRotation);
      if (this.updateSubscription) {
        this.updateSubscription.disconnect();
        this.updateSubscription = null;
      }
      return;
    }

    const duration = Math.max(0.01, this.props.shakeDuration);
    const elapsed = duration - this.shakeTimeLeft;
    const falloff = this.shakeTimeLeft / duration; // 1 at the start, fading to 0
    const phase = elapsed * Math.PI * 2 * this.props.swaysPerSecond;

    // A slow lean one way and back, with a smaller side-to-side drift so it isn't a straight swing.
    const angleZ = Math.sin(phase) * this.props.shakeAngle * falloff;
    const angleX = Math.sin(phase * 0.7 + 1) * this.props.shakeAngle * 0.4 * falloff;

    const sway = Quaternion.fromEuler(new Vec3(angleX, 0, angleZ));
    this.props.palm.rotation.set(Quaternion.mul(sway, this.palmRestRotation));
  }

  private dropCoconuts() {
    if (!this.props.palm || this.onPalm.size === 0) {
      return;
    }
    const palmPosition = this.props.palm.position.get();

    // Pick which coconuts fall this time: a random few, or all of them.
    const remaining = this.coconuts.filter((coconut) => this.onPalm.has(coconut.id));
    const howMany = this.props.coconutsPerShake > 0
      ? Math.min(Math.floor(this.props.coconutsPerShake), remaining.length)
      : remaining.length;
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }

    remaining.slice(0, howMany).forEach((coconut) => {
      this.onPalm.delete(coconut.id);
      const releaseDelay = Math.random() * this.props.dropSpreadMs;
      this.async.setTimeout(() => this.releaseCoconut(coconut, palmPosition), releaseDelay);
    });

    // Once the last coconut is down, start the countdown to put them all back.
    if (this.onPalm.size === 0 && this.props.resetAfterSeconds > 0) {
      this.async.setTimeout(() => this.resetCoconuts(), this.props.resetAfterSeconds * 1000);
    }
  }

  /**
   * Hands a coconut back to physics. With a palm position it is pushed away from the trunk;
   * without one (let go by a player) it just gets a tiny push to make sure it starts falling.
   */
  private releaseCoconut(coconut: Entity, palmPosition: Vec3 | null) {
    coconut.interactionMode.set(EntityInteractionMode.Both);
    // In case it floated in FloatZone before being reset to the palm.
    coconut.as(PhysicalEntity).gravityEnabled.set(true);
    const releasedAt = coconut.position.get();

    // Give physics a moment to take over before pushing.
    this.async.setTimeout(() => {
      this.pushCoconut(coconut, palmPosition);
      this.async.setTimeout(() => this.checkCoconutFell(coconut, releasedAt, palmPosition, this.WAKE_RETRIES), this.WAKE_CHECK_MS);
    }, 50);
  }

  /**
   * A push sent before physics has fully taken over can be ignored, leaving the coconut
   * hanging in the air. If it hasn't moved, switch physics on again and push again.
   */
  private checkCoconutFell(coconut: Entity, releasedAt: Vec3, palmPosition: Vec3 | null, retriesLeft: number) {
    if (this.onPalm.has(coconut.id)) {
      return; // reset to the palm in the meantime
    }
    const now = coconut.position.get();
    const dx = now.x - releasedAt.x;
    const dy = now.y - releasedAt.y;
    const dz = now.z - releasedAt.z;
    if (dx * dx + dy * dy + dz * dz > 0.0001) {
      return; // moved at least 1 cm, so it's falling
    }
    if (retriesLeft <= 0) {
      console.warn(`PalmShakeController: coconut '${coconut.name.get()}' did not start falling.`);
      return;
    }
    coconut.interactionMode.set(EntityInteractionMode.Both);
    this.async.setTimeout(() => {
      this.pushCoconut(coconut, palmPosition);
      this.async.setTimeout(() => this.checkCoconutFell(coconut, releasedAt, palmPosition, retriesLeft - 1), this.WAKE_CHECK_MS);
    }, 50);
  }

  private pushCoconut(coconut: Entity, palmPosition: Vec3 | null) {
    let dirX = 0;
    let dirZ = 0;
    let speed = 0;

    if (palmPosition && this.props.nudgeSpeed > 0) {
      // Horizontal direction from the trunk out to the coconut.
      const coconutPosition = coconut.position.get();
      dirX = coconutPosition.x - palmPosition.x;
      dirZ = coconutPosition.z - palmPosition.z;
      const length = Math.sqrt(dirX * dirX + dirZ * dirZ);

      if (length > 0.001) {
        dirX /= length;
        dirZ /= length;
      } else {
        // Coconut is right above the trunk's centre line: pick a random direction.
        const randomAngle = Math.random() * Math.PI * 2;
        dirX = Math.cos(randomAngle);
        dirZ = Math.sin(randomAngle);
      }
      speed = this.props.nudgeSpeed * (0.5 + Math.random() * 0.5);
    }

    // Always include a tiny downward push, which also wakes a coconut physics has left resting.
    coconut.as(PhysicalEntity).applyForce(
      new Vec3(dirX * speed, -this.WAKE_SPEED, dirZ * speed),
      PhysicsForceMode.VelocityChange
    );
  }

  /**
   * Public method to put every coconut back in the palm.
   * Runs automatically once the palm is bare if 'resetAfterSeconds' is above 0, and can be
   * called from other scripts.
   */
  public resetCoconuts() {
    this.coconuts.forEach((coconut, index) => {
      coconut.collidable.set(true);
      coconut.visible.set(true);
      coconut.interactionMode.set(EntityInteractionMode.Grabbable);
      coconut.position.set(this.homePositions[index]);
      coconut.rotation.set(this.homeRotations[index]);
      this.onPalm.add(coconut.id);
    });
    console.log("Coconuts returned to the palm.");
  }

  override dispose() {
    if (this.updateSubscription) {
      this.updateSubscription.disconnect();
    }
  }
}

Component.register(PalmShakeController);