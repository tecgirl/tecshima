/**
 * Balloon Controller
 * Version: 1.8.5
 *
 * Changelog:
 * 1.8.5 - Fixed respawned balloons flashing then vanishing. The server's
 *         copy could resume the balloon's old flight after the handoff, so
 *         on arrival it now re-places the balloon at the spawn point and
 *         clears its motion (twice, a moment apart). The anchor now always
 *         centres on the saved spawn point rather than wherever the balloon
 *         happens to be.
 * 1.8.4 - Fixed balloons drifting away at world start. The anchor used to
 *         start only if the server owned the balloon at start, which isn't
 *         always true (e.g. ownership left over from a previous test). Now
 *         a balloon always anchors at start unless it arrived mid-use via
 *         an ownership handoff; respawn handoffs explicitly ask to anchor.
 * 1.8.3 - Release handler: respawn is scheduled first, so a failure in any
 *         later step can't prevent it. Each later step is guarded and logs
 *         its error instead of stopping the rest. Logs when release fires.
 * 1.8.2 - Temporary respawn logging: spawn point handoff, respawn
 *         scheduling (or why it was skipped), and the respawn itself.
 * 1.8.1 - Fixed compile error: the stick value is a property, read with .get().
 * 1.8.0 - Descend moved from the secondary button to the movement stick:
 *         while airborne holding the balloon, pulling the stick back past
 *         stickThreshold sinks the player straight down (backward drift is
 *         cancelled). On the ground the stick walks normally. Removed the
 *         RightSecondary sink button. Temporary log of stick values.
 * 1.7.0 - Two new sounds: inFlightSFX plays while the player is airborne
 *         holding the balloon (stops on landing or release; set the audio
 *         gizmo to loop), and detachSFX plays once when the player lets go.
 *         Both optional.
 * 1.6.3 - A grabbed bundle no longer knocks other bundles: on grab, its
 *         child pieces (balloons, strings) stop colliding; on respawn each
 *         piece is restored to exactly the collision setting it had in the
 *         editor. Nothing is ever switched on that wasn't on originally,
 *         and the grab point itself is never changed.
 * 1.6.2 - Rolled back the 1.6.1 collision switching (balloons fell over at
 *         start). Same behaviour as 1.6.0.
 * 1.6.1 - A grabbed bundle no longer knocks other bundles around: the grab
 *         point's collision is switched off as soon as it's grabbed, stays
 *         off while it floats away, and comes back on when it respawns and
 *         re-anchors. Child pieces (balloons, strings) are left as set in
 *         the editor; turn their Collidable off there.
 * 1.6.0 - Released balloons respawn at their original spot after
 *         respawnDelay seconds (0 = never), then hand ownership back to the
 *         server and resume their anchored sway. Grabbing a balloon
 *         mid-flight cancels its respawn. Spawn point is carried across
 *         ownership changes.
 * 1.5.4 - Rolled back to the 1.3.2 spring anchor (the smooth sway).
 *         Removed physics locking (1.5.0-1.5.3), direct placement (1.4.0)
 *         and the bump cap (1.4.1), which each caused new problems.
 *         Removed debug logging.
 * 1.5.3 - Removed unlock-on-start; owner check by player ID.
 * 1.5.2 - Unconditional unlock on grab/release/start.
 * 1.5.1 - Locked anchor mode held balloons still.
 * 1.5.0 - Locked anchor mode (anchorLocked prop).
 * 1.4.1 - Spring anchor restored with bump speed cap.
 * 1.4.0 - Direct-placement anchor (caused jitter).
 * 1.3.2 - Gravity kept off while anchored (re-applied twice a second).
 * 1.3.1 - Per-balloon anchor logging.
 * 1.3.0 - Anchored sway before first grab: bob, sway, tilt, spring back.
 * 1.2.1 - Balloon waits in place until grabbed (gravity off, motion zeroed).
 * 1.2.0 - Released balloons shoot up into the sky (releaseLift, maxRiseSpeed).
 * 1.1.8 - Rolled back the 1.1.5-1.1.7 ownership restructure.
 * 1.1.0 - Directional control: Jump to rise, RightSecondary to sink, idle drift.
 * 1.0.0 - Original: grab to float with reduced gravity, jump SFX.
 */

import {
  Component, PropTypes, CodeBlockEvents, Player, AudioGizmo,
  PlayerControls, PlayerInput, PlayerInputAction, ButtonIcon,
  World, EventSubscription, Vec3, Quaternion, PhysicalEntity, PhysicsForceMode,
  SerializableState, Entity
} from 'horizon/core';

type SpawnState = { p: number[]; r: number[]; c: boolean[] | null; a: boolean } | null;

class Balloon extends Component<typeof Balloon> {

  static propsDefinition = {
    riseSpeed:       { type: PropTypes.Number, default: 4 },    // m/s upward while holding Jump
    sinkSpeed:       { type: PropTypes.Number, default: 5 },    // m/s downward while pulling the stick back in the air
    stickThreshold:  { type: PropTypes.Number, default: 0.5 },  // how far back (0-1) the stick must go to descend
    idleDrift:       { type: PropTypes.Number, default: -0.5 }, // m/s with no input (negative = slow sink, 0 = hover)
    responsiveness:  { type: PropTypes.Number, default: 3 },    // higher = snappier speed changes, lower = floatier
    releaseLift:     { type: PropTypes.Number, default: 12 },   // m/s² upward acceleration on the balloon after release
    maxRiseSpeed:    { type: PropTypes.Number, default: 15 },   // m/s top speed of a released balloon
    anchorSway:      { type: PropTypes.Number, default: 0.12 }, // m of drift around the placed position
    anchorBobSpeed:  { type: PropTypes.Number, default: 0.8 },  // how fast it bobs and sways
    anchorStiffness: { type: PropTypes.Number, default: 4 },    // how firmly it springs back when bumped
    anchorTilt:      { type: PropTypes.Number, default: 40 },   // degrees of lean per metre of sway
    respawnDelay:    { type: PropTypes.Number, default: 10 },   // seconds after release before it returns (0 = never)
    grabSFX: { type: PropTypes.Entity },
    jumpSFX: { type: PropTypes.Entity },
    inFlightSFX: { type: PropTypes.Entity }, // plays while airborne holding the balloon (set to loop)
    detachSFX: { type: PropTypes.Entity },   // plays once on release
  };

  private static readonly VERSION = '1.8.5';
  private static readonly DEFAULT_GRAVITY = 9.81;
  private static readonly FLOAT_DURATION_MS = 20000; // stop pushing after this long

  private holder: Player | null = null;
  private riseHeld = false;
  private sinkHeld = false;
  private hasJumped = false;

  private updateSub: EventSubscription | null = null;
  private riseInput: PlayerInput | null = null;
  private stickInput: PlayerInput | null = null;

  private inFlightSFX: AudioGizmo | undefined;
  private inFlightPlaying = false;

  private anchorSub: EventSubscription | null = null;
  private floatSub: EventSubscription | null = null;
  private floatTimeout: number | null = null;
  private respawnTimeout: number | null = null;

  // Where the balloon was placed in the world; survives ownership changes
  private spawnPos: Vec3 | null = null;
  private spawnRot: Quaternion | null = null;
  // Editor collision setting of each child piece, in a fixed order
  private childCollidable: boolean[] | null = null;

  // Ownership handoff: did this copy arrive mid-use, and should it anchor?
  private handoffReceived = false;
  private handoffAnchor = false;
  private respawning = false;

  start() {
    console.log(`Balloon controller v${Balloon.VERSION}`);

    // Hold still until someone grabs and releases it; physics only
    // takes over (via startFloat) after release
    const balloon = this.entity.as(PhysicalEntity);
    balloon.gravityEnabled.set(false);
    balloon.zeroVelocity();

    // Decide whether to anchor a moment after start, so any ownership
    // handoff data has arrived first
    this.async.setTimeout(() => this.decideAnchor(), 50);

    const grabSFX = this.props.grabSFX?.as(AudioGizmo);
    const jumpSFX = this.props.jumpSFX?.as(AudioGizmo);
    const detachSFX = this.props.detachSFX?.as(AudioGizmo);
    this.inFlightSFX = this.props.inFlightSFX?.as(AudioGizmo);

    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnGrabStart, (_isRightHand: boolean, player: Player) => {
      this.stopAnchor(); // first grab frees it from its anchor
      this.stopFloat();  // caught mid-flight: stop the lift
      this.cancelRespawn();
      this.disableChildCollision(); // pass through other bundles while held and flying
      this.entity.owner.set(player);
      this.holder = player;
      this.hasJumped = !player.isGrounded.get();

      // We control vertical movement ourselves while holding the balloon
      player.gravity.set(0);
      grabSFX?.play();

      // Rise (Jump)
      this.riseInput = PlayerControls.connectLocalInput(PlayerInputAction.Jump, ButtonIcon.RocketJump, this);
      this.riseInput.registerCallback((_action, pressed) => {
        this.riseHeld = pressed;
        if (pressed && !this.hasJumped) {
          this.hasJumped = true;
          jumpSFX?.play();
        }
      });

      // Sink: movement stick pulled back (read each frame in tick)
      this.stickInput = PlayerControls.connectLocalInput(PlayerInputAction.LeftYAxis, ButtonIcon.None, this);

      this.updateSub = this.connectLocalBroadcastEvent(World.onUpdate, (data) => {
        this.tick(data.deltaTime);
      });
    });

    // Registered once here rather than inside OnGrabStart, so handlers
    // don't stack up every time the balloon is grabbed
    this.connectCodeBlockEvent(this.entity, CodeBlockEvents.OnGrabEnd, (player: Player) => {
      console.log('[Balloon] Released'); // DEBUG

      // Respawn first, so nothing below can stop it from being scheduled
      this.scheduleRespawn();

      this.safely('reset gravity', () => player.gravity.set(Balloon.DEFAULT_GRAVITY));
      this.safely('detach sound', () => detachSFX?.play());
      this.safely('cleanup', () => this.cleanup());
      this.safely('start float', () => this.startFloat());
    });
  }

  private tick(deltaTime: number) {
    const player = this.holder;
    if (!player) return;

    const grounded = player.isGrounded.get();
    if (grounded && this.hasJumped) {
      this.hasJumped = false;
    }

    // In-flight sound: on while airborne, off on landing
    if (!grounded && !this.inFlightPlaying) {
      this.inFlightSFX?.play();
      this.inFlightPlaying = true;
    } else if (grounded && this.inFlightPlaying) {
      this.stopInFlightSound();
    }

    // Stick pulled back while airborne = descend. On the ground it just walks.
    const stickY = this.stickInput ? this.stickInput.axisValue.get() : 0;
    const wantSink = !grounded && stickY <= -this.props.stickThreshold;
    if (wantSink !== this.sinkHeld) {
      console.log(`[Balloon] Stick descend ${wantSink ? 'on' : 'off'} (stick Y = ${stickY.toFixed(2)})`); // DEBUG
    }
    this.sinkHeld = wantSink;

    // Choose a target vertical speed from input
    let target = this.props.idleDrift;
    if (this.riseHeld && !this.sinkHeld) {
      target = this.props.riseSpeed;
    } else if (this.sinkHeld && !this.riseHeld) {
      target = -this.props.sinkSpeed;
    }

    const v = player.velocity.get();

    if (grounded) {
      // On the ground: walk normally unless trying to lift off
      if (target <= 0) return;
      player.velocity.set(new Vec3(v.x, target, v.z)); // immediate liftoff so we unstick from the ground
      return;
    }

    // In the air: ease toward the target speed for a floaty feel
    const t = Math.min(1, this.props.responsiveness * deltaTime);
    const newY = v.y + (target - v.y) * t;

    // Descending: ease out the backward drift from the stick so it sinks straight down
    const keep = this.sinkHeld ? 1 - t : 1;
    player.velocity.set(new Vec3(v.x * keep, newY, v.z * keep));
  }

  private decideAnchor() {
    if (this.holder) return; // already grabbed on this copy

    if (!this.handoffReceived) {
      // Fresh start: this is where the balloon was placed in the world
      if (!this.spawnPos) {
        this.spawnPos = this.entity.position.get();
        this.spawnRot = this.entity.rotation.get();
      }
      if (!this.childCollidable) {
        this.childCollidable = this.childPieces().map((piece) => piece.collidable.get());
      }
      this.startAnchor();
    } else if (this.handoffAnchor) {
      // Handed back after a respawn: this copy may still think the balloon
      // is mid-flight, so put it back at the spawn point before anchoring
      console.log('[Balloon] Respawn handoff arrived; re-placing at spawn'); // DEBUG
      this.placeAtSpawn();
      this.startAnchor();
      // Once more shortly after, in case old motion arrives late
      this.async.setTimeout(() => this.placeAtSpawn(), 200);
    }
    // Otherwise it was handed over mid-grab or mid-flight: leave it alone
  }

  private placeAtSpawn() {
    if (!this.spawnPos || !this.spawnRot) return;
    const balloon = this.entity.as(PhysicalEntity);
    balloon.gravityEnabled.set(false);
    balloon.zeroVelocity();
    this.entity.position.set(this.spawnPos);
    this.entity.rotation.set(this.spawnRot);
  }

  private startAnchor() {
    this.stopAnchor();

    const balloon = this.entity.as(PhysicalEntity);
    // Always sway around the saved spawn point when we have one
    const anchorPos = this.spawnPos ?? this.entity.position.get();
    const anchorRot = this.spawnRot ?? this.entity.rotation.get();
    const phase = Math.random() * 100; // so neighbouring balloons don't move in sync
    let time = 0;
    let gravityTimer = 0;

    this.anchorSub = this.connectLocalBroadcastEvent(World.onUpdate, (data) => {
      const dt = data.deltaTime;
      time += dt;

      // Stay weightless while anchored, even if gravity gets switched back on.
      // gravityEnabled can't be read, so re-apply it twice a second.
      gravityTimer -= dt;
      if (gravityTimer <= 0) {
        gravityTimer = 0.5;
        balloon.gravityEnabled.set(false);
      }

      const w = (time + phase) * this.props.anchorBobSpeed;
      const sway = this.props.anchorSway;

      // Gentle figure-of-eight drift, with a softer vertical bob
      const offset = new Vec3(
        Math.sin(w) * sway,
        Math.sin(w * 1.3) * sway * 0.5,
        Math.cos(w * 0.7) * sway
      );
      const target = anchorPos.add(offset);

      // Spring toward the target, damped so it settles instead of bouncing
      const pos = this.entity.position.get();
      const vel = balloon.velocity.get();
      const desiredVel = target.sub(pos).mul(this.props.anchorStiffness);
      const correction = desiredVel.sub(vel).mul(Math.min(1, 5 * dt));
      balloon.applyForce(correction, PhysicsForceMode.VelocityChange);

      // Lean with the sway, like a balloon tugging at its string
      const tilt = Quaternion.fromEuler(new Vec3(
        offset.z * this.props.anchorTilt,
        0,
        -offset.x * this.props.anchorTilt
      ));
      const targetRot = anchorRot.mul(tilt);
      this.entity.rotation.set(Quaternion.slerp(this.entity.rotation.get(), targetRot, Math.min(1, 3 * dt)));
    });
  }

  private stopAnchor() {
    this.anchorSub?.disconnect();
    this.anchorSub = null;
  }

  private startFloat() {
    this.stopFloat();

    const balloon = this.entity.as(PhysicalEntity);
    balloon.gravityEnabled.set(false);

    this.floatSub = this.connectLocalBroadcastEvent(World.onUpdate, (data) => {
      // Accelerate upward until we reach the top speed
      if (balloon.velocity.get().y < this.props.maxRiseSpeed) {
        balloon.applyForce(
          new Vec3(0, this.props.releaseLift * data.deltaTime, 0),
          PhysicsForceMode.VelocityChange
        );
      }
    });

    this.floatTimeout = this.async.setTimeout(() => this.stopFloat(), Balloon.FLOAT_DURATION_MS);
  }

  private stopFloat() {
    this.floatSub?.disconnect();
    this.floatSub = null;
    if (this.floatTimeout !== null) {
      this.async.clearTimeout(this.floatTimeout);
      this.floatTimeout = null;
    }
  }

  // Every piece under the grab point, always in the same order
  private childPieces(): Entity[] {
    const pieces: Entity[] = [];
    const visit = (entity: Entity) => {
      entity.children.get().forEach((child) => {
        pieces.push(child);
        visit(child);
      });
    };
    visit(this.entity);
    return pieces;
  }

  private disableChildCollision() {
    this.childPieces().forEach((piece) => piece.collidable.set(false));
  }

  private restoreChildCollision() {
    const saved = this.childCollidable;
    if (!saved) return; // no record: leave pieces as they are
    this.childPieces().forEach((piece, i) => {
      if (i < saved.length) piece.collidable.set(saved[i]);
    });
  }

  private scheduleRespawn() {
    this.cancelRespawn();
    if (this.props.respawnDelay <= 0 || !this.spawnPos || !this.spawnRot) {
      console.log(`[Balloon] Respawn skipped: delay=${this.props.respawnDelay}, knows spawn point=${!!this.spawnPos}`); // DEBUG
      return;
    }
    console.log(`[Balloon] Respawn scheduled in ${this.props.respawnDelay}s`); // DEBUG
    this.respawnTimeout = this.async.setTimeout(() => this.respawn(), this.props.respawnDelay * 1000);
  }

  private cancelRespawn() {
    if (this.respawnTimeout !== null) {
      this.async.clearTimeout(this.respawnTimeout);
      this.respawnTimeout = null;
    }
  }

  private respawn() {
    console.log('[Balloon] Respawning'); // DEBUG
    this.respawnTimeout = null;
    if (!this.spawnPos || !this.spawnRot) return;

    // Stop flying and put it back where it was placed
    this.stopFloat();
    this.placeAtSpawn();
    this.restoreChildCollision();

    const server = this.world.getServerPlayer();
    if (this.entity.owner.get() === server) {
      this.startAnchor();
    } else {
      // The server's copy restarts and anchors it at the spawn point
      this.respawning = true; // tells the handoff to anchor on arrival
      this.entity.owner.set(server);
    }
  }

  // Carry the spawn point to the new owner's copy of the script
  transferOwnership(_from: Player, _to: Player): SerializableState {
    const state: SpawnState = this.spawnPos && this.spawnRot
      ? {
          p: [this.spawnPos.x, this.spawnPos.y, this.spawnPos.z],
          r: [this.spawnRot.x, this.spawnRot.y, this.spawnRot.z, this.spawnRot.w],
          c: this.childCollidable,
          a: this.respawning,
        }
      : null;
    return state;
  }

  receiveOwnership(state: SerializableState, _from: Player, _to: Player): void {
    console.log(`[Balloon] Ownership received, spawn point included=${!!state}`); // DEBUG
    const spawn = state as SpawnState;
    this.handoffReceived = true;
    this.handoffAnchor = !!spawn?.a;
    if (spawn) {
      this.spawnPos = new Vec3(spawn.p[0], spawn.p[1], spawn.p[2]);
      this.spawnRot = new Quaternion(spawn.r[0], spawn.r[1], spawn.r[2], spawn.r[3]);
      this.childCollidable = spawn.c;
    }
  }

  // Run one release step; if it fails, log it and carry on with the rest
  private safely(step: string, fn: () => void) {
    try {
      fn();
    } catch (e) {
      console.error(`[Balloon] Release step failed (${step}): ${e}`); // DEBUG
    }
  }

  private stopInFlightSound() {
    if (this.inFlightPlaying) {
      this.inFlightSFX?.stop();
      this.inFlightPlaying = false;
    }
  }

  private cleanup() {
    this.stopInFlightSound();
    this.riseInput?.disconnect();
    this.stickInput?.disconnect();
    this.updateSub?.disconnect();
    this.riseInput = null;
    this.stickInput = null;
    this.updateSub = null;
    this.holder = null;
    this.riseHeld = false;
    this.sinkHeld = false;
  }
}

Component.register(Balloon);