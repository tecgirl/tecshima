// =====================================================================
// TimeOfDaySky.ts   (LOCAL script — on the SkyRig asset root)
// Version: 2.1.2   (2026-11-10)
//
// One copy of this rig is spawned per player by TimeOfDayClock.ts. The
// player owns it, only they can see it, and it follows their camera, so
// the dome is always centered on them and never clips.
// Time comes from the server (tod.sync) and is extrapolated locally.
//
// Changelog
//  2.1.2
//   - debugFollow now off by default.
//  2.1.1
//   - Fixed pinned band/clouds getting stuck in X/Z (not following you to
//     other islands). Their position is now computed from the rig's target
//     position plus their built offset, instead of read back after the move.
//  2.1.0
//   - followY back on by default: dome, clouds, stars, sun and moon follow
//     your height, so flying (jetpack/balloon) never gets you near the dome.
//   - pinBandToSeaLevel (default on): the horizon band stays at sea level
//     (rigFixedY) while everything else follows, so climbing/flying doesn't
//     lift it off the ocean (the 2.0.2 treehouse problem).
//   - pinCloudsHeight (default off): optionally keep clouds at their built
//     height so players can fly up to them.
//  2.0.2
//   - followY now defaults to false, and the rig is held at rigFixedY
//     (world Y, default 0) instead of whatever height it spawned at.
//     Keeps the horizon band at sea level when players climb or fly
//     (treehouse, jetpacks).
//  2.0.1
//   - debugFollow prop (default on for now): every 2 s logs where the
//     camera position came from (camera / head / none), the camera
//     position, and the rig position after moving it.
//   - position.set failures are now logged instead of silent.
//  2.0.0
//   - Now a LOCAL script on a per-player sky rig asset.
//   - Sky root follows the local camera (followCamera / followY /
//     followMinStep). Replaces the 1.2.0 area recentering
//     (Catalina / Court / Temple zones removed).
//   - Time keeping, clock text and setTime/setDay API moved to
//     TimeOfDayClock.ts (server). This script listens to tod.sync.
//   - Tint/visibility updates throttled to visualsHz (default 15).
//   - Does nothing while still owned by the server (before hand-off).
//  1.2.0
//   - Area recentering for Catalina, Court, Temple (removed in 2.0.0).
//  1.1.0
//   - Moon uses sunMoonAreOpposite + moonPhaseOffsetDeg; moonYawOffsetDeg
//     for reverse direction. sunAzimuthYawDeg = 90/-90 for an E–W sun.
//   - sunElevation01() follows the real sun angle (was peaking at 06:00).
//   - Removed unused update(dt). Clock "x:60" fix.
//  1.0.0
//   - Original script.
// =====================================================================

import * as hz from "horizon/core";
import LocalCamera from "horizon/camera";

const TOD_SKY_VERSION = "2.1.2";

// Must match the definitions in TimeOfDayClock.ts
const TodSync = new hz.NetworkEvent<{ absHours: number; dayLenSec: number; autoPlay: boolean }>("tod.sync");
const TodRequestSync = new hz.NetworkEvent<{ playerId: number }>("tod.requestSync");

class TimeOfDaySky extends hz.Component<typeof TimeOfDaySky>
{
  static propsDefinition =
  {
    // Entities references (all inside this rig)
    skyDome: { type: hz.PropTypes.Entity },
    horizonBand: { type: hz.PropTypes.Entity },
    starSphere: { type: hz.PropTypes.Entity },

    sunTrack: { type: hz.PropTypes.Entity },
    sunQuad: { type: hz.PropTypes.Entity },

    moonTrack: { type: hz.PropTypes.Entity },
    moonQuad: { type: hz.PropTypes.Entity },

    cloudRing1: { type: hz.PropTypes.Entity },
    cloudDisc: { type: hz.PropTypes.Entity },

    // Follow the player's camera
    followCamera: { type: hz.PropTypes.Boolean, default: true },
    followY: { type: hz.PropTypes.Boolean, default: true },        // true = dome/clouds/sun follow your height
    rigFixedY: { type: hz.PropTypes.Number, default: 0 },          // sea level: rig Y when followY is off, band Y when pinned
    pinBandToSeaLevel: { type: hz.PropTypes.Boolean, default: true },  // keep horizonBand at rigFixedY while the rest follows
    pinCloudsHeight:   { type: hz.PropTypes.Boolean, default: false }, // keep cloud ring/disc at their built height (fly up to them)
    followMinStep: { type: hz.PropTypes.Number, default: 0.25 },   // metres moved before re-positioning
    visualsHz: { type: hz.PropTypes.Number, default: 15 },         // tint updates per second
    debugFollow: { type: hz.PropTypes.Boolean, default: false },    // log follow info every 2 s

    // Sun/Moon path
    sunMoonAreOpposite: { type: hz.PropTypes.Boolean, default: true },
    sunTiltDeg: { type: hz.PropTypes.Number,  default: 0 },
    sunPhaseOffsetDeg: { type: hz.PropTypes.Number, default: 180 },
    sunAzimuthYawDeg: { type: hz.PropTypes.Number, default: 90 },  // 90 or -90 = E–W path
    moonYawOffsetDeg: { type: hz.PropTypes.Number, default: 180 },
    moonPhaseOffsetDeg: { type: hz.PropTypes.Number, default: 180 },

    // Stars
    starsEnabled: { type: hz.PropTypes.Boolean, default: true },
    starsNightStartHour: { type: hz.PropTypes.Number,  default: 20 },
    starsNightEndHour: { type: hz.PropTypes.Number,  default: 6.5 },
    starsNightFadeMinutes: { type: hz.PropTypes.Number,  default: 30 },
    starsRotationSpeed: { type: hz.PropTypes.Number,  default: 2 },

    // Clouds
    cloudsEnabled:     { type: hz.PropTypes.Boolean, default: true },
    cloudRingRotationSpeed:{ type: hz.PropTypes.Number,  default: 1.0 },
    cloudCeilingRotationSpeed:{ type: hz.PropTypes.Number,  default: -1.0 },

    // Horizon band
    horizonSunsetBoost:{ type: hz.PropTypes.Number,  default: 0.6 },

    // Colors
    skyDawnColor: { type: hz.PropTypes.Color, default: "#FF0081" },
    skyNoonColor: { type: hz.PropTypes.Color, default: "#3076DB" },
    skyDuskColor: { type: hz.PropTypes.Color, default: "#FF1000" },
    skyNightColor: { type: hz.PropTypes.Color, default: "#040026" },

    horizonDawnColor: { type: hz.PropTypes.Color, default: "#FF8600" },
    horizonNoonColor: { type: hz.PropTypes.Color, default: "#7FB8F2" },
    horizonDuskColor: { type: hz.PropTypes.Color, default: "#FF7600" },
    horizonNightColor: { type: hz.PropTypes.Color, default: "#000000ff" },

    cloudsDawnColor: { type: hz.PropTypes.Color, default: "#FF4D98" },
    cloudsNoonColor: { type: hz.PropTypes.Color, default: "#FFFFFF" },
    cloudsDuskColor: { type: hz.PropTypes.Color, default: "#DE130A" },
    cloudsNightColor: { type: hz.PropTypes.Color, default: "#0B0B2A" },

    sunDawnColor: { type: hz.PropTypes.Color, default: "#FFB700" },
    sunNoonColor: { type: hz.PropTypes.Color, default: "#FFEF62" },
    sunDuskColor: { type: hz.PropTypes.Color, default: "#FF1B00" },
    sunNightColor: { type: hz.PropTypes.Color, default: "#000000ff" },

    moonDawnColor: { type: hz.PropTypes.Color, default: "#EBEDBF" },
    moonNoonColor: { type: hz.PropTypes.Color, default: "#EBEDBF" },
    moonDuskColor: { type: hz.PropTypes.Color, default: "#EBEDBF" },
    moonNightColor: { type: hz.PropTypes.Color, default: "#EBEDBF" },
  };

  private _active = false;
  private _synced = false;
  private _autoPlay = true;
  private _dayLenSec = 300;
  private _absHours = 9;
  private _timeHrs = 9;
  private _t01 = 9 / 24;
  private _visualsTimer = 0;
  private _lastFollow?: hz.Vec3;
  private _debugTimer = 0;

  preStart()
  {
    this.connectLocalBroadcastEvent(hz.World.onUpdate, (d: { deltaTime: number }) => this.tick(d.deltaTime || 0));
    this.connectNetworkBroadcastEvent(TodSync, (d) => this.onSync(d));
  }

  start()
  {
    const owner = this.entity.owner.get();
    if (!owner || owner.id === this.world.getServerPlayer().id) {
      // still on the server, waiting for TimeOfDayClock to hand it to a player
      this._active = false;
      return;
    }
    this._active = true;
    console.log(`[ToD] TimeOfDaySky v${TOD_SKY_VERSION} active for ${owner.name.get()}`);

    this.sendNetworkBroadcastEvent(TodRequestSync, { playerId: owner.id });
    this.capturePins();
    this.followCamera(true);
    this.applyTransforms(0);
    this.applyVisuals();
  }

  // ---------- time sync ----------
  private onSync(d: { absHours: number; dayLenSec: number; autoPlay: boolean })
  {
    if (!this._active) return;
    this._dayLenSec = Math.max(1, d.dayLenSec);
    this._autoPlay = d.autoPlay;

    const diff = d.absHours - this._absHours;
    // first sync or big jump (setTime) → snap; small drift → ease toward it
    if (!this._synced || Math.abs(diff) > 0.1) this._absHours = d.absHours;
    else this._absHours += diff * 0.25;
    this._synced = true;
    this.updateTime();
  }

  private updateTime()
  {
    this._timeHrs = this.wrap24(this._absHours);
    this._t01 = this._timeHrs / 24;
  }

  private tick(dt: number)
  {
    if (!this._active) return;

    if (this._autoPlay) this._absHours += (24 / this._dayLenSec) * dt;
    this.updateTime();

    this.followCamera(false);
    this.debugFollow(dt);
    this.applyTransforms(dt);

    this._visualsTimer += dt;
    if (this._visualsTimer >= 1 / Math.max(1, Number(this.props.visualsHz))) {
      this._visualsTimer = 0;
      this.applyVisuals();
    }
  }

  // ---------- follow camera ----------
  private _camSource = "none";

  private getCameraPos(): hz.Vec3 | undefined
  {
    try {
      const p = LocalCamera.position.get();
      if (p) { this._camSource = "camera"; return p; }
    } catch (err) { this._camSource = `camera failed: ${err}`; }
    try {
      const p = this.entity.owner.get().head.position.get();
      if (p) { this._camSource = "head"; return p; }
    } catch (err) { this._camSource = `head failed: ${err}`; }
    return undefined;
  }

  // entities held at a fixed world height while the rig follows the camera.
  // X/Z offsets from the rig are captured once and applied to the rig's
  // TARGET position (reading the child back right after moving the parent
  // returns its old position and would pin it in place).
  private _pins: { e: hz.Entity; dx: number; dz: number; y: number }[] = [];

  private capturePins()
  {
    const rig = this.entity.position.get();
    const seaY = Number(this.props.rigFixedY);
    const add = (e: hz.Entity | undefined) => {
      if (!e) return;
      try {
        const p = e.position.get();
        this._pins.push({ e, dx: p.x - rig.x, dz: p.z - rig.z, y: seaY + (p.y - rig.y) });
      } catch {}
    };
    if (this.props.pinBandToSeaLevel) add(this.props.horizonBand);
    if (this.props.pinCloudsHeight) { add(this.props.cloudRing1); add(this.props.cloudDisc); }
  }

  private applyPins(rigTarget: hz.Vec3)
  {
    for (const p of this._pins) {
      try { p.e.position.set(new hz.Vec3(rigTarget.x + p.dx, p.y, rigTarget.z + p.dz)); } catch {}
    }
  }

  private followCamera(force: boolean)
  {
    if (!this.props.followCamera) return;

    const cam = this.getCameraPos();
    if (!cam) return;

    const target = this.props.followY ? cam : new hz.Vec3(cam.x, Number(this.props.rigFixedY), cam.z);

    if (!force && this._lastFollow && this.dist(target, this._lastFollow) < Number(this.props.followMinStep)) return;
    this._lastFollow = target;
    try {
      this.entity.position.set(target);
      if (this.props.followY) this.applyPins(target);
    } catch (err) {
      console.warn("[ToD] rig position.set failed", err);
    }
  }

  private debugFollow(dt: number)
  {
    if (!this.props.debugFollow) return;
    this._debugTimer += dt;
    if (this._debugTimer < 2) return;
    this._debugTimer = 0;

    const f = (v?: hz.Vec3) => v ? `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})` : "none";
    const cam = this.getCameraPos();
    const rig = this.entity.position.get();
    let dome: hz.Vec3 | undefined;
    try { dome = this.props.skyDome?.position.get(); } catch {}
    console.log(`[ToD] follow src=${this._camSource} cam=${f(cam)} rig=${f(rig)} dome=${f(dome)} followCamera=${this.props.followCamera}`);
  }

  // ---------- transforms ----------
  private sunAngleDeg(): number
  {
    return this._t01 * 360 + Number(this.props.sunPhaseOffsetDeg);
  }

  private applyTransforms(dt: number)
  {
    const sunAngle = this.sunAngleDeg();
    const sunYaw   = Number(this.props.sunAzimuthYawDeg);
    const tilt     = Number(this.props.sunTiltDeg);

    this.setEuler(this.props.sunTrack, { x: sunAngle, y: sunYaw, z: tilt });

    const moonAngle = sunAngle + (this.props.sunMoonAreOpposite ? Number(this.props.moonPhaseOffsetDeg) : 0);
    const moonYaw   = sunYaw + Number(this.props.moonYawOffsetDeg);
    this.setEuler(this.props.moonTrack, { x: moonAngle, y: moonYaw, z: tilt });

    this.addRoll(this.props.starSphere, this.props.starsRotationSpeed * dt);
    if (this.props.cloudsEnabled) {
      this.addYaw(this.props.cloudRing1, this.props.cloudRingRotationSpeed * dt);
      this.addYaw(this.props.cloudDisc,  this.props.cloudCeilingRotationSpeed * dt);
    }
  }

  // ---------- visuals ----------
  private applyVisuals()
  {
    const skyRGB     = this.sampleFourPointColors(this.palette("sky"),     this._timeHrs);
    const horizonRGB = this.sampleFourPointColors(this.palette("horizon"), this._timeHrs);
    const cloudRGB   = this.sampleFourPointColors(this.palette("clouds"),  this._timeHrs);
    const sunRGB     = this.sampleFourPointColors(this.palette("sun"),     this._timeHrs);
    const moonRGB    = this.sampleFourPointColors(this.palette("moon"),    this._timeHrs);

    this.setTintRGB(this.props.skyDome, skyRGB);

    const boost = this.clamp01(Number(this.props.horizonSunsetBoost) * (1 - this.sunElevation01()));
    this.setTintRGB(this.props.horizonBand, this.lerpRGB(horizonRGB, this.white(), boost));

    const cloudsOn = !!this.props.cloudsEnabled;
    this.setVisible(this.props.cloudRing1, cloudsOn);
    this.setVisible(this.props.cloudDisc,  cloudsOn);
    if (cloudsOn) {
      this.setTintRGB(this.props.cloudRing1, cloudRGB);
      this.setTintRGB(this.props.cloudDisc,  cloudRGB);
    }

    this.setTintRGB(this.props.sunQuad,  sunRGB);
    this.setTintRGB(this.props.moonQuad, moonRGB);

    if (this.props.starsEnabled) {
      const night = this.nightBrightness01(
        this._timeHrs,
        Number(this.props.starsNightStartHour),
        Number(this.props.starsNightEndHour),
        Number(this.props.starsNightFadeMinutes)
      );
      this.setVisible(this.props.starSphere, night > 0.01);
      this.setTintRGB(this.props.starSphere, { r: night, g: night, b: night });
    } else {
      this.setVisible(this.props.starSphere, false);
    }
  }

  // ---------- color sampling ----------
  private sampleFourPointColors(palette: ReadonlyArray<HzColorOrHex>, hour: number): RGB
  {
    const C = [0,1,2,3].map(i => this.toRGB(palette[i]));

    const DAWN_CENTER = 7.5;
    const DUSK_CENTER = 19.5;
    const PRE_DAWN_H  = 1.0;
    const DAWN_H      = 1.7;
    const PRE_DUSK_H  = 2.0;
    const POST_DUSK_H = .5;

    const h = this.wrap24(hour);

    const preDawnA  = this.wrap24(DAWN_CENTER - PRE_DAWN_H);
    const preDawnB  = this.wrap24(DAWN_CENTER);
    const dawnA     = this.wrap24(DAWN_CENTER);
    const dawnB     = this.wrap24(DAWN_CENTER + DAWN_H);
    const preDuskA  = this.wrap24(DUSK_CENTER - PRE_DUSK_H);
    const preDuskB  = this.wrap24(DUSK_CENTER);
    const postDuskA = this.wrap24(DUSK_CENTER);
    const postDuskB = this.wrap24(DUSK_CENTER + POST_DUSK_H);

    const ease = (ha:number, hb:number, x:number) => {
      const t = this.hourLerp01(x, ha, hb);
      return this.clamp01(t*t*t*(t*(t*6 - 15) + 10));
    };

    if (this.inHourRange(h, preDawnA, preDawnB))   return this.lerpRGB(C[0], C[1], ease(preDawnA, preDawnB, h));
    if (this.inHourRange(h, dawnA, dawnB))         return this.lerpRGB(C[1], C[2], ease(dawnA, dawnB, h));
    if (this.inHourRange(h, dawnB, preDuskA))      return C[2];
    if (this.inHourRange(h, preDuskA, preDuskB))   return this.lerpRGB(C[2], C[3], ease(preDuskA, preDuskB, h));
    if (this.inHourRange(h, postDuskA, postDuskB)) return this.lerpRGB(C[3], C[0], ease(postDuskA, postDuskB, h));
    return C[0];
  }

  private toRGB(c: HzColorOrHex): RGB
  {
    if (!c) return { r:1, g:1, b:1 };
    if (typeof c === "string") return this.hexToRGB(c);
    const r = (c as any).r, g = (c as any).g, b = (c as any).b;
    return { r: this.clamp01(r), g: this.clamp01(g), b: this.clamp01(b) };
  }

  private palette(prefix: "sky"|"horizon"|"clouds"|"sun"|"moon"): ReadonlyArray<HzColorOrHex>
  {
    const p:any = this.props;
    return [ p[`${prefix}NightColor`], p[`${prefix}DawnColor`], p[`${prefix}NoonColor`], p[`${prefix}DuskColor`] ];
  }

  // ---------- time helpers ----------
  private sunElevation01(): number
  {
    const a = this.sunAngleDeg() * Math.PI / 180;
    return (Math.cos(a) + 1) * 0.5; // 1 at noon, 0 at midnight
  }

  private nightBrightness01(hour: number, start: number, end: number, fadeMinutes: number): number
  {
    const fadeHrs = Math.max(1/60, fadeMinutes/60);
    const isNight = start < end ? (hour >= start && hour < end) : (hour >= start || hour < end);
    const fadeInStart  = this.wrap24(start),         fadeInEnd  = this.wrap24(start + fadeHrs);
    const fadeOutStart = this.wrap24(end - fadeHrs), fadeOutEnd = this.wrap24(end);
    let v = isNight ? 1 : 0;
    if (this.inHourRange(hour, fadeInStart,  fadeInEnd))  v = this.smooth01(this.hourLerp01(hour, fadeInStart,  fadeInEnd));
    if (this.inHourRange(hour, fadeOutStart, fadeOutEnd)) v = 1 - this.smooth01(this.hourLerp01(hour, fadeOutStart, fadeOutEnd));
    return this.clamp01(v);
  }

  // ---------- engine bindings ----------
  private getEuler(entity: any): {x:number;y:number;z:number}
  {
    if (!entity) return {x:0,y:0,z:0};
    try {
      const q = entity.rotation?.get?.();
      if (q?.toEuler) {
        const e = q.toEuler(hz.EulerOrder.YXZ);
        return { x: e.x, y: e.y, z: e.z };
      }
    } catch {}
    return {x:0,y:0,z:0};
  }

  private setEuler(entity: any, e: {x:number;y:number;z:number})
  {
    if (!entity) return;
    try {
      const q = hz.Quaternion.fromEuler(new hz.Vec3(e.x, e.y, e.z), hz.EulerOrder.YXZ);
      entity.rotation?.set?.(q);
    } catch (err) {
      console.warn("[ToD] rotation.set failed on", entity, err);
    }
  }

  private addYaw(entity: any, addDeg: number)
  {
    if (!entity || !addDeg) return;
    const e = this.getEuler(entity);
    this.setEuler(entity, { x: e.x, y: e.y + addDeg, z: e.z });
  }

  private addRoll(entity: any, addDeg: number)
  {
    if (!entity || !addDeg) return;
    const e = this.getEuler(entity);
    this.setEuler(entity, { x: e.x, y: e.y, z: e.z + addDeg });
  }

  private setTintRGB(target: any, rgb: RGB)
  {
    if (!target) return;
    let mesh: any;
    try { mesh = target.as(hz.MeshEntity); } catch {}
    if (!mesh?.style?.tintColor) return;

    const c = this.clampRGB(rgb);
    try {
      const ts = mesh.style.tintStrength;
      if (ts?.get && ts?.set && this.clamp01(ts.get() ?? 0) <= 0) ts.set(1);
    } catch {}
    mesh.style.tintColor.set(new hz.Color(c.r, c.g, c.b));
  }

  private setVisible(entity: any, vis: boolean)
  {
    if (!entity) return;
    if (entity.visible?.set) entity.visible.set(vis);
    else if (entity.setVisible) entity.setVisible(vis);
  }

  // ---------- math/color utils ----------
  private dist(a: hz.Vec3, b: hz.Vec3) { const dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z; return Math.sqrt(dx*dx+dy*dy+dz*dz); }
  private clamp01(v:number){ return Math.max(0, Math.min(1, v)); }
  private clampRGB(c: RGB): RGB { return { r: this.clamp01(c.r), g: this.clamp01(c.g), b: this.clamp01(c.b) }; }
  private white(): RGB { return { r:1, g:1, b:1 }; }
  private lerpRGB(a: RGB, b: RGB, t: number): RGB { t = this.clamp01(t); return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }; }
  private smooth01(t: number) { t = this.clamp01(t); return t*t*(3-2*t); }
  private invLerp(a: number, b: number, v: number) { return this.clamp01((v - a) / (b - a)); }
  private hexToRGB(hex: string): RGB { const h = hex.replace("#",""); return { r: parseInt(h.slice(0,2),16)/255, g: parseInt(h.slice(2,4),16)/255, b: parseInt(h.slice(4,6),16)/255 }; }
  private wrap24(h: number) { let x = h % 24; if (x < 0) x += 24; return x; }
  private inHourRange(h: number, a: number, b: number) { h=this.wrap24(h); a=this.wrap24(a); b=this.wrap24(b); return a<=b ? (h>=a&&h<b) : (h>=a||h<b); }
  private hourLerp01(h: number, a: number, b: number)
  {
    h=this.wrap24(h); a=this.wrap24(a); b=this.wrap24(b);
    if (a<=b) return this.invLerp(a,b,h);
    const span=(24-a)+b, pos= h>=a ? (h-a):(24-a+h);
    return this.clamp01(pos/span);
  }
}

type RGB = { r:number; g:number; b:number };
type HzColor = { r:number; g:number; b:number };
type HzColorOrHex = HzColor | string;

hz.Component.register(TimeOfDaySky);