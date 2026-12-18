// =====================================================================
// TimeOfDayClock.ts   (SERVER script)
// Version: 2.3.1   (2026-11-10)
//
// Owns the shared time of day for the whole world, drives the clock text,
// and gives every player their own private sky rig (spawned from the
// SkyRig asset, owned by that player, visible only to that player).
// The sky rig itself runs TimeOfDaySky.ts (LOCAL) and follows the
// player's camera so the dome never clips.
//
// Changelog
//  2.3.1
//   - Compile fix: Array.from(map.values()) instead of spreading an
//     iterator (Horizon's TS target rejects [...iterator]).
//  2.3.0
//   - screenHud prop: the screen-overlay WatchHUD gizmo is hidden from VR
//     players (overlay UI does show in VR, where it can't be tapped).
//     Updated when VR players join/leave.
//  2.2.5
//   - The clock listens to its own tod.minute (no-op), so Horizon never
//     warns "no listeners" — e.g. in the moment a wrist-watch HUD moves
//     from server to client. Removed the 2.2.2/2.2.4 send gating; the
//     minute is always sent and a tod.minuteRequest just resends it.
//  2.2.4
//   - tod.minute is only sent while a server-side WatchHud has sent a
//     heartbeat (tod.minuteRequest) in the last 5 s. Fixes the repeating
//     "tod.minute ... no listeners" warning after a HUD moves to a client.
//  2.2.3
//   - tod.sync now also carries startDay so client-side HUDs (wrist watch)
//     can show the correct day number. TimeOfDaySky ignores the extra field.
//  2.2.2
//   - Only sends "tod.minute" after a WatchHud has asked for the time
//     (tod.minuteRequest). Stops the "no listeners" warning that appeared
//     when the clock started before the HUD.
//  2.2.1
//   - Logs each joining player's device type and whether a wrist watch
//     will spawn (and warns if wristWatchAsset is not set).
//   - wristWatchForEveryone prop for testing the watch on desktop/mobile.
//  2.2.0
//   - wristWatchAsset: VR players also get a personal wrist watch
//     (spawned, visible only to them, root owned by them; deleted on leave).
//   - Spawning refactored into spawnPersonal() for both assets.
//  2.1.0
//   - Sends a server-side LocalEvent "tod.minute" {day, hour, minute}
//     whenever the displayed minute changes, and answers
//     "tod.minuteRequest". Used by WatchHud.ts.
//   - Clock values are computed even when no clockText is assigned.
//  2.0.0
//   - New file. Time keeping, clock text and the creator API
//     (setTime / setDay / setAutoPlay / setDayLength) moved here from
//     TimeOfDaySky.ts.
//   - Spawns one SkyRig per player on join, deletes it on leave.
//   - Broadcasts the time (tod.sync) every syncIntervalSeconds and
//     whenever it changes; answers tod.requestSync from new rigs.
//   - Clock text only updates when the displayed text changes
//     (was every frame).
// =====================================================================

import * as hz from "horizon/core";

const TOD_CLOCK_VERSION = "2.3.1";

// Server-side events for HUDs (must match WatchHud.ts)
const TodMinute = new hz.LocalEvent<{ day: number; hour: number; minute: number }>("tod.minute");
const TodMinuteRequest = new hz.LocalEvent<{}>("tod.minuteRequest");

// Must match the definitions in TimeOfDaySky.ts
const TodSync = new hz.NetworkEvent<{ absHours: number; dayLenSec: number; autoPlay: boolean; startDay?: number }>("tod.sync");
const TodRequestSync = new hz.NetworkEvent<{ playerId: number }>("tod.requestSync");

class TimeOfDayClock extends hz.Component<typeof TimeOfDayClock>
{
  static propsDefinition =
  {
    // Sky rig template (asset containing the sky + TimeOfDaySky.ts, Local)
    skyRigAsset: { type: hz.PropTypes.Asset },
    // Wrist watch for VR players (WristFollow.ts Local on root + WatchHud.ts on a World-mode UI gizmo)
    wristWatchAsset: { type: hz.PropTypes.Asset },
    wristWatchForEveryone: { type: hz.PropTypes.Boolean, default: false }, // testing: spawn for non-VR too
    // Screen-overlay WatchHUD gizmo: hidden from VR players (they get the wrist watch)
    screenHud: { type: hz.PropTypes.Entity },

    // Global time controls
    autoProgressTime: { type: hz.PropTypes.Boolean, default: true },
    dayLengthSeconds: { type: hz.PropTypes.Number,  default: 300 },
    defaultStartingHour: { type: hz.PropTypes.Number,  default: 9 },
    defaultStartingDay: { type: hz.PropTypes.Number,  default: 1 },
    syncIntervalSeconds: { type: hz.PropTypes.Number, default: 2 },

    // Clock
    clockText: { type: hz.PropTypes.Entity },
    use24HourClock: { type: hz.PropTypes.Boolean, default: false },
  };

  private _autoPlay = true;
  private _dayLenSec = 300;
  private _absHours = 0;   // hours since start of defaultStartingDay
  private _syncTimer = 0;
  private _lastClockTxt = "";
  private _lastMinuteKey = "";

  private _rigs = new Map<number, hz.Entity>();
  private _pending = new Set<number>();
  private _present = new Set<number>();
  private _watches = new Map<number, hz.Entity>();
  private _vrPlayers = new Map<number, hz.Player>();
  private _watchPending = new Set<number>();

  preStart()
  {
    this.connectLocalBroadcastEvent(hz.World.onUpdate, (d: { deltaTime: number }) => this.tick(d.deltaTime || 0));

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerEnterWorld, (p: hz.Player) => {
      this._present.add(p.id);
      this.spawnRigFor(p);
    });
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (p: hz.Player) => {
      this._present.delete(p.id);
      this.removeRigFor(p.id);
    });

    this.connectNetworkBroadcastEvent(TodRequestSync, () => this.sendSync());
    // Always-present no-op listener: tod.minute then never has "no listeners",
    // whether or not a server-side WatchHud exists at the moment.
    this.connectLocalBroadcastEvent(TodMinute, () => {});

    this.connectLocalBroadcastEvent(TodMinuteRequest, () => {
      this._lastMinuteKey = ""; // resend the current minute to whoever asked
      this.updateClockText();
    });
  }

  start()
  {
    console.log(`[ToD] TimeOfDayClock v${TOD_CLOCK_VERSION}`);

    this._autoPlay  = !!this.props.autoProgressTime;
    this._dayLenSec = Math.max(1, Number(this.props.dayLengthSeconds));
    this._absHours  = this.wrap24(Number(this.props.defaultStartingHour));
    this.updateClockText();

    if (!this.props.skyRigAsset) console.warn("[ToD] skyRigAsset is not set — no skies will spawn");

    // players already in the world (e.g. after a script reload)
    for (const p of this.world.getPlayers()) {
      this._present.add(p.id);
      this.spawnRigFor(p);
    }
  }

  private tick(dt: number)
  {
    if (this._autoPlay) this._absHours += (24 / this._dayLenSec) * dt;

    this._syncTimer += dt;
    if (this._syncTimer >= Math.max(0.25, Number(this.props.syncIntervalSeconds))) {
      this._syncTimer = 0;
      this.sendSync();
    }
    this.updateClockText();
  }

  private sendSync()
  {
    this.sendNetworkBroadcastEvent(TodSync, {
      absHours: this._absHours,
      dayLenSec: this._dayLenSec,
      autoPlay: this._autoPlay,
      startDay: (this.props.defaultStartingDay | 0) || 1,
    });
  }

  // ---------- per-player assets (sky rig for everyone, wrist watch for VR) ----------
  private spawnRigFor(player: hz.Player)
  {
    this.spawnPersonal(player, this.props.skyRigAsset, "sky rig", this._rigs, this._pending, true);

    let device = "unknown";
    let isVR = false;
    try {
      const d = player.deviceType.get();
      device = String(d);
      isVR = d === hz.PlayerDeviceType.VR;
    } catch (err) { device = `error: ${err}`; }

    if (isVR) { this._vrPlayers.set(player.id, player); this.updateScreenHudVisibility(); }

    const want = isVR || !!this.props.wristWatchForEveryone;
    console.log(`[ToD] ${player.name.get()} device=${device} vr=${isVR} wristWatch=${want ? "yes" : "no"}${this.props.wristWatchAsset ? "" : " (wristWatchAsset NOT SET)"}`);
    if (want) this.spawnPersonal(player, this.props.wristWatchAsset, "wrist watch", this._watches, this._watchPending, false);
  }

  private spawnPersonal(
    player: hz.Player,
    asset: hz.Asset | undefined,
    label: string,
    map: Map<number, hz.Entity>,
    pending: Set<number>,
    ownChildren: boolean,
  ) {
    if (!asset || map.has(player.id) || pending.has(player.id)) return;
    pending.add(player.id);

    this.world.spawnAsset(asset, player.position.get()).then((ents: hz.Entity[]) => {
      pending.delete(player.id);
      const root = ents[0];
      if (!root) return;

      // player left while we were spawning
      if (!this._present.has(player.id)) {
        ents.forEach(e => this.world.deleteAsset(e));
        return;
      }
      map.set(player.id, root);

      // only this player sees it; this player owns it (children first, root last)
      const all: hz.Entity[] = [];
      ents.forEach(e => this.collect(e, all));
      for (const e of all) {
        try { e.setVisibilityForPlayers([player], hz.PlayerVisibilityMode.VisibleTo); } catch {}
      }
      if (ownChildren) for (const e of all) if (e !== root) { try { e.owner.set(player); } catch {} }
      root.owner.set(player);

      console.log(`[ToD] ${label} spawned for ${player.name.get()}`);
    }).catch((err: any) => {
      pending.delete(player.id);
      console.warn(`[ToD] ${label} spawn failed`, err);
    });
  }

  // hide the screen-overlay HUD (and everything under it) from VR players
  private updateScreenHudVisibility()
  {
    const hud = this.props.screenHud;
    if (!hud) return;
    const vr = Array.from(this._vrPlayers.values());
    const all: hz.Entity[] = [];
    this.collect(hud, all);
    for (const e of all) {
      try {
        if (vr.length) e.setVisibilityForPlayers(vr, hz.PlayerVisibilityMode.HiddenFrom);
        else e.resetVisibilityForPlayers();
      } catch (err) { console.warn("[ToD] screenHud visibility failed", err); }
    }
  }

  private removeRigFor(playerId: number)
  {
    if (this._vrPlayers.delete(playerId)) this.updateScreenHudVisibility();

    for (const map of [this._rigs, this._watches]) {
      const root = map.get(playerId);
      map.delete(playerId);
      if (root) this.world.deleteAsset(root);
    }
  }

  private collect(e: hz.Entity, out: hz.Entity[])
  {
    out.push(e);
    for (const c of e.children.get()) this.collect(c, out);
  }

  // ---------- public API for creators ----------
  setTime(hours: number)
  {
    this._absHours = Math.floor(this._absHours / 24) * 24 + this.wrap24(hours);
    this.sendSync();
    this.updateClockText();
  }

  setDay(dayNumber: number)
  {
    const startDay = (this.props.defaultStartingDay | 0) || 1;
    const day = Math.max(1, dayNumber | 0);
    this._absHours = (day - startDay) * 24 + this.wrap24(this._absHours);
    this.sendSync();
    this.updateClockText();
  }

  setAutoPlay(on: boolean) { this._autoPlay = !!on; this.sendSync(); }
  setDayLength(seconds: number) { this._dayLenSec = Math.max(1, seconds | 0); this.sendSync(); }

  // ---------- clock ----------
  private updateClockText()
  {
    const startDay = (this.props.defaultStartingDay | 0) || 1;
    const dayNum = startDay + Math.floor(this._absHours / 24);
    const hrs = this.wrap24(this._absHours);
    let h = Math.floor(hrs);
    let m = Math.floor((hrs - h) * 60 + 0.5);
    if (m >= 60) { m -= 60; h = (h + 1) % 24; }

    const minuteKey = `${dayNum}:${h}:${m}`;
    if (minuteKey !== this._lastMinuteKey) {
      this._lastMinuteKey = minuteKey;
      this.sendLocalBroadcastEvent(TodMinute, { day: dayNum, hour: h, minute: m });
    }

    const target = this.props.clockText;
    if (!target) return;

    const hhmm = this.props.use24HourClock ? this.fmt24(h, m) : this.fmt12(h, m);
    const txt = `<font=bangers sdf><material=bangers sdf glow>Day ${dayNum}\n<font=roboto-bold sdf><material=roboto-bold sdf - drop shadow>${hhmm}`;

    if (txt === this._lastClockTxt) return;
    this._lastClockTxt = txt;
    target.as(hz.TextGizmo)?.text.set(txt);
  }

  private fmt12(h: number, m: number): string
  {
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    return `${h12}:${m.toString().padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  private fmt24(h: number, m: number): string
  {
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
  }

  private wrap24(h: number) { let x = h % 24; if (x < 0) x += 24; return x; }
}

hz.Component.register(TimeOfDayClock);
