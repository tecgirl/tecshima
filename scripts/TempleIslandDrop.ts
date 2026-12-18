import * as hz from 'horizon/core';

/**
 * Temple Island Drop
 * The island floats raised until the trolley passes through the Torii gate
 * heading toward it WITH at least one player aboard, then it slowly lowers
 * into its resting place.
 *
 * Place the island in the editor where it should END UP (its resting spot).
 * The script raises it on world start.
 */
class TempleIslandDrop extends hz.Component<typeof TempleIslandDrop> {
  static propsDefinition = {
    island: { type: hz.PropTypes.Entity },         // Temple Island (Motion: Animated)
    gate: { type: hz.PropTypes.Entity },           // Torii gate (its center marks the crossing line)
    trolley: { type: hz.PropTypes.Entity },        // the moving trolley
    riderZone: { type: hz.PropTypes.Entity },      // Trigger gizmo parented to the trolley, Trigger On: Players
    islandZone: { type: hz.PropTypes.Entity },     // Trigger gizmo parented to the island, Trigger On: Players
    raiseHeight: { type: hz.PropTypes.Number, default: 12 },   // meters above rest position
    lowerSeconds: { type: hz.PropTypes.Number, default: 6 },   // how long the descent takes
    gateHalfWidth: { type: hz.PropTypes.Number, default: 4 },  // how far off-center still counts as "through" the gate
    reraiseOnReturn: { type: hz.PropTypes.Boolean, default: true }, // lift it again when the trolley heads back out
    riseSound: { type: hz.PropTypes.Entity },      // Sound gizmo played when the island rises (optional)
    fallSound: { type: hz.PropTypes.Entity },      // Sound gizmo played when the island lowers (optional)
    soundFadeOut: { type: hz.PropTypes.Number, default: 0.75 }, // seconds to fade the sound as the island settles
  };

  private riders = new Set<number>();
  private islanders = new Set<number>();   // players standing on the island
  private restPos = hz.Vec3.zero;
  private raisedPos = hz.Vec3.zero;
  private axis = hz.Vec3.zero;   // horizontal direction from gate toward island
  private lastSide = 0;
  private isLowered = false;
  private activeSound?: hz.Entity;   // sound currently playing for the motion in progress
  private anim: { from: hz.Vec3; to: hz.Vec3; t: number; dur: number } | null = null;

  start() {
    const { island, gate, trolley, riderZone } = this.props;
    if (!island || !gate || !trolley || !riderZone) {
      console.error('TempleIslandDrop: assign island, gate, trolley and riderZone in the Properties panel.');
      return;
    }

    // Rest = where you placed it; start raised.
    this.restPos = island.position.get();
    this.raisedPos = this.restPos.add(hz.Vec3.up.mul(this.props.raiseHeight));
    island.position.set(this.raisedPos);

    // Crossing direction: gate -> island, flattened so slopes don't matter.
    const g = gate.position.get();
    const toIsland = new hz.Vec3(this.restPos.x - g.x, 0, this.restPos.z - g.z);
    this.axis = toIsland.normalize();
    this.lastSide = this.sideOfGate(trolley.position.get());

    // Track who is riding the trolley.
    this.connectCodeBlockEvent(riderZone, hz.CodeBlockEvents.OnPlayerEnterTrigger, (p: hz.Player) => {
      this.riders.add(p.id);
    });
    this.connectCodeBlockEvent(riderZone, hz.CodeBlockEvents.OnPlayerExitTrigger, (p: hz.Player) => {
      this.riders.delete(p.id);
    });
    // Track who is standing on the island (optional zone).
    const islandZone = this.props.islandZone;
    if (islandZone) {
      this.connectCodeBlockEvent(islandZone, hz.CodeBlockEvents.OnPlayerEnterTrigger, (p: hz.Player) => {
        this.islanders.add(p.id);
      });
      this.connectCodeBlockEvent(islandZone, hz.CodeBlockEvents.OnPlayerExitTrigger, (p: hz.Player) => {
        this.islanders.delete(p.id);
      });
    }

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (p: hz.Player) => {
      this.riders.delete(p.id);
      this.islanders.delete(p.id);
    });

    this.connectLocalBroadcastEvent(hz.World.onUpdate, (data: { deltaTime: number }) => {
      this.checkCrossing();
      this.stepAnimation(data.deltaTime);
    });
  }

  /** Signed distance of a point past the gate along the gate->island axis (+ = island side). */
  private sideOfGate(pos: hz.Vec3): number {
    const g = this.props.gate!.position.get();
    return (pos.x - g.x) * this.axis.x + (pos.z - g.z) * this.axis.z;
  }

  /** Horizontal distance from the gate's center line (to make sure it went THROUGH the gate). */
  private lateralOffset(pos: hz.Vec3): number {
    const g = this.props.gate!.position.get();
    const off = new hz.Vec3(pos.x - g.x, 0, pos.z - g.z);
    const along = this.axis.mul(off.dot(this.axis));
    return off.sub(along).magnitude();
  }

  private checkCrossing() {
    const pos = this.props.trolley!.position.get();
    const side = this.sideOfGate(pos);
    const throughGate = this.lateralOffset(pos) <= this.props.gateHalfWidth;

    // Crossed toward the island with someone aboard, or someone waiting on the island -> lower it.
    const someoneNeedsIt = this.riders.size > 0 || this.islanders.size > 0;
    if (this.lastSide < 0 && side >= 0 && throughGate && !this.isLowered && someoneNeedsIt) {
      this.isLowered = true;
      this.switchSound(this.props.fallSound, this.props.riseSound);
      this.animateTo(this.restPos, this.props.lowerSeconds);
    }

    // Crossed back out -> raise it again (optional reset for repeat rides).
    if (this.props.reraiseOnReturn && this.lastSide >= 0 && side < 0 && throughGate && this.isLowered) {
      this.isLowered = false;
      this.switchSound(this.props.riseSound, this.props.fallSound);
      this.animateTo(this.raisedPos, this.props.lowerSeconds);
    }

    this.lastSide = side;
  }

  /** Stop the opposite sound (in case of a mid-move reversal) and play the new one. */
  private switchSound(play?: hz.Entity, stop?: hz.Entity) {
    stop?.as(hz.AudioGizmo)?.stop();
    this.activeSound = play;
    play?.as(hz.AudioGizmo)?.play();
  }

  /** Called when the island arrives: end the looping sound with a short fade. */
  private finishSound() {
    this.activeSound?.as(hz.AudioGizmo)?.stop({ fade: this.props.soundFadeOut });
    this.activeSound = undefined;
  }

  private animateTo(target: hz.Vec3, seconds: number) {
    this.anim = {
      from: this.props.island!.position.get(), // start from wherever it is now (handles mid-move reversals)
      to: target,
      t: 0,
      dur: Math.max(0.01, seconds),
    };
  }

  private stepAnimation(dt: number) {
    if (!this.anim) return;
    this.anim.t = Math.min(1, this.anim.t + dt / this.anim.dur);
    const k = this.anim.t * this.anim.t * (3 - 2 * this.anim.t); // smoothstep: gentle start and settle
    this.props.island!.position.set(hz.Vec3.lerp(this.anim.from, this.anim.to, k));
    if (this.anim.t >= 1) {
      this.anim = null;
      this.finishSound();
    }
  }
}

hz.Component.register(TempleIslandDrop);
