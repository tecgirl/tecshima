// FloatingSway.ts — v1.3.0
// Tecshima: makes the court (and everything parented to it) gently bob and sway,
// as if held up by the balloons. Attach to the TOP-LEVEL object (or group) that
// holds the court, hoops, scoreboard and balloons — not to anything inside a group.
//
// v1.3.0 — Console logging: version on start, which object the script moves and
//          its parent, which balls are wired, grab/release, settled/resuming.
//          Warns if the script is on an object that sits inside another object
//          (the likely cause of "needs to be a physical ungrouped entity or a
//          group entity"). New `logEvents` checkbox to turn logs off later.
// v1.2.0 — Stops sending position/rotation updates once the court has settled.
//          Faster default settle (0.15 s).
// v1.1.0 — Sway eases to a stop while any player holds a ball, and eases back
//          in after release.
// v1.0.0 — Initial bob / pitch / roll / yaw sway.

import * as hz from 'horizon/core';

const VERSION = '1.3.0';
const TAG = '[FloatingSway]';

class FloatingSway extends hz.Component<typeof FloatingSway> {
  static propsDefinition = {
    // Vertical bob, in meters (0.02 = 2 cm). Keep tiny.
    bobHeight: { type: hz.PropTypes.Number, default: 0.02 },
    bobPeriod: { type: hz.PropTypes.Number, default: 7.0 },     // seconds per cycle

    // Tilt, in degrees. Under ~0.5° reads as "floating" without upsetting VR stomachs.
    enableTilt: { type: hz.PropTypes.Boolean, default: true },
    pitchDegrees: { type: hz.PropTypes.Number, default: 0.35 },
    pitchPeriod: { type: hz.PropTypes.Number, default: 9.3 },
    rollDegrees: { type: hz.PropTypes.Number, default: 0.25 },
    rollPeriod: { type: hz.PropTypes.Number, default: 11.7 },

    // Very slow drift around the vertical axis (degrees). 0 to disable.
    yawDegrees: { type: hz.PropTypes.Number, default: 0.15 },
    yawPeriod: { type: hz.PropTypes.Number, default: 17.0 },

    // Balls that pause the sway while held. Leave unused slots empty.
    ball: { type: hz.PropTypes.Entity },
    ball2: { type: hz.PropTypes.Entity },
    settleTime: { type: hz.PropTypes.Number, default: 0.15 },
    resumeTime: { type: hz.PropTypes.Number, default: 1.5 },

    // v1.3.0 — Console logging on/off.
    logEvents: { type: hz.PropTypes.Boolean, default: true },
  };

  private basePos!: hz.Vec3;
  private baseRot!: hz.Quaternion;
  private t = 0;

  private strength = 1;          // 1 = full sway, 0 = still
  private heldCount = 0;
  private restApplied = false;
  private wasStill = false;      // v1.3.0 — for settled/resuming log lines

  private log(msg: string) {
    if (this.props.logEvents) console.log(`${TAG} ${msg}`);
  }

  private nameOf(e: hz.Entity | undefined | null): string {
    if (!e) return '(none)';
    try { return e.name.get(); } catch { return '(unnamed)'; }
  }

  start() {
    // Always printed, even with logEvents off, so you can see which version runs.
    console.log(`${TAG} v${VERSION} started`);

    // v1.3.0 — Report exactly what this script will move.
    const parent = this.entity.parent.get();
    this.log(`Moving "${this.nameOf(this.entity)}" (parent: ${this.nameOf(parent)})`);
    if (parent) {
      console.warn(
        `${TAG} "${this.nameOf(this.entity)}" sits inside "${this.nameOf(parent)}". ` +
        `Horizon may refuse to move it. Put this script on the top-level object instead.`
      );
    }

    this.basePos = this.entity.position.get();
    this.baseRot = this.entity.rotation.get();
    this.log(
      `Bob ${this.props.bobHeight} m / ${this.props.bobPeriod} s, ` +
      `tilt ${this.props.enableTilt ? 'on' : 'off'}`
    );

    const balls = [this.props.ball, this.props.ball2].filter((b): b is hz.Entity => !!b);
    if (balls.length === 0) {
      this.log('No balls set, so the sway will not pause on grab');
    }
    for (const b of balls) {
      const name = this.nameOf(b);
      this.log(`Pauses while "${name}" is held`);
      this.connectCodeBlockEvent(b, hz.CodeBlockEvents.OnGrabStart, () => {
        this.heldCount++;
        this.log(`"${name}" grabbed (held: ${this.heldCount}), settling`);
      });
      this.connectCodeBlockEvent(b, hz.CodeBlockEvents.OnGrabEnd, () => {
        this.heldCount = Math.max(0, this.heldCount - 1);
        this.log(`"${name}" released (held: ${this.heldCount})`);
      });
    }

    this.connectLocalBroadcastEvent(hz.World.onUpdate, (data: { deltaTime: number }) => {
      const dt = data.deltaTime;
      this.updateStrength(dt);

      // While fully still, write the rest pose once, then stop touching the transform.
      if (this.strength === 0) {
        if (this.restApplied) return;
        this.restApplied = true;
      } else {
        this.restApplied = false;
      }

      this.t += dt * this.strength;
      this.applySway();
    });
  }

  private updateStrength(dt: number) {
    const target = this.heldCount > 0 ? 0 : 1;
    const duration = target === 0 ? this.props.settleTime : this.props.resumeTime;
    const step = duration > 0 ? dt / duration : 1;
    if (this.strength < target) this.strength = Math.min(target, this.strength + step);
    else if (this.strength > target) this.strength = Math.max(target, this.strength - step);

    // v1.3.0 — Log transitions only, never every frame.
    const still = this.strength === 0;
    if (still && !this.wasStill) this.log('Court settled (no movement)');
    if (!still && this.wasStill) this.log('Sway resuming');
    this.wasStill = still;
  }

  private wave(amplitude: number, period: number, phase = 0): number {
    if (period <= 0) return 0;
    return this.strength * amplitude * Math.sin((this.t / period) * Math.PI * 2 + phase);
  }

  private applySway() {
    const p = this.props;

    const y = this.wave(p.bobHeight, p.bobPeriod);
    this.entity.position.set(this.basePos.add(new hz.Vec3(0, y, 0)));

    if (p.enableTilt) {
      const pitch = this.wave(p.pitchDegrees, p.pitchPeriod, 0.8);
      const roll = this.wave(p.rollDegrees, p.rollPeriod, 2.1);
      const yaw = this.wave(p.yawDegrees, p.yawPeriod, 1.3);
      const sway = hz.Quaternion.fromEuler(new hz.Vec3(pitch, yaw, roll), hz.EulerOrder.YXZ);
      this.entity.rotation.set(this.baseRot.mul(sway));
    }
  }
}

hz.Component.register(FloatingSway);