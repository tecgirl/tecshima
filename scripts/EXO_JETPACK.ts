// EXO_JETPACK — v1.16
//
// Changelog:
//   v1.0  Original: single shared trigger, straight-up thrust only.
//   v1.1  Added independent L/R engines, look-direction steering, ramped
//         thrust, horizontal drag/cap. (props for tuning added)
//   v1.2  Fix: `dt` was read as a local inside update() but used inside
//         applyThrust() where it was out of scope - wouldn't compile.
//         Fixed by passing dt into applyThrust(level, dt).
//   v1.3  Fix: applyThrust() read velocity once, applied force, then wrote
//         velocity back using the PRE-force value - silently cancelling the
//         thrust every frame so the pack never actually moved. Now
//         re-reads velocity after applyForce before doing drag/write-back.
//   v1.4  Fix: still no movement after v1.3. Suspected cause: reading
//         jetpackModel.rotation.get() AFTER attachToPlayer() may throw or
//         be invalid on an attached entity in some SDK versions - and that
//         read happened BEFORE applyForce(), so an exception there would
//         silently skip force application every frame. Vertical thrust is
//         now applied unconditionally first; steering (forward/lateral) is
//         computed in its own try/catch so a failure there only disables
//         steering instead of killing thrust entirely. Errors are now
//         logged with console.error so failures are visible, not silent.
//   v1.5  Confirmed via log: force IS being computed and applied (0.58N on
//         frame 1, ramping toward full value) - so v1.4's fix was not the
//         (whole) problem, yet the player still fell. Two live theories:
//         (a) the held-button state is flickering false/true rapidly so
//         thrustLevel never ramps past a sliver before decaying again, or
//         (b) the avatar/physics controller is overriding applyForce once
//         it's non-trivial. Added: a console.log on every press/release
//         edge for each side, and a periodic (~500ms) status log while
//         thrusting showing thrustLevel/held-state/vel.y, so we get an
//         actual timeline instead of a single data point.
//   v1.6  Root cause found via log: thrustLevel=1, appliedForce.y=5, yet
//         velY stayed ~0 forever. applyForce() does NOT synchronously
//         update velocity.get() (it's integrated later in the physics
//         step) - so the "re-read velocity after applyForce" fix in v1.3
//         was still reading the PRE-force value. The horizontal-drag code
//         then called velocity.set(x, velAfter.y, z) using that stale
//         value, which overwrites the ENTIRE velocity vector - including Y
//         - discarding the thrust every single frame right after applying
//         it. Fixed by removing velocity.set() from the flight loop
//         entirely: drag is now a proportional FORCE (-drag * velocity)
//         combined into the same single force vector as thrust, so there's
//         exactly one applyForce() call per frame and nothing fights it.
//   v1.7  Hover + less power. Vertical thrust was a single large upward
//         force with nothing to balance it, so the only outcomes were
//         "rocket" or "fall". Now:
//           - ONE engine held  = hover force (tune hoverThrustForce until
//             velY sits near 0 in the status log) + strafe toward that side.
//           - BOTH engines held = hover force + climbThrustForce (gentle climb).
//           - While thrusting, a vertical damping force (-verticalDamping *
//             velY) resists runaway climb and cushions falls, so hover
//             settles instead of bobbing.
//         Also lowered defaults: maxVerticalSpeed 50 -> 12,
//         maxHorizontalSpeed 20 -> 12, forward 2.5 -> 1.8, lateral 3.5 -> 2.5.
//   v1.8  Fix: RightSecondary input was setting rightHeld and LeftSecondary
//         was setting leftHeld, but the in-game UI shows RightSecondary on
//         the left and LeftSecondary on the right - so the engine that fired
//         (and the direction you strafed) was mirrored from what the button
//         prompt showed. Swapped which input drives which held-flag so
//         RightSecondary -> leftHeld, LeftSecondary -> rightHeld. Everything
//         downstream (FX, steering, lateralInput) reads leftHeld/rightHeld
//         unchanged, so this is the only change needed to fix the mapping.
//   v1.9  Mobile button placement: the thruster button that sits on the LEFT
//         of the screen (RightSecondary) overlapped the movement joystick.
//         It now requests ButtonPlacement.Center so it moves off the
//         joystick; LeftSecondary keeps ButtonPlacement.Default on the right
//         cluster. Placement only affects mobile on-screen buttons - VR and
//         desktop keybinds are unchanged.
//         Also: the v1.8 swap described above was never actually in the
//         code (RightSecondary still set rightHeld). Applied it for real:
//         RightSecondary -> leftHeld, LeftSecondary -> rightHeld.
//   v1.10 Real phones ignore preferredButtonPlacement (sim honored it, device
//         didn't), so mobile no longer uses Horizon's built-in secondaries:
//           - MOBILE: shows our own L / R thruster buttons from
//             EXO_JETPACK_MOBILE_UI (new `thrusterUI` prop). Presses arrive
//             as JetpackThrusterInput network events; only the wearer's
//             input is accepted. UI is hidden (and both thrusters released)
//             on unequip.
//           - DESKTOP / VR: same inputs as before, ButtonPlacement removed.
//             Icons now come from `leftThrusterIcon` / `rightThrusterIcon`
//             props (ButtonIcon names), auto-picking a directional icon if
//             the SDK has one, else the old Special / SpeedBoost. All valid
//             icon names are logged once on first equip.
//         Requires EXO_JETPACK_EVENTS.ts (v1.0) and EXO_JETPACK_MOBILE_UI.ts
//         (v1.0).
//   v1.11 Thruster icons. Desktop/VR: both thrusters now default to
//         ButtonIcon.Rocket (Horizon's built-in buttons can only use its own
//         icon set - custom images aren't possible there). Arrow auto-pick
//         removed. The icon props still override per side.
//         Mobile: custom thruster images live in EXO_JETPACK_MOBILE_UI v1.1.
//   v1.12 Removed the leftThrusterIcon / rightThrusterIcon text props (they
//         took icon NAMES, not images, which was confusing). Desktop/VR
//         thrusters are simply ButtonIcon.Rocket. Added equip logging:
//         device type, which control path was used, and whether the
//         mobile UI was told to show. Note: when the editor preview is
//         in MOBILE mode the device type is Mobile, so keyboard keys are
//         not connected - use the on-screen L / R buttons there.
//   v1.13 Rack return fixes (jetpacks stuck until server restart):
//           - The rack position was re-captured every time ownership
//             changed hands (preStart re-runs on the new owner), so after a
//             player left, the server "remembered" wherever the pack was as
//             its rack. Rack transform is now carried across ownership
//             changes (transferOwnership / receiveOwnership) and captured
//             from jetpackModel, the entity that actually moves.
//           - When ownership comes back to the server (player left or
//             crashed without dropping), the pack is now detached and put
//             back on the rack automatically.
//           - Added public resetJetpack(). JetpackResetManager was calling
//             it, but it didn't exist, so every manager reset via the
//             component silently did nothing.
//           - Registry: a stale entry for a player no longer blocks them from
//             grabbing a jetpack again.
//   v1.14 (withdrawn) Looked up F/G keys at runtime - unnecessary, removed.
//   v1.15 Built from v1.13. Desktop keys are unchanged and confirmed:
//         F = RightSecondary = left thruster, G = LeftSecondary = right.
//         New `keysOnMobile` prop (default OFF): also connects F / G while
//         in MOBILE mode, so the keys work in the editor's mobile preview.
//         Leave it OFF for publishing - on real phones it brings back
//         Horizon's built-in thruster buttons (the ones that overlapped the
//         joystick).
//   v1.16 Desktop / web: shows the same thruster icons as mobile (from
//         EXO_JETPACK_MOBILE_UI v1.4, labeled F / G, lit while held) instead
//         of Horizon's rocket prompts, which overlapped the watch HUD.
//         F / G are still connected for the keyboard, but with an empty
//         icon (ButtonIcon.None, if this SDK has it) so Horizon's own
//         prompts don't draw. Toggle with `hideBuiltInPrompts`.
//         VR unchanged. Needs EXO_JETPACK_EVENTS v1.1.
//
// Bump this string whenever you hand off/paste this file so it's obvious
// which revision is in the editor.
const EXO_JETPACK_VERSION = '1.16';

// Global jetpack registry
declare global {
  var GLOBAL_JETPACK_REGISTRY: Map<number, any>;
}

if (typeof (globalThis as any).GLOBAL_JETPACK_REGISTRY === 'undefined') {
  (globalThis as any).GLOBAL_JETPACK_REGISTRY = new Map();
}

import {
  Component,
  Player,
  PhysicalEntity,
  AttachableEntity,
  CodeBlockEvents,
  Vec3,
  PlayerControls,
  PlayerInputAction,
  ButtonIcon,
  Quaternion,
  AttachablePlayerAnchor,
  World,
  PlayerDeviceType,
  PropTypes,
  Color,
  AudioGizmo,
  DynamicLightGizmo,
  EventSubscription,
  MeshEntity,
} from 'horizon/core';
import { JetpackThrusterInput, JetpackMobileUIShow, JetpackThrusterState } from 'EXO_JETPACK_EVENTS';


// ---------- Small local Vec3 helpers ----------
// Written against raw x/y/z fields (confirmed by the constructor usage already
// in this file) instead of library convenience methods whose exact names
// vary between SDK versions. Safe regardless of what Vec3 does or doesn't expose.
function vAdd(a: Vec3, b: Vec3): Vec3 { return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z); }
function vScale(a: Vec3, s: number): Vec3 { return new Vec3(a.x * s, a.y * s, a.z * s); }
function vCross(a: Vec3, b: Vec3): Vec3 {
  return new Vec3(
    a.y * b.z - a.z * b.y,
    a.z * b.x - a.x * b.z,
    a.x * b.y - a.y * b.x
  );
}
function vLen(a: Vec3): number { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
function vNorm(a: Vec3): Vec3 {
  const l = vLen(a);
  if (l < 1e-6) return new Vec3(0, 0, 0);
  return new Vec3(a.x / l, a.y / l, a.z / l);
}

// Forward vector from a quaternion, assuming local +Z is "forward"
// (the common convention). If flight direction comes out backwards on your
// avatar rig, flip `invertForwardAxis` in the props instead of editing this.
function forwardFromQuat(q: Quaternion): Vec3 {
  const { x, y, z, w } = q as any;
  return new Vec3(
    2 * (x * z + w * y),
    2 * (y * z - w * x),
    1 - 2 * (x * x + y * y)
  );
}

export class EXO_JETPACK extends Component<typeof EXO_JETPACK> {
  static propsDefinition = {
    JetpackMeshA: { type: PropTypes.Entity },
    JetpackMeshB: { type: PropTypes.Entity },
    thrustFXL: { type: PropTypes.Entity },
    thrustFXR: { type: PropTypes.Entity },
    thrustLIGHTL: { type: PropTypes.Entity },
    thrustLIGHTR: { type: PropTypes.Entity },
    SFXtakeoff: { type: PropTypes.Entity },
    SFXhover: { type: PropTypes.Entity },
    JetpackCOLORa: { type: PropTypes.Color, default: new Color(1, 1, 1) },
    JetpackCOLORb: { type: PropTypes.Color, default: new Color(0.05, 0.05, 0.05) },
    JetpackThrustCOLOR: { type: PropTypes.Color, default: new Color(0.25, 0.25, 0.25) },
    jetpackModel: { type: PropTypes.Entity },

    // ---------- Flight tuning ----------
    // Upward force with ONE engine held. Tune this until velY hovers near 0
    // in the status log: rising -> lower it, sinking -> raise it.
    hoverThrustForce: { type: PropTypes.Number, default: 2 },
    // Extra upward force added when BOTH engines are held (the climb).
    climbThrustForce: { type: PropTypes.Number, default: 1.5 },
    // Resists vertical speed while thrusting. Higher = steadier hover, softer
    // falls, lower climb rate. 0 disables.
    verticalDamping: { type: PropTypes.Number, default: 0.8 },
    forwardThrustForce: { type: PropTypes.Number, default: 1.8 },
    lateralThrustForce: { type: PropTypes.Number, default: 2.5 },
    maxVerticalSpeed: { type: PropTypes.Number, default: 12 },
    maxHorizontalSpeed: { type: PropTypes.Number, default: 12 },
    thrustRampUpRate: { type: PropTypes.Number, default: 4 },   // 1/seconds to reach full thrust
    thrustRampDownRate: { type: PropTypes.Number, default: 6 }, // 1/seconds to spool down
    horizontalDrag: { type: PropTypes.Number, default: 1.2 },   // higher = more air resistance
    invertForwardAxis: { type: PropTypes.Boolean, default: false },
    invertLateralSteering: { type: PropTypes.Boolean, default: false },

    // ---------- Controls (v1.10) ----------
    // Custom UI gizmo running EXO_JETPACK_MOBILE_UI. Mobile players get its
    // L / R buttons instead of Horizon's built-in ones.
    thrusterUI: { type: PropTypes.Entity },
    // TESTING ONLY: also connect F / G keys in mobile mode (editor mobile
    // preview). Turn OFF before publishing - phones will show Horizon's
    // built-in buttons again.
    keysOnMobile: { type: PropTypes.Boolean, default: false },
    // Desktop/web: connect F / G with no icon so Horizon's own prompts
    // don't draw (our thruster icons show instead). Turn OFF if the keys
    // stop responding.
    hideBuiltInPrompts: { type: PropTypes.Boolean, default: true },
  };

  private triggerHeld = false; // true whenever ANY side is held (used for legacy checks)
  private leftHeld = false;
  private rightHeld = false;
  private thrustInputs: any[] = [];
  private isEquipped = false;
  private equippedBy: Player | null = null;
  private isThrusting = false;
  private leftThrusting = false;
  private rightThrusting = false;
  private lastUpdateTime = 0;
  private rackTransform: { position: Vec3, rotation: Quaternion } | null = null;

  // 0..1 ramp for how "spooled up" the engines currently are
  private thrustLevel = 0;
  private logTimer = 0;

  // True when this instance got ownership handed over from a player.
  private receivedFromPlayer = false;

  // Player we last showed the mobile thruster UI to (so we can hide it).
  private mobileUIShownFor: Player | null = null;

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabStart,
      (isRightHand: boolean, player: Player) => this.onGrab(player)
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabEnd,
      (player: Player) => this.onDrop(player)
    );

    // Provisional rack = where the pack is right now. Correct the very first
    // time (world start, on the rack); after an ownership change it is
    // replaced by the real rack carried over in receiveOwnership().
    const rackSource = this.props.jetpackModel ?? this.entity;
    this.rackTransform = {
      position: rackSource.position.get(),
      rotation: rackSource.rotation.get()
    };

    this.connectLocalBroadcastEvent(World.onUpdate, (data) => this.update(data.deltaTime));

    // Thruster presses from EXO_JETPACK_MOBILE_UI (mobile players only).
    this.connectNetworkEvent(this.entity, JetpackThrusterInput, (data) => this.onMobileThruster(data));
  }

  override start() {
    console.log(`EXO_JETPACK started (v${EXO_JETPACK_VERSION})`);
    this.jetpackTINT();

    // If ownership just came back to the server (wearer left/crashed, or
    // dropped it and ownership reverted), nobody is wearing this pack:
    // detach it and put it back on the rack. Short delay so the ownership
    // handoff (and receiveOwnership) has fully settled.
    if (this.isServerOwned() && this.receivedFromPlayer) {
      this.async.setTimeout(() => {
        if (!this.isEquipped) {
          console.log('EXO_JETPACK: ownership returned to server - returning pack to rack');
          this.resetJetpack();
        }
      }, 250);
    }
  }

  // ---------- Ownership handoff (v1.13) ----------
  // Carry the real rack position to whoever owns the pack next, so it is
  // never re-captured from a wrong spot.
  override transferOwnership(_oldOwner: Player, _newOwner: Player): any {
    return this.rackTransform
      ? { rackPos: this.rackTransform.position, rackRot: this.rackTransform.rotation }
      : {};
  }

  override receiveOwnership(state: any, fromPlayer: Player, _toPlayer: Player): void {
    if (state && state.rackPos && state.rackRot) {
      this.rackTransform = { position: state.rackPos, rotation: state.rackRot };
    }
    this.receivedFromPlayer = !!fromPlayer && fromPlayer.id !== this.world.getServerPlayer().id;
  }

  private isServerOwned(): boolean {
    return this.entity.owner.get().id === this.world.getServerPlayer().id;
  }

  // Public so JetpackResetManager (and anything else) can force a return.
  public resetJetpack() {
    if (this.equippedBy) {
      this.unequipJetpack(this.equippedBy);
      return;
    }
    this.stopThrustState();
    this.cleanupInputs();
    this.hideMobileUI();
    this.props.jetpackModel?.as(AttachableEntity)?.detach();
    this.isEquipped = false;
    this.thrustLevel = 0;
    this.async.setTimeout(() => this.resetPackTransform(), 100);
  }

  private onGrab(player: Player) {
    const registry = (globalThis as any).GLOBAL_JETPACK_REGISTRY as Map<number, any>;
    const existing = registry.get(player.id);
    if (existing && existing !== this && existing.isEquipped) return; // already wearing another pack
    if (existing && !existing.isEquipped) registry.delete(player.id);  // stale entry
    this.equipJetpack(player);
  }

  private onDrop(player: Player) {
    if (this.isVRPlatform(player) && this.isEquipped && this.equippedBy?.id === player.id) {
      this.stopThrustState();
      return;
    }

    this.stopThrustState();
    this.unequipJetpack(player);
  }

  private equipJetpack(player: Player) {
    if (this.isEquipped) return;

    this.isEquipped = true;
    this.equippedBy = player;

    (globalThis as any).GLOBAL_JETPACK_REGISTRY.set(player.id, this);

    this.attachToPlayer(player);
    this.setupInputControls();
  }

  private unequipJetpack(player: Player) {
    this.stopThrustState();
    this.cleanupInputs();
    this.hideMobileUI();

    (globalThis as any).GLOBAL_JETPACK_REGISTRY.delete(player.id);

    this.props.jetpackModel?.as(AttachableEntity)?.detach();

    this.isEquipped = false;
    this.equippedBy = null;
    this.triggerHeld = false;
    this.leftHeld = false;
    this.rightHeld = false;
    this.thrustLevel = 0;
    this.logTimer = 0;

    this.async.setTimeout(() => {
      this.resetPackTransform();
    }, 100);
  }

  private setupInputControls() {
    this.cleanupInputs();

    const localPlayer = this.world.getLocalPlayer();
    if (!this.equippedBy || this.equippedBy.id !== localPlayer.id) return;

    // Left and right are independent engines: each one contributes lift
    // AND steers you toward that side. One engine = hover + strafe,
    // both engines = climb + straight forward.

    // MOBILE (v1.10): Horizon's built-in buttons can't be positioned reliably
    // on phones, so mobile players get our own L / R buttons from
    // EXO_JETPACK_MOBILE_UI instead. No built-in secondaries are connected.
    const device = this.equippedBy.deviceType.get();
    console.log(`EXO_JETPACK v${EXO_JETPACK_VERSION}: equipped, deviceType=${device}`);

    const isMobile = this.isMobilePlatform(this.equippedBy);
    const isDesktop = device === PlayerDeviceType.Desktop;

    // Our thruster icons: mobile (tap) and desktop/web (F / G labels).
    if (isMobile || isDesktop) {
      if (this.props.thrusterUI) {
        console.log(`EXO_JETPACK: ${isMobile ? 'mobile' : 'desktop'} -> showing thruster icons`);
        this.sendNetworkEvent(this.props.thrusterUI, JetpackMobileUIShow, {
          player: this.equippedBy,
          show: true,
          jetpack: this.entity,
          showKeys: isDesktop,
        });
        this.mobileUIShownFor = this.equippedBy;
      } else {
        console.error('EXO_JETPACK: thrusterUI prop is empty - no thruster icons. Assign the EXO_JETPACK_MOBILE_UI gizmo.');
      }
    }

    if (isMobile && !this.props.keysOnMobile) return;
    if (isMobile) console.log('EXO_JETPACK: keysOnMobile is ON - also connecting F / G (turn off before publishing)');

    // Keyboard / controller: RightSecondary = F = left engine,
    // LeftSecondary = G = right engine (v1.8). On desktop the built-in
    // prompt is hidden when possible; VR keeps the Rocket icon.
    const noIcon = (ButtonIcon as any).None as ButtonIcon | undefined;
    const hide = isDesktop && this.props.hideBuiltInPrompts && noIcon !== undefined;
    const icon = hide ? (noIcon as ButtonIcon) : ButtonIcon.Rocket;
    if (isDesktop && this.props.hideBuiltInPrompts && noIcon === undefined) {
      console.error('EXO_JETPACK: ButtonIcon.None not in this SDK - built-in prompts will still show');
    }
    console.log(`EXO_JETPACK: connecting RightSecondary/F (left) + LeftSecondary/G (right), icon=${hide ? 'None' : 'Rocket'}`);

    const leftEngineInput = PlayerControls.connectLocalInput(PlayerInputAction.RightSecondary, icon, this);
    leftEngineInput.registerCallback((_action: any, pressed: boolean) => {
      console.log(`EXO_JETPACK: RightSecondary ${pressed ? 'PRESSED' : 'released'} (left engine)`);
      this.setThruster('left', pressed);
      this.reportThrusterState('left', pressed);
    });
    this.thrustInputs.push(leftEngineInput);

    const rightEngineInput = PlayerControls.connectLocalInput(PlayerInputAction.LeftSecondary, icon, this);
    rightEngineInput.registerCallback((_action: any, pressed: boolean) => {
      console.log(`EXO_JETPACK: LeftSecondary ${pressed ? 'PRESSED' : 'released'} (right engine)`);
      this.setThruster('right', pressed);
      this.reportThrusterState('right', pressed);
    });
    this.thrustInputs.push(rightEngineInput);
  }

  // Light the on-screen icon when a thruster is fired from the keyboard.
  private reportThrusterState(side: string, active: boolean) {
    if (!this.mobileUIShownFor || !this.props.thrusterUI) return;
    this.sendNetworkEvent(this.props.thrusterUI, JetpackThrusterState, {
      player: this.mobileUIShownFor,
      side,
      active,
    });
  }

  private setThruster(side: string, pressed: boolean) {
    if (side === 'left') this.leftHeld = pressed;
    else this.rightHeld = pressed;
    this.triggerHeld = this.leftHeld || this.rightHeld;
  }

  // Mobile UI button -> this jetpack. Only accepts input from the wearer.
  private onMobileThruster(data: { player: Player; side: string; pressed: boolean }) {
    if (!this.isEquipped || !this.equippedBy || data.player.id !== this.equippedBy.id) return;
    console.log(`EXO_JETPACK: mobile ${data.side} ${data.pressed ? 'PRESSED' : 'released'}`);
    this.setThruster(data.side, data.pressed);
  }

  private hideMobileUI() {
    if (!this.mobileUIShownFor || !this.props.thrusterUI) return;
    this.sendNetworkEvent(this.props.thrusterUI, JetpackMobileUIShow, {
      player: this.mobileUIShownFor,
      show: false,
      jetpack: this.entity,
      showKeys: false,
    });
    this.mobileUIShownFor = null;
  }

  private isMobilePlatform(player: Player): boolean {
    return player.deviceType.get() === PlayerDeviceType.Mobile;
  }

  private cleanupInputs() {
    this.thrustInputs.forEach(input => {
      try { input.disconnect(); } catch {}
    });
    this.thrustInputs = [];
    this.triggerHeld = false;
    this.leftHeld = false;
    this.rightHeld = false;
  }

  private attachToPlayer(player: Player) {
    this.async.setTimeout(() => {
      this.props.jetpackModel?.as(AttachableEntity)?.attachToPlayer(player, AttachablePlayerAnchor.Torso);
    }, 50);
  }

  private resetPackTransform() {
    if (this.rackTransform && this.props.jetpackModel) {
      this.props.jetpackModel.position.set(this.rackTransform.position);
      this.props.jetpackModel.rotation.set(this.rackTransform.rotation);
      this.props.jetpackModel.as(PhysicalEntity)?.zeroVelocity();
    }
  }

  private isVRPlatform(player?: Player): boolean {
    const p = player ?? this.equippedBy;
    return !!p && p.deviceType.get() === PlayerDeviceType.VR;
  }

  update(deltaTime: number) {
    if (!this.isEquipped || !this.equippedBy) return;

    const now = Date.now();
    if (now - this.lastUpdateTime < 16) return;
    const dt = Math.max(0.001, (now - this.lastUpdateTime) / 1000);
    this.lastUpdateTime = now;

    const anyHeld = this.leftHeld || this.rightHeld;

    // Ramp thrust level up/down instead of snapping instantly - this alone
    // makes takeoff/landing feel far less twitchy.
    const rampRate = anyHeld ? this.props.thrustRampUpRate : this.props.thrustRampDownRate;
    const target = anyHeld ? 1 : 0;
    if (this.thrustLevel < target) {
      this.thrustLevel = Math.min(target, this.thrustLevel + rampRate * dt);
    } else if (this.thrustLevel > target) {
      this.thrustLevel = Math.max(target, this.thrustLevel - rampRate * dt);
    }

    // Per-side FX react to that side's own state, independently of the other.
    this.updateSideFX('left', this.leftHeld);
    this.updateSideFX('right', this.rightHeld);

    if (anyHeld && !this.isThrusting) {
      this.isThrusting = true;
      this.props.SFXtakeoff?.as(AudioGizmo)?.play();
      this.props.SFXhover?.as(AudioGizmo)?.play();
    } else if (!anyHeld && this.isThrusting && this.thrustLevel <= 0.001) {
      this.isThrusting = false;
      this.props.SFXhover?.as(AudioGizmo)?.stop();
    }

    if (this.thrustLevel > 0.001) {
      this.applyThrust(this.thrustLevel, dt);
    }
  }

  private applyThrust(level: number, dt: number) {
    if (!this.equippedBy) return;

    const vel = this.equippedBy.velocity.get();

    // Vertical: one engine = hover force, both engines = hover + climb.
    // A damping term (-verticalDamping * velY) opposes vertical motion while
    // thrusting, which keeps hover stable and softens falls. Applied first and
    // unconditionally, independent of the steering math below.
    const bothHeld = this.leftHeld && this.rightHeld;
    let fy = (this.props.hoverThrustForce + (bothHeld ? this.props.climbThrustForce : 0)) * level;
    fy -= this.props.verticalDamping * vel.y * level;
    if (vel.y >= this.props.maxVerticalSpeed) fy = Math.min(fy, 0);
    let force = new Vec3(0, fy, 0);

    // Steering (forward glide + left/right banking) is best-effort. It reads
    // jetpackModel's rotation, which may behave unexpectedly once the entity
    // is attached to the player in some SDK versions - if so, we log it and
    // just skip steering rather than losing thrust entirely.
    let forwardFlat = new Vec3(0, 0, 0);
    let right = new Vec3(0, 0, 0);
    try {
      const rot = this.props.jetpackModel ? this.props.jetpackModel.rotation.get() : this.entity.rotation.get();
      let forward = forwardFromQuat(rot);
      if (this.props.invertForwardAxis) forward = vScale(forward, -1);

      // Flatten to the horizontal plane so pitch of the model doesn't dive-bomb you.
      forwardFlat = vNorm(new Vec3(forward.x, 0, forward.z));
      const worldUp = new Vec3(0, 1, 0);
      right = vNorm(vCross(worldUp, forwardFlat));
      if (this.props.invertLateralSteering) right = vScale(right, -1);
    } catch (err) {
      console.error('EXO_JETPACK: steering computation failed, thrust-only fallback engaged.', err);
    }

    // -1 (full left) .. +1 (full right). Both held cancels out to 0, meaning
    // "both engines firing" gives you straight vertical + forward thrust.
    const lateralInput = (this.rightHeld ? 1 : 0) - (this.leftHeld ? 1 : 0);

    force = vAdd(force, vScale(forwardFlat, this.props.forwardThrustForce * level));
    force = vAdd(force, vScale(right, this.props.lateralThrustForce * lateralInput * level));

    // Horizontal drag as a FORCE (not a velocity overwrite) so it combines
    // cleanly with thrust in a single applyForce() call. Calling velocity.set()
    // after applyForce() does not work here - see v1.6.
    const horizVel = new Vec3(vel.x, 0, vel.z);
    const horizSpeed = vLen(horizVel);
    if (horizSpeed > 0.01) {
      const dragForceMag = this.props.horizontalDrag * (horizSpeed / Math.max(1, this.props.maxHorizontalSpeed));
      force = vAdd(force, vScale(vNorm(horizVel), -dragForceMag));
    }

    this.equippedBy.applyForce(force);

    this.logTimer += dt;
    if (this.logTimer >= 0.5) {
      this.logTimer = 0;
      console.log(`EXO_JETPACK v${EXO_JETPACK_VERSION}: status`, {
        thrustLevel: Number(level.toFixed(3)),
        leftHeld: this.leftHeld,
        rightHeld: this.rightHeld,
        appliedForce: { x: Number(force.x.toFixed(3)), y: Number(force.y.toFixed(3)), z: Number(force.z.toFixed(3)) },
        velY: Number(vel.y.toFixed(3)),
      });
    }
  }

  // ---------- AUDIO + FX STATE MANAGEMENT ----------

  private updateSideFX(side: 'left' | 'right', active: boolean) {
    const wasActive = side === 'left' ? this.leftThrusting : this.rightThrusting;
    if (active === wasActive) return;

    if (side === 'left') {
      this.leftThrusting = active;
      this.props.thrustFXL?.scale.set(active ? new Vec3(1.12, 1.12, 1.12) : new Vec3(1.12, 0.1, 1.12));
      this.props.thrustLIGHTL?.as(DynamicLightGizmo)?.intensity.set(active ? 0.5 : 0);
    } else {
      this.rightThrusting = active;
      this.props.thrustFXR?.scale.set(active ? new Vec3(1.12, 1.12, 1.12) : new Vec3(1.12, 0.1, 1.12));
      this.props.thrustLIGHTR?.as(DynamicLightGizmo)?.intensity.set(active ? 0.5 : 0);
    }
  }

  private stopThrustState() {
    this.isThrusting = false;
    this.thrustLevel = 0;
    this.updateSideFX('left', false);
    this.updateSideFX('right', false);
    this.props.SFXhover?.as(AudioGizmo)?.stop();
  }

  private jetpackTINT() {
    this.props.JetpackMeshA?.as(MeshEntity)?.style.tintColor.set(this.props.JetpackCOLORa);
    this.props.JetpackMeshB?.as(MeshEntity)?.style.tintColor.set(this.props.JetpackCOLORb);
    this.props.thrustFXL?.as(MeshEntity)?.style.tintColor.set(this.props.JetpackThrustCOLOR);
    this.props.thrustFXR?.as(MeshEntity)?.style.tintColor.set(this.props.JetpackThrustCOLOR);
  }

  override dispose() {
    this.cleanupInputs();
    this.hideMobileUI();
    if (this.equippedBy) {
      (globalThis as any).GLOBAL_JETPACK_REGISTRY.delete(this.equippedBy.id);
    }
    super.dispose();
  }
}

Component.register(EXO_JETPACK);