// oceanBuoyancyLocal.ts
// v1.7 — 2026-11-15 — Ocean jump: while in the ocean the Jump button launches the player
// up out of the water (floating players aren't on the ground, so Horizon's own jump
// does nothing). New properties: jumpEnabled, jumpSpeed, jumpMargin, jumpCooldown.
// v1.6 — 2026-11-15 — Gentle bob (bobHeight, bobPeriod).
// v1.5 — 2026-11-15 — 'normalGravity' property for gravity out of the water (fixes players floating
// away after a jump when the read gravity came back as 0).
// v1.4 — 2026-11-15 — Debug: once a second, logs surface, feet and float-point heights.
// v1.3 — 2026-11-14 — 'debug' property logs each step; warns if waterSurface is unset.
// v1.2 — 2026-11-14 — oceanBuoyancyActive handler converts its data to { active } itself.
// v1.0 — 2026-11-14 — Player buoyancy for the ocean, run on the swimmer's own
// device (Horizon only lets a player's velocity be read by a local script that
// the player owns). Turned on and off by oceanWaterController.
import {
  Component,
  PropTypes,
  Player,
  Vec3,
  World,
  NetworkEvent,
  PlayerControls,
  PlayerInputAction,
  ButtonIcon,
} from 'horizon/core';

// Server -> helper: the owning player entered (true) or left (false) the ocean.
export const oceanBuoyancyActiveEvent = new NetworkEvent<{ active: boolean }>('oceanBuoyancyActive');
// Helper -> server: the local script is running for this player and ready for events.
export const oceanBuoyancyReadyEvent = new NetworkEvent<{ player: Player }>('oceanBuoyancyReady');

/**
 * LOCAL script on a "buoyancy helper" object (an empty object tagged
 * 'oceanBuoyancy'). Place one helper per player who might be in the ocean at
 * the same time. oceanWaterController hands a helper to each swimmer.
 *
 * While the player's chest (floatHeight above the feet) is under water,
 * gravity is lowered and they rise toward the surface. Above the water,
 * normal gravity applies, so jumps behave normally and the player falls
 * back in and bobs.
 *
 * While the player is in the ocean, this script takes over the Jump button so
 * they can jump out of the water, and hands it back when they leave.
 */
export class oceanBuoyancyLocal extends Component<typeof oceanBuoyancyLocal> {
  static propsDefinition = {
    waterSurface: { type: PropTypes.Entity },
    // Height above the feet that floats at the water surface (about chest height).
    // In water shallower than this, standing players aren't lifted.
    floatHeight: { type: PropTypes.Number, default: 1.2 },
    // Rise speed (m/s) per metre the float point is under water. Higher = floats up faster.
    buoyancyStrength: { type: PropTypes.Number, default: 3 },
    // How quickly vertical speed changes to the rise speed (per second).
    // Higher = stops a dive sooner; lower = sinks deeper before coming back up.
    waterDrag: { type: PropTypes.Number, default: 6 },
    // Gravity only while the float point is under water (Horizon's normal is 9.81).
    waterGravity: { type: PropTypes.Number, default: 2 },
    // Fastest the water will push a player upward (m/s).
    maxRiseSpeed: { type: PropTypes.Number, default: 2 },
    // Gentle bob: how far (m) the float level rises and falls, and seconds per bob.
    // Set bobHeight to 0 to turn the bob off.
    bobHeight: { type: PropTypes.Number, default: 0.08 },
    bobPeriod: { type: PropTypes.Number, default: 2.5 },
    // Gravity out of the water. Match your world's gravity (Horizon's default is 9.81).
    normalGravity: { type: PropTypes.Number, default: 9.81 },
    // Ocean jump: launch speed (m/s) when Jump is pressed in the water.
    jumpEnabled: { type: PropTypes.Boolean, default: true },
    jumpSpeed: { type: PropTypes.Number, default: 6 },
    // How far (m) above the surface the float point can be and still jump.
    // Stops players jumping again in mid-air.
    jumpMargin: { type: PropTypes.Number, default: 0.3 },
    // Seconds between jumps.
    jumpCooldown: { type: PropTypes.Number, default: 0.5 },
    // Print each step to the console while setting up.
    debug: { type: PropTypes.Boolean, default: true },
  };

  private player?: Player;
  private active = false;
  private submerged = false;
  private originalGravity = 9.81;
  private debugTimer = 0;
  private bobTime = 0;
  private jumpInput?: ReturnType<typeof PlayerControls.connectLocalInput>;
  private jumpCooldownLeft = 0;
  private lastDepth = -999;

  override start() {
    // This script also runs on the server while the server owns the helper;
    // it only does anything on the device of the player who owns it.
    const owner = this.entity.owner.get();
    const serverPlayer = this.world.getServerPlayer();
    this.log(`start: owner=${owner.name.get()}, local=${this.world.getLocalPlayer().name.get()}`);
    if (owner.id === serverPlayer.id || owner.id !== this.world.getLocalPlayer().id) {
      return;
    }
    if (!this.props.waterSurface) {
      console.warn("oceanBuoyancyLocal: 'waterSurface' property is not set.");
    }

    this.player = owner;
    // Reading the player's gravity here isn't reliable (it can come back as 0,
    // which left players floating away above the water), so use the property.
    this.originalGravity = this.props.normalGravity > 0 ? this.props.normalGravity : 9.81;
    this.log(`player gravity reads ${owner.gravity.get()}; using ${this.originalGravity} out of the water`);

    this.connectNetworkEvent(this.entity, oceanBuoyancyActiveEvent, (data) =>
      this.setActive((data as unknown as { active: boolean }).active));
    this.connectLocalBroadcastEvent(World.onUpdate, (data) => this.onUpdate(data.deltaTime));

    // Tell the server we're listening so it can send the current ocean state.
    this.sendNetworkBroadcastEvent(oceanBuoyancyReadyEvent, { player: owner }, [serverPlayer]);
    this.log('running on player device; sent ready to server');
  }

  private log(msg: string) {
    if (this.props.debug) console.log(`oceanBuoyancyLocal: ${msg}`);
  }

  private setActive(active: boolean) {
    this.log(`active=${active}`);
    this.active = active;
    if (active) {
      this.connectJump();
    } else {
      this.disconnectJump();
    }
    if (!active && this.submerged && this.player) {
      this.submerged = false;
      this.player.gravity.set(this.originalGravity);
    }
  }

  // Take over the Jump button while in the ocean.
  private connectJump() {
    if (!this.props.jumpEnabled || this.jumpInput) return;
    this.jumpInput = PlayerControls.connectLocalInput(PlayerInputAction.Jump, ButtonIcon.Jump, this);
    this.jumpInput.registerCallback((_action, pressed) => {
      if (pressed) this.tryJump();
    });
    this.log('jump button connected');
  }

  // Give the Jump button back to Horizon when leaving the ocean.
  private disconnectJump() {
    if (!this.jumpInput) return;
    this.jumpInput.disconnect();
    this.jumpInput = undefined;
    this.log('jump button released');
  }

  private tryJump() {
    const player = this.player;
    if (!player || !this.active) return;
    if (this.jumpCooldownLeft > 0) {
      this.log('jump ignored: cooling down');
      return;
    }
    // lastDepth > 0 means the float point is under water; allow a little above too.
    if (this.lastDepth < -this.props.jumpMargin) {
      this.log(`jump ignored: ${(-this.lastDepth).toFixed(2)} m above the water`);
      return;
    }
    const v = player.velocity.get();
    player.velocity.set(new Vec3(v.x, Math.max(v.y, this.props.jumpSpeed), v.z));
    this.jumpCooldownLeft = this.props.jumpCooldown;
    this.log(`jump! (depth ${this.lastDepth.toFixed(2)} m)`);
  }

  private onUpdate(deltaTime: number) {
    const player = this.player;
    if (!player || deltaTime <= 0) return;
    if (this.jumpCooldownLeft > 0) this.jumpCooldownLeft -= deltaTime;

    // Once a second while debugging: show the heights being compared.
    this.debugTimer += deltaTime;
    const report = this.props.debug && this.debugTimer >= 1;
    if (report) this.debugTimer = 0;

    if (!this.active) {
      if (report) this.log('waiting: not active (player not in the ocean trigger)');
      return;
    }
    if (!this.props.waterSurface) {
      if (report) this.log("waiting: 'waterSurface' property is not set");
      return;
    }

    const surfaceY = this.props.waterSurface.position.get().y;
    const feetY = player.position.get().y;
    const floatY = feetY + this.props.floatHeight;

    // The level the player floats to moves up and down in a slow wave.
    this.bobTime += deltaTime;
    const period = this.props.bobPeriod > 0 ? this.props.bobPeriod : 2.5;
    const bob = this.props.bobHeight * Math.sin((2 * Math.PI * this.bobTime) / period);
    const depth = surfaceY + bob - floatY;
    const submerged = depth > 0;
    this.lastDepth = depth;
    if (report) {
      this.log(
        `surface '${this.props.waterSurface.name.get()}' y=${surfaceY.toFixed(2)}, ` +
        `feet y=${feetY.toFixed(2)}, float point y=${floatY.toFixed(2)} -> ` +
        (submerged ? `under by ${depth.toFixed(2)} m` : `above by ${(-depth).toFixed(2)} m`)
      );
    }

    // Switch gravity only when crossing the surface, not every frame.
    if (submerged !== this.submerged) {
      this.log(`submerged=${submerged} (depth ${depth.toFixed(2)} m)`);
      this.submerged = submerged;
      player.gravity.set(submerged ? this.props.waterGravity : this.originalGravity);
    }
    if (!submerged) return;

    const v = player.velocity.get();
    const targetVy = Math.min(this.props.maxRiseSpeed, depth * this.props.buoyancyStrength);
    // Only ever push upward: if the player is already rising faster (a jump), leave them.
    if (v.y >= targetVy) return;
    const blend = Math.min(1, this.props.waterDrag * deltaTime);
    player.velocity.set(new Vec3(v.x, v.y + (targetVy - v.y) * blend, v.z));
  }
}

Component.register(oceanBuoyancyLocal);