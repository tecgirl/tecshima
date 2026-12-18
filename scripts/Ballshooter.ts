/**
 * BallShooter.ts
 * Version: 1.0.4
 * Requires: Basketball.ts 2.0.0 or later on the ball.
 *
 * Attach to an empty object (not the ball). Script execution mode: Local.
 *
 * While a mobile or desktop player holds the ball, Basketball.ts hands this
 * object to them, so this script runs on that player's own device. It gives
 * them a shoot button, times the hold on their device, and launches the ball
 * from their device the moment they let go. Nothing waits on the server.
 *
 * Shot assist: if the player is roughly facing a hoop, the script works out
 * the arc that lands in that hoop from where they stand. The player's timing
 * decides how close they get: let go inside the sweet spot and the shot is
 * on target, early falls short, late goes long.
 *
 * Changelog
 *   1.0.4  Shoot button back on RightTrigger, the main shot button. The
 *          input and icon are now fields (shootInput, shootIcon) so they can
 *          be changed without editing the script.
 *   1.0.3  Removed the Console lists of input and icon names.
 *   1.0.2  Shoot button moved from RightTrigger to RightSecondary (the F key
 *          on desktop). RightTrigger is the input Horizon's own let-go /
 *          throw button uses while the ball is held, so presses on it never
 *          reached this script. Icon set to Throw, which your editor has.
 *   1.0.1  The Console now lists every input and icon name Horizon offers,
 *          logs each press and release of the shoot button, and says why
 *          a press was ignored. The "ball in hand" check now measures from
 *          the player rather than their hand, which is more forgiving.
 *   1.0.0  First version.
 */
import * as hz from 'horizon/core';

const VERSION = '1.0.4';

// Used if the shootInput field names an input that doesn't exist.
const FALLBACK_INPUT = 'RightSecondary';

// Horizon's gravity, in m/s². The assist assumes the ball's Drag is 0.
const GRAVITY = 9.81;
// Assisted shots always come down into the hoop at least this steeply
// (degrees below level), so close shots drop in instead of hitting the
// rim from underneath on the way up.
const MIN_ENTRY_ANGLE = 35;
const MAX_ARC = 80;
// Closer than this (m, measured along the ground) the shot is left to the
// player: it's dunk range, and no sensible arc fits.
const MIN_ASSIST_DISTANCE = 0.8;
// Late releases change the power this many times more than early ones, so a
// late shot clearly goes long rather than only slightly.
const LATE_MISS_MULTIPLIER = 3;
// The ball must be within this distance (m) of the player to shoot, so a
// press after dropping the ball does nothing.
const MAX_BALL_DISTANCE = 2.5;
// After launching, keep checking each frame that the ball really has the
// intended speed, pushing again if it doesn't, until it has held that speed
// for CONFIRM_FRAMES frames in a row (or MAX_LAUNCH_FRAMES have passed).
const CONFIRM_FRAMES = 2;
const MAX_LAUNCH_FRAMES = 15;
const CONFIRM_SPEED_FRACTION = 0.8;
// Presses this soon after a shot (ms) are ignored.
const SHOT_COOLDOWN_MS = 1000;

class BallShooter extends hz.Component<typeof BallShooter> {
  static propsDefinition = {
    // The basketball.
    ball: { type: hz.PropTypes.Entity },
    // The same hoop objects that are assigned on the ball.
    hoop1: { type: hz.PropTypes.Entity },
    hoop2: { type: hz.PropTypes.Entity },

    // --- Shot assist ---
    // 1 = the arc is worked out for you; 0 = fully manual; in between blends.
    assistStrength: { type: hz.PropTypes.Number, default: 1 },
    // The assist only helps if the hoop is within this many degrees of the
    // way the player is facing.
    assistAngle: { type: hz.PropTypes.Number, default: 40 },
    // Launch angle of assisted shots, in degrees. 50-55 looks natural.
    shotArc: { type: hz.PropTypes.Number, default: 52 },

    // --- Timing ---
    // Seconds of holding that count as a full charge.
    maxChargeSeconds: { type: hz.PropTypes.Number, default: 1 },
    // The sweet spot, as fractions of a full charge. With the defaults,
    // letting go between 0.6 and 0.9 seconds is on target.
    sweetSpotStart: { type: hz.PropTypes.Number, default: 0.6 },
    sweetSpotEnd: { type: hz.PropTypes.Number, default: 0.9 },
    // How much an early or late release changes the power. 0 = timing
    // doesn't matter; higher = less forgiving.
    missStrength: { type: hz.PropTypes.Number, default: 0.5 },
    // Holds shorter than this (seconds) are ignored, so stray taps can't
    // throw the ball.
    minHoldSeconds: { type: hz.PropTypes.Number, default: 0.2 },

    // --- Shots with no hoop in front, or with assist turned down ---
    minShotSpeed: { type: hz.PropTypes.Number, default: 6.5 },
    maxShotSpeed: { type: hz.PropTypes.Number, default: 11 },
    shotPitch: { type: hz.PropTypes.Number, default: 50 },

    // --- Button ---
    // Which input shoots. RightTrigger is the main shot button. If shots go
    // back to dropping at partial power, try RightSecondary (a separate,
    // smaller button; F on desktop).
    shootInput: { type: hz.PropTypes.String, default: 'RightTrigger' },
    // Icon for the button, e.g. Throw, Fire, Aim.
    shootIcon: { type: hz.PropTypes.String, default: 'Throw' },

    // --- Other ---
    // Raise the ball into a shooting pose while charging. Off by default:
    // switching pose mid-hold may be what made the ball leave the hand early.
    useShootPose: { type: hz.PropTypes.Boolean, default: false },
    logEvents: { type: hz.PropTypes.Boolean, default: true },
  };

  private player: hz.Player | undefined = undefined;
  private charging = false;
  private chargeStartTime = 0;
  private lastShotTime = 0;

  start() {
    const owner = this.entity.owner.get();
    if (owner.id === this.world.getServerPlayer().id) {
      // Not handed to anyone yet: nothing to do on the server.
      console.log(`BallShooter script v${VERSION} | waiting for a player`);
      return;
    }
    this.player = owner;

    if (!this.props.ball) {
      console.warn('BallShooter: the ball field is empty, so shooting is off.');
      return;
    }

    const actions = hz.PlayerInputAction as unknown as Record<
      string,
      hz.PlayerInputAction | undefined
    >;
    let actionName = this.props.shootInput;
    let action = actions[actionName];
    if (action === undefined) {
      console.warn(
        `BallShooter: no input called "${actionName}", using ${FALLBACK_INPUT} instead.`
      );
      actionName = FALLBACK_INPUT;
      action = actions[FALLBACK_INPUT]!;
    }

    const icons = hz.ButtonIcon as unknown as Record<string, hz.ButtonIcon | undefined>;
    let iconName = this.props.shootIcon;
    let icon = icons[iconName];
    if (icon === undefined) {
      console.warn(`BallShooter: no icon called "${iconName}", using Throw instead.`);
      iconName = 'Throw';
      icon = icons['Throw'] ?? hz.ButtonIcon.Sprint;
    }

    const input = hz.PlayerControls.connectLocalInput(action, icon, this);
    input.registerCallback((a: hz.PlayerInputAction, pressed: boolean) => {
      this.log(`Shoot input ${pressed ? 'pressed' : 'released'}`);
      if (pressed) {
        this.onPressed();
      } else {
        this.onReleased();
      }
    });

    console.log(
      `BallShooter script v${VERSION} | ready on this player's device | ` +
      `input: ${actionName} | icon: ${iconName} | ` +
      `assist: ${this.props.assistStrength} | ` +
      `sweet spot: ${(this.props.sweetSpotStart * this.props.maxChargeSeconds).toFixed(2)}-` +
      `${(this.props.sweetSpotEnd * this.props.maxChargeSeconds).toFixed(2)}s`
    );
  }

  // ---------------------------------------------------------------- Input

  private onPressed() {
    const player = this.player;
    if (!player) {
      return;
    }
    if (Date.now() - this.lastShotTime < SHOT_COOLDOWN_MS) {
      this.log('Press ignored: a shot was just taken');
      return;
    }
    if (!this.ballInHand(player)) {
      this.log(
        `Press ignored: the ball is ${this.ballDistance(player).toFixed(2)} m from ` +
        `you (more than ${MAX_BALL_DISTANCE})`
      );
      return;
    }
    this.charging = true;
    this.chargeStartTime = Date.now();
    if (this.props.useShootPose) {
      player.setAvatarGripPoseOverride(hz.AvatarGripPose.Torch);
    }
    this.log('Shoot button pressed');
  }

  private onReleased() {
    const player = this.player;
    if (!this.charging || !player) {
      return;
    }
    this.charging = false;
    if (this.props.useShootPose) {
      player.clearAvatarGripPoseOverride();
    }

    const heldSeconds = (Date.now() - this.chargeStartTime) / 1000;
    if (heldSeconds < this.props.minHoldSeconds) {
      this.log(`Tap ignored (held ${heldSeconds.toFixed(2)}s)`);
      return;
    }

    if (!this.ballInHand(player)) {
      this.log(
        `Shot ignored: the ball is ${this.ballDistance(player).toFixed(2)} m from you`
      );
      return;
    }

    this.shoot(player, this.props.ball!.position.get(), heldSeconds);
  }

  private ballInHand(player: hz.Player): boolean {
    return this.ballDistance(player) <= MAX_BALL_DISTANCE;
  }

  private ballDistance(player: hz.Player): number {
    return this.props.ball!.position.get().sub(player.position.get()).magnitude();
  }


  // ---------------------------------------------------------------- Shot

  private shoot(player: hz.Player, from: hz.Vec3, heldSeconds: number) {
    const charge = Math.min(1, heldSeconds / Math.max(0.05, this.props.maxChargeSeconds));
    const facing = this.facing(player);

    // The shot the player would get with no help at all.
    const manualSpeed =
      this.props.minShotSpeed + (this.props.maxShotSpeed - this.props.minShotSpeed) * charge;
    const manual = this.launchVelocity(facing, this.props.shotPitch, manualSpeed);

    let velocity = manual;
    let report = `manual, ${Math.round(charge * 100)}% power`;

    const hoop = this.hoopInFront(from, facing);
    const strength = Math.max(0, Math.min(1, this.props.assistStrength));
    if (hoop && strength > 0) {
      const ideal = this.idealVelocity(from, hoop);
      if (ideal) {
        const power = this.timingPower(charge);
        const aimed = ideal.mul(power.factor);
        velocity = manual.mul(1 - strength).add(aimed.mul(strength));
        report =
          `at hoop, ${power.verdict} (held ${heldSeconds.toFixed(2)}s, ` +
          `${this.flatDistance(from, hoop).toFixed(1)} m away)`;
      }
    }

    this.lastShotTime = Date.now();
    this.log(`Shot: ${report}, ${velocity.magnitude().toFixed(1)} m/s`);
    this.launch(velocity);
  }

  // Lets go of the ball and sets its velocity, then checks on the next
  // frames that the velocity took, pushing again if it didn't.
  private launch(velocity: hz.Vec3) {
    const ball = this.props.ball!;
    ball.as(hz.GrabbableEntity).forceRelease();

    let frames = 0;
    let goodFrames = 0;
    let pushes = 0;
    const sub = this.connectLocalBroadcastEvent(
      hz.World.onUpdate,
      (data: { deltaTime: number }) => {
        frames++;
        const physical = ball.as(hz.PhysicalEntity);
        const speedNow = physical.velocity.get().magnitude();
        if (frames === 1 || speedNow < velocity.magnitude() * CONFIRM_SPEED_FRACTION) {
          physical.zeroVelocity();
          physical.applyForce(velocity, hz.PhysicsForceMode.VelocityChange);
          pushes++;
          goodFrames = 0;
        } else {
          goodFrames++;
        }
        if (goodFrames >= CONFIRM_FRAMES || frames >= MAX_LAUNCH_FRAMES) {
          sub.disconnect();
          if (goodFrames < CONFIRM_FRAMES) {
            this.log(`Launch did not hold after ${pushes} pushes`);
          } else if (pushes > 1) {
            this.log(`Launch needed ${pushes} pushes`);
          }
        }
      }
    );
  }

  // ------------------------------------------------------------ Aim maths

  // The level direction the player is facing.
  private facing(player: hz.Player): hz.Vec3 {
    const look = player.head.forward.get();
    let flat = new hz.Vec3(look.x, 0, look.z);
    if (flat.magnitude() < 0.01) {
      const body = player.forward.get();
      flat = new hz.Vec3(body.x, 0, body.z);
    }
    return flat.normalize();
  }

  // The hoop closest to the way the player is facing, if one is within
  // assistAngle.
  private hoopInFront(from: hz.Vec3, facing: hz.Vec3): hz.Vec3 | undefined {
    let best: hz.Vec3 | undefined = undefined;
    let bestAngle = this.props.assistAngle;
    for (const hoopEntity of [this.props.hoop1, this.props.hoop2]) {
      if (!hoopEntity) {
        continue;
      }
      const hoop = hoopEntity.position.get();
      const toHoop = new hz.Vec3(hoop.x - from.x, 0, hoop.z - from.z);
      if (toHoop.magnitude() < 0.01) {
        continue;
      }
      const cos = Math.max(-1, Math.min(1, toHoop.normalize().dot(facing)));
      const angle = (Math.acos(cos) * 180) / Math.PI;
      if (angle <= bestAngle) {
        bestAngle = angle;
        best = hoop;
      }
    }
    return best;
  }

  // The velocity that carries the ball from `from` down through `target`.
  private idealVelocity(from: hz.Vec3, target: hz.Vec3): hz.Vec3 | undefined {
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance < MIN_ASSIST_DISTANCE) {
      return undefined;
    }
    const rise = target.y - from.y;

    // On any arc through the target, the slope on arrival is
    // 2 * rise / distance - tan(launch angle). Pick the launch angle so the
    // ball arrives falling at MIN_ENTRY_ANGLE or steeper.
    const minEntry = Math.tan((MIN_ENTRY_ANGLE * Math.PI) / 180);
    const neededDeg =
      (Math.atan((2 * rise) / distance + minEntry) * 180) / Math.PI;
    const arcDeg = Math.min(MAX_ARC, Math.max(this.props.shotArc, neededDeg));
    const arc = (arcDeg * Math.PI) / 180;
    const cos = Math.cos(arc);
    const room = distance * Math.tan(arc) - rise;
    // No arc that comes down into the hoop: leave the shot to the player.
    if (room <= 0 || Math.tan(arc) <= (2 * rise) / distance) {
      return undefined;
    }
    const speed = Math.sqrt((GRAVITY * distance * distance) / (2 * cos * cos * room));
    const level = speed * cos;
    return new hz.Vec3((dx / distance) * level, speed * Math.sin(arc), (dz / distance) * level);
  }

  // How the timing of the release scales the ideal shot.
  private timingPower(charge: number): { factor: number; verdict: string } {
    const start = this.props.sweetSpotStart;
    const end = this.props.sweetSpotEnd;
    const miss = Math.max(0, this.props.missStrength);
    if (charge < start) {
      return { factor: Math.max(0.3, 1 - (start - charge) * miss), verdict: 'early' };
    }
    if (charge > end) {
      return { factor: 1 + (charge - end) * miss * LATE_MISS_MULTIPLIER, verdict: 'late' };
    }
    return { factor: 1, verdict: 'perfect timing' };
  }

  private launchVelocity(direction: hz.Vec3, pitchDeg: number, speed: number): hz.Vec3 {
    const pitch = (pitchDeg * Math.PI) / 180;
    const level = Math.cos(pitch) * speed;
    return new hz.Vec3(direction.x * level, Math.sin(pitch) * speed, direction.z * level);
  }

  private flatDistance(a: hz.Vec3, b: hz.Vec3): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  private log(message: string) {
    if (this.props.logEvents) {
      console.log(`[BallShooter] ${message}`);
    }
  }
}

hz.Component.register(BallShooter);
