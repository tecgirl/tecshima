import * as hz from 'horizon/core';

/**
 * TrolleyController
 * Drives a train in a straight line between two points. Each trigger is a
 * start/stop control for one direction: step into "to B" to head for B,
 * step into "to A" to head for A, and step into either one while the train
 * is moving to bring it to a stop. Eases in and out of every start and stop,
 * and adds a small speed-dependent sway so it reads like a real trolley.
 *
 * Version history
 *   1.0  straight-line travel, easing, wobble, two triggers
 *   1.1  debug logging
 *   1.2  step-ins during the wait are queued instead of dropped
 *   1.3  logs name the stop and the trigger
 *   1.4  autoReturn (only with a rider in a trigger), warning for triggers left behind
 *   1.5  depart / travel / arrive sounds
 *   1.6  autoReturn always drives B -> A after dwellTime, rider or not
 *   1.7  version number printed at startup; arrival log shows the auto return countdown
 *   1.8  autoReturn runs both ways: the train shuttles A <-> B on its own
 *   2.0  direction triggers (triggerToA / triggerToB) that start and stop the train,
 *        including stopping mid-track and reversing; motion is now speed-based
 *   2.1  trigger diagnostics: every step-in is logged with its direction, plus errors for
 *        an empty or duplicated trigger slot and a warning when both triggers fire at once;
 *        a step-in that does nothing no longer blocks the next one
 *   2.2  automatic mode resumes after a rider stops the train mid-track: it waits
 *        dwellTime, then carries on in the direction it was heading
 *   2.3  brakeSound: plays when a player stops the train with a trigger
 *   2.4  startDelay: in automatic mode the train holds at A until the first player
 *        has entered the world, then waits startDelay seconds before its first departure
 *   2.5  interiorLight: a dynamic light that shimmers, sags when the motors pull away,
 *        and blinks out briefly at random while the car is moving
 */
const VERSION = '2.5';
const PRESS_DEBOUNCE = 1.0; // seconds; a second step-in sooner than this is ignored

class TrolleyController extends hz.Component<typeof TrolleyController> {
  static propsDefinition = {
    train: { type: hz.PropTypes.Entity },       // object to move (defaults to the entity this script is on)
    pointA: { type: hz.PropTypes.Entity },      // start marker (defaults to the train's starting position)
    pointB: { type: hz.PropTypes.Entity },      // end marker
    triggerToA: { type: hz.PropTypes.Entity },  // trigger gizmo: go toward A, or stop if moving
    triggerToB: { type: hz.PropTypes.Entity },  // trigger gizmo: go toward B, or stop if moving

    travelTime: { type: hz.PropTypes.Number, default: 14 }, // seconds for a full uninterrupted trip
    accelTime: { type: hz.PropTypes.Number, default: 3 },   // seconds to reach full speed / to brake to a stop
    dwellTime: { type: hz.PropTypes.Number, default: 5 },   // automatic mode: seconds to wait at each end
    autoReturn: { type: hz.PropTypes.Boolean, default: true }, // automatic mode: shuttle A <-> B on its own
    startDelay: { type: hz.PropTypes.Number, default: 30 },    // automatic mode: seconds to hold at A after the first player arrives in the world

    rollDegrees: { type: hz.PropTypes.Number, default: 0.6 },  // side-to-side lean
    yawDegrees: { type: hz.PropTypes.Number, default: 0.25 },  // nose hunting left/right
    bobHeight: { type: hz.PropTypes.Number, default: 0.008 },  // vertical bounce, in metres
    wobbleRate: { type: hz.PropTypes.Number, default: 1.4 },   // sway cycles per second at full speed

    departSound: { type: hz.PropTypes.Entity },  // audio gizmo: one-shot when the train pulls away from a standstill
    travelSound: { type: hz.PropTypes.Entity },  // audio gizmo: looping sound while the train is moving
    arriveSound: { type: hz.PropTypes.Entity },  // audio gizmo: one-shot for arriving at A or B
    arriveSoundLead: { type: hz.PropTypes.Number, default: 0 }, // seconds before the stop to start the arrival sound
    brakeSound: { type: hz.PropTypes.Entity },   // audio gizmo: one-shot when a player stops the train with a trigger

    interiorLight: { type: hz.PropTypes.Entity },  // dynamic light gizmo inside the car
    flickerAmount: { type: hz.PropTypes.Number, default: 1 },     // 0 = steady light, 1 = normal, 2 = a tired old tram
    flickersPerMinute: { type: hz.PropTypes.Number, default: 6 }, // blink-outs per minute at full speed (rarer when slow, very rare at rest)
  };

  private train!: hz.Entity;
  private posA = hz.Vec3.zero;
  private travelDir = hz.Vec3.forward;
  private baseRot = hz.Quaternion.one;
  private length = 0; // track length in metres
  private cruise = 1; // full speed, metres per second
  private accel = 1;  // metres per second squared

  private dist = 0;        // metres from A along the track
  private vel = 0;         // metres per second; positive is toward B
  private drive = 0;       // commanded direction: 1 toward B, -1 toward A, 0 stop
  private lastDir = 1;     // the direction of the most recent GO, used to resume after a mid-track stop
  private dwellLeft = 0;   // automatic mode: seconds until the next departure (0 = no timer running)
  private awaitingFirstPlayer = false; // automatic mode: holding at A until someone is in the world
  private playerPoll = 0;
  private sincePress = 999;    // seconds since the last step-in that did something
  private sinceAnyStepIn = 999; // seconds since any step-in at all
  private lastStepInDir = 0;
  private phase = 0;
  private arrivePlayed = false;
  private warnedTriggers = false;
  private triggerStarts: { trigger: hz.Entity; pos: hz.Vec3 }[] = [];

  private light: hz.DynamicLightGizmo | null = null;
  private lightBase = 1;      // the intensity set on the gizmo in the editor
  private lightSent = -1;     // last intensity sent, so we only send real changes
  private lightTime = 0;
  private sag = 0;            // 0..1, how much the motors are dragging the voltage down
  private blinkLeft = 0;      // seconds left in the current blink-out
  private blinkSteps: number[] = [];

  start() {
    console.log(`TrolleyController v${VERSION} starting`);
    this.train = this.props.train ?? this.entity;

    if (!this.props.pointB) {
      console.error('TrolleyController: pointB is not assigned.');
      return;
    }

    this.posA = this.props.pointA ? this.props.pointA.position.get() : this.train.position.get();
    const toB = this.props.pointB.position.get().sub(this.posA);
    this.length = toB.magnitude();
    if (this.length < 0.01) {
      console.error('TrolleyController: pointA and pointB are in the same place.');
      return;
    }
    this.travelDir = toB.normalize();
    this.baseRot = this.train.rotation.get();
    this.train.position.set(this.posA);

    // Pick speed and acceleration so an uninterrupted trip takes travelTime.
    const total = Math.max(0.1, this.props.travelTime);
    const ramp = Math.min(Math.max(this.props.accelTime, total * 0.01), total * 0.5);
    this.cruise = this.length / (total - ramp);
    this.accel = this.cruise / ramp;

    if (this.props.interiorLight) {
      this.light = this.props.interiorLight.as(hz.DynamicLightGizmo) ?? null;
      if (this.light) {
        this.lightBase = this.light.intensity.get();
        console.log(`Trolley: interior light found, base intensity ${this.lightBase.toFixed(2)}`);
      } else {
        console.error('Trolley: interiorLight is not a dynamic light gizmo.');
      }
    }

    this.wireTrigger(this.props.triggerToA, -1);
    this.wireTrigger(this.props.triggerToB, 1);

    this.connectLocalBroadcastEvent(hz.World.onUpdate, (data: { deltaTime: number }) =>
      this.update(data.deltaTime),
    );

    const tA = this.props.triggerToA;
    const tB = this.props.triggerToB;
    console.log(`Trolley ready. To A: ${tA?.name.get()}, To B: ${tB?.name.get()}`);
    if (!tA || !tB) {
      console.error('Trolley: triggerToA and triggerToB must BOTH be assigned in the properties panel.');
    } else if (tA.id === tB.id) {
      console.error('Trolley: triggerToA and triggerToB are the SAME gizmo. Assign a different trigger to each slot.');
    } else {
      const gap = tA.position.get().sub(tB.position.get()).magnitude();
      console.log(`Trolley: the two triggers are ${gap.toFixed(2)}m apart (centre to centre)`);
    }

    if (this.props.autoReturn) {
      // Hold at A until a player is actually in the world, so nobody loads in to an empty platform.
      this.awaitingFirstPlayer = true;
      this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerEnterWorld, (_player: hz.Player) =>
        this.firstPlayerArrived(),
      );
      console.log('Trolley: automatic mode, holding at A until the first player enters the world');
    }
  }

  private firstPlayerArrived() {
    if (!this.awaitingFirstPlayer) return;
    this.awaitingFirstPlayer = false;
    this.dwellLeft = Math.max(0.1, this.props.startDelay);
    console.log(`Trolley: first player is in the world, first departure from A in ${this.dwellLeft.toFixed(1)}s`);
  }

  private wireTrigger(trigger: hz.Entity | null | undefined, dir: number) {
    if (!trigger) return;
    this.triggerStarts.push({ trigger, pos: trigger.position.get() });
    this.connectCodeBlockEvent(trigger, hz.CodeBlockEvents.OnPlayerEnterTrigger, (_player: hz.Player) =>
      this.press(dir, trigger.name.get()),
    );
  }

  /** A player stepped into a trigger. Moving: stop. Stopped: go in that trigger's direction. */
  private press(dir: number, triggerName: string) {
    const label = `${triggerName} [the "to ${dir > 0 ? 'B' : 'A'}" trigger]`;
    console.log(`Trolley: STEP-IN on ${label}`);

    if (this.lastStepInDir !== 0 && this.lastStepInDir !== dir && this.sinceAnyStepIn < 0.3) {
      console.warn(
        'Trolley: BOTH triggers fired at almost the same moment, so only the first one counted. ' +
          'Their volumes probably overlap; shrink them or move them apart.',
      );
    }
    this.lastStepInDir = dir;
    this.sinceAnyStepIn = 0;

    if (this.sincePress < PRESS_DEBOUNCE) {
      console.log(`Trolley: ${label} ignored (within ${PRESS_DEBOUNCE}s of the last step-in)`);
      return;
    }

    if (this.drive !== 0) {
      this.sincePress = 0;
      this.drive = 0;
      this.dwellLeft = 0;
      this.playSound(this.props.brakeSound);
      console.log(`Trolley: STOP requested by ${label}`);
      return;
    }

    const alreadyThere = dir > 0 ? this.dist >= this.length - 0.001 : this.dist <= 0.001;
    if (alreadyThere) {
      console.log(`Trolley: ${label} ignored, the train is already at ${dir > 0 ? 'B' : 'A'}`);
      return;
    }
    this.sincePress = 0;
    this.go(dir, label);
  }

  private go(dir: number, reason: string) {
    this.drive = dir;
    this.lastDir = dir;
    this.dwellLeft = 0;
    this.awaitingFirstPlayer = false;
    this.arrivePlayed = false;
    this.stopSound(this.props.brakeSound); // cut the brake sound short if the train is sent off again
    if (this.vel === 0) {
      this.playSound(this.props.departSound);
      this.playSound(this.props.travelSound);
    }
    console.log(`Trolley: GO toward ${dir > 0 ? 'B' : 'A'} (${reason})`);
  }

  private playSound(sound?: hz.Entity | null) {
    sound?.as(hz.AudioGizmo)?.play();
  }

  private stopSound(sound?: hz.Entity | null) {
    sound?.as(hz.AudioGizmo)?.stop();
  }

  private update(rawDt: number) {
    const dt = Math.min(rawDt, 0.1);
    this.sincePress += dt;
    this.sinceAnyStepIn += dt;
    this.updateLight(dt);

    // At rest: only the automatic-mode timer can do anything.
    if (this.drive === 0 && this.vel === 0) {
      if (this.awaitingFirstPlayer) {
        // Backup for the enter-world event: check once a second whether anyone is here yet.
        this.playerPoll += dt;
        if (this.playerPoll >= 1) {
          this.playerPoll = 0;
          if (this.world.getPlayers().length > 0) this.firstPlayerArrived();
        }
        return;
      }
      if (this.dwellLeft > 0) {
        this.dwellLeft -= dt;
        if (this.dwellLeft <= 0) {
          // At an end: head for the other end. Mid-track: carry on the way we were going.
          const atA = this.dist <= 0.001;
          const atB = this.dist >= this.length - 0.001;
          this.go(atA ? 1 : atB ? -1 : this.lastDir, 'automatic');
        }
      }
      return;
    }

    const step = this.accel * dt;
    if (this.drive === 0) {
      // Stop requested: brake smoothly to a halt wherever we are.
      const speed = Math.max(0, Math.abs(this.vel) - step);
      this.vel = Math.sign(this.vel) * speed;
    } else if (this.vel * this.drive < 0) {
      // Still rolling the other way: brake first, then the next frames pull away.
      this.vel += this.drive * step;
      if (this.vel * this.drive > 0) this.vel = 0;
    } else {
      // Speed up toward full speed, but never faster than we can brake before the end of the line.
      const remaining = this.drive > 0 ? this.length - this.dist : this.dist;
      const brakeLimit = Math.max(Math.sqrt(2 * this.accel * Math.max(0, remaining)), this.cruise * 0.02);
      const speed = Math.min(Math.abs(this.vel) + step, this.cruise, brakeLimit);
      this.vel = this.drive * speed;

      const lead = this.props.arriveSoundLead;
      if (!this.arrivePlayed && lead > 0) {
        const brakeDist = (speed * speed) / (2 * this.accel);
        const eta =
          remaining > brakeDist
            ? (remaining - brakeDist) / Math.max(speed, 0.001) + speed / this.accel
            : Math.sqrt((2 * remaining) / this.accel);
        if (eta <= lead) {
          this.arrivePlayed = true;
          this.playSound(this.props.arriveSound);
        }
      }
    }

    this.dist += this.vel * dt;

    if (this.vel > 0 && this.dist >= this.length) return this.arrive(true);
    if (this.vel < 0 && this.dist <= 0) return this.arrive(false);
    if (this.drive === 0 && this.vel === 0) return this.haltMidTrack();

    // Wobble: phase advances with speed, so the sway slows as the car brakes
    // and vanishes at a stop. Mixed frequencies keep it from looking mechanical.
    const speedFrac = Math.min(1, Math.abs(this.vel) / this.cruise);
    this.phase += dt * speedFrac * this.props.wobbleRate * Math.PI * 2;
    const p = this.phase;
    const deg = Math.PI / 180;
    const roll = (Math.sin(p) * 0.7 + Math.sin(p * 2.3 + 1.1) * 0.3) * this.props.rollDegrees * speedFrac * deg;
    const yaw = Math.sin(p * 0.6 + 0.5) * this.props.yawDegrees * speedFrac * deg;
    const bob = Math.sin(p * 1.9) * this.props.bobHeight * speedFrac;

    this.train.position.set(this.trackPoint().add(hz.Vec3.up.mul(bob)));
    this.train.rotation.set(
      hz.Quaternion.fromAxisAngle(this.travelDir, roll)
        .mul(hz.Quaternion.fromAxisAngle(hz.Vec3.up, yaw))
        .mul(this.baseRot),
    );
  }

  /**
   * Interior light flicker, modelled on how a real trolley's lights misbehave:
   *  - a faint constant shimmer from the supply
   *  - a sag when the motors draw hard current pulling away from a stop
   *  - short blink-outs when the trolley pole bounces on the overhead wire, more often at speed
   */
  private updateLight(dt: number) {
    if (!this.light) return;
    const amount = Math.max(0, this.props.flickerAmount);
    this.lightTime += dt;
    const speedFrac = Math.min(1, Math.abs(this.vel) / this.cruise);

    // Motor sag: strongest while accelerating from low speed, eases back as the car gets going.
    const pulling = this.drive !== 0 && this.vel * this.drive >= 0 && speedFrac < 0.98;
    const sagTarget = pulling ? 1 - speedFrac * 0.7 : 0;
    this.sag += (sagTarget - this.sag) * Math.min(1, dt * 4);

    // Blink-outs: random, a few per minute at speed, almost never at rest.
    if (this.blinkLeft <= 0) {
      const perMinute = Math.max(0, this.props.flickersPerMinute) * (0.05 + 0.95 * speedFrac);
      if (amount > 0 && Math.random() < (perMinute / 60) * dt) {
        // A burst of 1-4 quick off/on steps, each 40-120 ms.
        const n = 1 + Math.floor(Math.random() * 4);
        this.blinkSteps = [];
        for (let i = 0; i < n * 2; i++) this.blinkSteps.push(0.04 + Math.random() * 0.08);
        this.blinkLeft = this.blinkSteps.reduce((a, b) => a + b, 0);
      }
    }
    let blinkLevel = 1;
    if (this.blinkLeft > 0) {
      this.blinkLeft -= dt;
      // Walk the steps to find which one we're in: even steps are "off", odd are "back on".
      let t = this.blinkSteps.reduce((a, b) => a + b, 0) - Math.max(0, this.blinkLeft);
      let i = 0;
      while (i < this.blinkSteps.length - 1 && t > this.blinkSteps[i]) t -= this.blinkSteps[i++];
      blinkLevel = i % 2 === 0 ? 0.08 : 0.85;
      if (this.blinkLeft <= 0) blinkLevel = 1;
    }

    // Shimmer: two slow waves and a little fast noise, a few percent either way.
    const tt = this.lightTime;
    const shimmer = Math.sin(tt * 7.3) * 0.015 + Math.sin(tt * 2.1 + 0.7) * 0.01 + (Math.random() - 0.5) * 0.02;

    const level = 1 + shimmer * amount - this.sag * 0.22 * Math.min(amount, 1.5);
    const blended = 1 - (1 - blinkLevel) * Math.min(amount, 1);
    const intensity = Math.max(0, this.lightBase * level * blended);

    if (Math.abs(intensity - this.lightSent) > this.lightBase * 0.01) {
      this.lightSent = intensity;
      this.light.intensity.set(intensity);
    }
  }

  private trackPoint(): hz.Vec3 {
    return this.posA.add(this.travelDir.mul(this.dist));
  }

  private settle() {
    this.vel = 0;
    this.drive = 0;
    this.stopSound(this.props.travelSound);
    this.train.position.set(this.trackPoint());
    this.train.rotation.set(this.baseRot);
  }

  private arrive(atB: boolean) {
    this.dist = atB ? this.length : 0;
    this.settle();
    if (!this.arrivePlayed) this.playSound(this.props.arriveSound);
    this.arrivePlayed = true;
    console.log(`Trolley: ARRIVED at ${atB ? 'B' : 'A'}`);

    if (this.props.autoReturn) {
      this.dwellLeft = Math.max(0.1, this.props.dwellTime);
      console.log(`Trolley: automatic departure for ${atB ? 'A' : 'B'} in ${this.dwellLeft.toFixed(1)}s`);
    }

    if (atB && !this.warnedTriggers) {
      this.warnedTriggers = true;
      for (const t of this.triggerStarts) {
        if (t.trigger.position.get().sub(t.pos).magnitude() < 0.05) {
          console.warn(
            `Trolley: trigger "${t.trigger.name.get()}" did NOT move with the train. Make it a child of the train.`,
          );
        }
      }
    }
  }

  private haltMidTrack() {
    this.settle();
    const pct = Math.round((this.dist / this.length) * 100);
    console.log(`Trolley: STOPPED mid-track, ${pct}% of the way from A to B`);
    if (this.props.autoReturn) {
      this.dwellLeft = Math.max(0.1, this.props.dwellTime);
      console.log(
        `Trolley: automatic mode will continue toward ${this.lastDir > 0 ? 'B' : 'A'} in ${this.dwellLeft.toFixed(1)}s`,
      );
    }
  }
}
hz.Component.register(TrolleyController);
