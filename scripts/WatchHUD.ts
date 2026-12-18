// =====================================================================
// WatchHud.ts   (SERVER script on a Custom UI gizmo, Screen Overlay)
// Version: 1.7.2   (2026-11-10)
//
// 80s digital-watch style HUD showing the world's time of day in 24-hour
// format, drawn as 7-segment LCD digits (with faint "ghost" segments like
// a real LCD) and a blinking colon.
// Gets its time from TimeOfDayClock.ts (v2.1.0+) via "tod.minute".
//
// Two uses:
//  - Screen Overlay gizmo (mobile/desktop): wristMode OFF, sits at the
//    bottom center of the screen.
//  - World-mode gizmo inside the WristWatch asset (VR): wristMode ON,
//    centered in its panel; WristFollow.ts keeps it on the player's wrist.
//
// Changelog
//  1.7.2
//   - edgeOffset / sideOffset are no longer multiplied by scale, so a
//     smaller watch keeps the same distance from the screen edges and
//     doesn't clip into rounded phone corners.
//  1.7.1
//   - More breathing room by default: edgeOffset 16 → 28, sideOffset 24 → 36.
//  1.7.0
//   - New default placement: bottom-right corner (placeAtTop off,
//     alignRight on). sideOffset = gap from the right edge.
//     Turn alignRight off to center it again.
//  1.6.2
//   - Desktop shortcut: a HUD running on a client now listens for the
//     same-device LocalEvent tod.watchToggleLocal (a client's own network
//     broadcast doesn't come back to it). Server HUD still uses the
//     network event. Log says which path delivered it.
//  1.6.1
//   - Desktop shortcut also works when this HUD runs on a client (reacts
//     only to its own player there). Logs each toggle it receives.
//  1.6.0
//   - Listens for tod.watchToggle from WatchToggleInput.ts (desktop
//     shortcut) and toggles that player's watch/icon. Tracks per-player
//     collapsed state so the toggle knows which way to go.
//  1.5.1
//   - Server HUD sends tod.minuteRequest every 2 s as a heartbeat (was:
//     only until the first time arrived), so the clock knows a listener
//     is still there.
//  1.5.0
//   - Fixed "--:--": on the server the HUD re-asks for the time every
//     second until the clock answers (the clock could start after the HUD).
//   - Works when running on a client (wrist watch): uses the network
//     tod.sync from TimeOfDayClock and extrapolates locally, instead of the
//     server-only tod.minute. No more tod.minuteRequest warning on clients.
//   - Logs whether it runs on server or client.
//  1.4.1
//   - iconScale prop: the collapsed watch icon now has its own size,
//     independent of scale (which now only sizes the full watch).
//  1.4.0
//   - Tap the watch to shrink it to a small watch icon; tap the icon to
//     bring it back. Per player (one player's tap doesn't affect others).
//     Requires the gizmo's Input mode = "Interactive, non blocking".
//   - Not used in wristMode (VR wrist watch always shows the full face).
//  1.3.0
//   - Silver bezel (#C8CBCE, darker silver rim). Brand text now near-black,
//     accent red-orange and small print a deeper blue so they read on silver.
//     LCD glass and its black frame unchanged.
//  1.2.0
//   - placeAtTop (default on): overlay sits at the top center, clear of
//     the Court's shooting progress bar. bottomOffset renamed edgeOffset
//     (distance from whichever edge it's on).
//  1.1.0
//   - Fixed the bezel stretching full screen width (brand row no longer
//     uses width 100%; bezel shrink-wraps its content).
//   - wristMode prop: center the watch in the panel instead of bottom.
//  1.0.0
//   - First version.
// =====================================================================

import * as hz from "horizon/core";
import { UIComponent, UINode, View, Text, Binding, Pressable } from "horizon/ui";

const WATCH_HUD_VERSION = "1.7.2";

// Must match TimeOfDayClock.ts
const TodMinute = new hz.LocalEvent<{ day: number; hour: number; minute: number }>("tod.minute");
const TodMinuteRequest = new hz.LocalEvent<{}>("tod.minuteRequest");
const TodSync = new hz.NetworkEvent<{ absHours: number; dayLenSec: number; autoPlay: boolean; startDay?: number }>("tod.sync");
const TodRequestSync = new hz.NetworkEvent<{ playerId: number }>("tod.requestSync");
// Must match WatchToggleInput.ts
const WatchToggle = new hz.NetworkEvent<{ playerId: number }>("tod.watchToggle");
const WatchToggleLocal = new hz.LocalEvent<{ playerId: number }>("tod.watchToggleLocal");

// Which segments are lit for each character
//    aaa
//   f   b
//    ggg
//   e   c
//    ddd
const SEGMENTS: Record<string, string> = {
  "0": "abcdef", "1": "bc",     "2": "abdeg",  "3": "abcdg",  "4": "bcfg",
  "5": "acdfg",  "6": "acdefg", "7": "abc",    "8": "abcdefg", "9": "abcdfg",
  "-": "g",      " ": "",
};

// LCD palette
const LCD_BG   = "#A8B69B"; // greenish-grey glass
const SEG_ON   = "#1C2118"; // dark segment
const SEG_OFF  = "#9AA88D"; // ghost segment (slightly darker than glass)
const BEZEL    = "#C8CBCE"; // brushed silver
const BEZEL_HI = "#8D9195"; // darker silver rim
const ACCENT   = "#C2461B"; // red-orange accent text (reads on silver)
const LABEL    = "#1E1F21"; // near-black brand text
const SUBLABEL = "#2C5DA6"; // blue small print

class WatchHud extends UIComponent<typeof WatchHud>
{
  static propsDefinition = {
    brandText:    { type: hz.PropTypes.String,  default: "TECSHIMA" },
    accentText:   { type: hz.PropTypes.String,  default: "ALARM CHRONOGRAPH" },
    footerText:   { type: hz.PropTypes.String,  default: "WATER  RESIST" },
    showDay:      { type: hz.PropTypes.Boolean, default: true },
    blinkColon:   { type: hz.PropTypes.Boolean, default: true },
    scale:        { type: hz.PropTypes.Number,  default: 1 },   // full watch size
    iconScale:    { type: hz.PropTypes.Number,  default: 1 },   // collapsed icon size (independent)
    placeAtTop:   { type: hz.PropTypes.Boolean, default: false }, // false = bottom of screen
    alignRight:   { type: hz.PropTypes.Boolean, default: true },  // false = centered
    edgeOffset:   { type: hz.PropTypes.Number,  default: 28 },  // px from the top/bottom edge
    sideOffset:   { type: hz.PropTypes.Number,  default: 36 },  // px from the right edge (when alignRight)
    wristMode:    { type: hz.PropTypes.Boolean, default: false }, // true for the VR wrist panel
  };

  private _digits = [new Binding("-"), new Binding("-"), new Binding("-"), new Binding("-")];
  private _dayText = new Binding("DAY --");
  private _colonOn = true;
  private _colonColor = new Binding(SEG_ON);
  private _collapsed = new Binding<boolean>(false); // set per player

  initializeUI(): UINode
  {
    const s = Math.max(0.3, Number(this.props.scale) || 1);
    const px = (n: number) => Math.round(n * s);

    const si = Math.max(0.3, Number(this.props.iconScale) || 1);
    const pxIcon = (n: number) => Math.round(n * si);

    const wrist = !!this.props.wristMode;
    const top = !!this.props.placeAtTop;
    const edge = wrist ? 0 : Math.round(Number(this.props.edgeOffset)); // not scaled: stays clear of rounded screen corners

    return View({
      style: {
        position: "absolute",
        width: "100%",
        height: "100%",
        justifyContent: wrist ? "center" : (top ? "flex-start" : "flex-end"),
        alignItems: (!wrist && this.props.alignRight) ? "flex-end" : "center",
        paddingTop: top ? edge : 0,
        paddingBottom: top ? 0 : edge,
        paddingRight: (!wrist && this.props.alignRight) ? Math.round(Number(this.props.sideOffset)) : 0,
      },
      children: wrist ? [this.buildWatch(px, s)] : [
        // full watch: tap to shrink to an icon (per player)
        Pressable({
          onClick: (player: hz.Player) => this.setCollapsed(player, true),
          style: { display: this._collapsed.derive(c => c ? "none" : "flex") },
          children: [this.buildWatch(px, s)],
        }),
        // small watch icon: tap to bring the full watch back
        Pressable({
          onClick: (player: hz.Player) => this.setCollapsed(player, false),
          style: { display: this._collapsed.derive(c => c ? "flex" : "none") },
          children: [this.watchIcon(pxIcon)],
        }),
      ],
    });
  }

  // ---- the full watch (bezel shrink-wraps its content) ----
  private buildWatch(px: (n: number) => number, s: number): UINode
  {
    return View({
          style: {
            alignSelf: "center",
            backgroundColor: BEZEL,
            borderColor: BEZEL_HI,
            borderWidth: px(2),
            borderRadius: px(14),
            paddingHorizontal: px(14),
            paddingTop: px(6),
            paddingBottom: px(6),
            alignItems: "center",
          },
          children: [
            // brand row
            View({
              style: { flexDirection: "row", alignItems: "center", marginBottom: px(4) },
              children: [
                Text({ text: this.props.brandText, style: { color: LABEL, fontSize: px(13), fontWeight: "bold", letterSpacing: px(2) } }),
                Text({ text: this.props.accentText, style: { color: ACCENT, fontSize: px(8), marginLeft: px(12), letterSpacing: px(1) } }),
              ],
            }),

            // LCD glass
            View({
              style: {
                backgroundColor: LCD_BG,
                borderColor: "#0B0B0B",
                borderWidth: px(3),
                borderRadius: px(6),
                paddingHorizontal: px(12),
                paddingTop: px(4),
                paddingBottom: px(8),
              },
              children: [
                // small top row: day + 24H
                View({
                  style: { flexDirection: "row", justifyContent: "space-between", marginBottom: px(4) },
                  children: [
                    Text({
                      text: this._dayText,
                      style: { color: this.props.showDay ? SEG_ON : LCD_BG, fontSize: px(11), fontWeight: "bold", fontFamily: "Roboto-Mono" },
                    }),
                    Text({ text: "24H", style: { color: SEG_ON, fontSize: px(9), fontWeight: "bold", fontFamily: "Roboto-Mono" } }),
                  ],
                }),
                // HH:MM
                View({
                  style: { flexDirection: "row", alignItems: "center" },
                  children: [
                    this.digit(this._digits[0], s),
                    this.digit(this._digits[1], s),
                    this.colon(s),
                    this.digit(this._digits[2], s),
                    this.digit(this._digits[3], s),
                  ],
                }),
              ],
            }),

            // footer small print
            Text({ text: this.props.footerText, style: { color: SUBLABEL, fontSize: px(7), marginTop: px(4), letterSpacing: px(2) } }),
          ],
    });
  }

  // ---- small watch icon: strap, silver case, tiny LCD ----
  private watchIcon(px: (n: number) => number): UINode
  {
    const strap = () => View({ style: { width: px(16), height: px(8), backgroundColor: "#2A2A2A", borderRadius: px(2) } });
    return View({
      style: { alignItems: "center", padding: px(4) },
      children: [
        strap(),
        View({
          style: {
            width: px(30), height: px(26),
            backgroundColor: BEZEL, borderColor: BEZEL_HI, borderWidth: px(2), borderRadius: px(6),
            justifyContent: "center", alignItems: "center",
          },
          children: [
            View({ style: { width: px(18), height: px(11), backgroundColor: LCD_BG, borderColor: "#0B0B0B", borderWidth: px(1), borderRadius: px(2) } }),
          ],
        }),
        strap(),
      ],
    });
  }

  private _collapsedBy = new Map<number, boolean>(); // per-player state (bindings can't be read back)

  private setCollapsed(player: hz.Player, collapsed: boolean)
  {
    this._collapsedBy.set(player.id, collapsed);
    this._collapsed.set(collapsed, [player]);
  }

  // one 7-segment digit
  private digit(value: Binding<string>, s: number): UINode
  {
    const W = 30 * s, H = 52 * s, T = 6 * s, GAP = 1 * s;
    const half = (H - 3 * T) / 2;

    const seg = (name: string, left: number, top: number, width: number, height: number) =>
      View({
        style: {
          position: "absolute",
          left, top, width, height,
          borderRadius: T / 2,
          backgroundColor: value.derive(v => (SEGMENTS[v] ?? "").includes(name) ? SEG_ON : SEG_OFF),
        },
      });

    return View({
      style: { width: W, height: H, marginHorizontal: 3 * s },
      children: [
        seg("a", T + GAP, 0,                    W - 2 * (T + GAP), T),
        seg("b", W - T,   T + GAP,              T, half - 2 * GAP),
        seg("c", W - T,   2 * T + half + GAP,   T, half - 2 * GAP),
        seg("d", T + GAP, H - T,                W - 2 * (T + GAP), T),
        seg("e", 0,       2 * T + half + GAP,   T, half - 2 * GAP),
        seg("f", 0,       T + GAP,              T, half - 2 * GAP),
        seg("g", T + GAP, T + half,             W - 2 * (T + GAP), T),
      ],
    });
  }

  private colon(s: number): UINode
  {
    const dot = () => View({
      style: { width: 6 * s, height: 6 * s, borderRadius: 3 * s, backgroundColor: this._colonColor, marginVertical: 6 * s },
    });
    return View({ style: { marginHorizontal: 4 * s, alignItems: "center" }, children: [dot(), dot()] });
  }

  // time state (used when running on a client, fed by tod.sync)
  private _gotTime = false;
  private _absHours = 0;
  private _dayLenSec = 300;
  private _autoPlay = true;
  private _startDay = 1;
  private _shownKey = "";

  start()
  {
    let onServer = true;
    try { onServer = this.world.getLocalPlayer().id === this.world.getServerPlayer().id; } catch {}
    console.log(`[ToD] WatchHud v${WATCH_HUD_VERSION} on ${onServer ? "server" : "client"}`);

    // Server: minute updates straight from TimeOfDayClock
    this.connectLocalBroadcastEvent(TodMinute, (d) => {
      this._gotTime = true;
      this.show(d.day, d.hour, d.minute);
    });

    // Client (e.g. wrist watch) or fallback: network time sync, extrapolated locally
    this.connectNetworkBroadcastEvent(TodSync, (d) => {
      this._absHours = d.absHours;
      this._dayLenSec = Math.max(1, d.dayLenSec);
      this._autoPlay = d.autoPlay;
      if (typeof d.startDay === "number") this._startDay = d.startDay;
      this._gotTime = true;
      this.showFromAbs();
    });
    this.connectLocalBroadcastEvent(hz.World.onUpdate, (u: { deltaTime: number }) => {
      if (!this._gotTime || onServer) return;
      if (this._autoPlay) this._absHours += (24 / this._dayLenSec) * (u.deltaTime || 0);
      this.showFromAbs();
    });

    // Desktop shortcut (WatchToggleInput.ts): toggle full watch / icon for that player
    if (!this.props.wristMode) {
      const onToggle = (d: { playerId: number }, via: string) => {
        let player: hz.Player | undefined;
        if (onServer) {
          player = this.world.getPlayers().find(p => p.id === d.playerId);
        } else {
          // running on a client: only react to this client's own player
          const me = this.world.getLocalPlayer();
          if (me.id === d.playerId) player = me;
        }
        console.log(`[ToD] WatchHud got toggle (${via}) for player ${d.playerId} on ${onServer ? "server" : "client"} → ${player ? "toggling" : "ignored"}`);
        if (player) this.setCollapsed(player, !this._collapsedBy.get(player.id));
      };
      if (onServer) this.connectNetworkBroadcastEvent(WatchToggle, (d) => onToggle(d, "network"));
      else this.connectLocalBroadcastEvent(WatchToggleLocal, (d) => onToggle(d, "local"));
    }

    // Server: heartbeat request every 2 s. Tells the clock a HUD is still
    // listening (it stops sending ~5 s after the last heartbeat) and covers
    // the clock starting after us.
    if (onServer) {
      this.sendLocalBroadcastEvent(TodMinuteRequest, {});
      this.async.setInterval(() => this.sendLocalBroadcastEvent(TodMinuteRequest, {}), 2000);
    } else {
      this.sendNetworkBroadcastEvent(TodRequestSync, { playerId: this.world.getLocalPlayer().id });
    }

    // colon blink (real time, 1 Hz)
    this.async.setInterval(() => {
      if (!this.props.blinkColon) return;
      this._colonOn = !this._colonOn;
      this._colonColor.set(this._colonOn ? SEG_ON : SEG_OFF);
    }, 500);
  }

  private showFromAbs()
  {
    const day = this._startDay + Math.floor(this._absHours / 24);
    let hrs = this._absHours % 24; if (hrs < 0) hrs += 24;
    let h = Math.floor(hrs);
    let m = Math.floor((hrs - h) * 60 + 0.5);
    if (m >= 60) { m -= 60; h = (h + 1) % 24; }
    this.show(day, h, m);
  }

  private show(day: number, hour: number, minute: number)
  {
    const key = `${day}:${hour}:${minute}`;
    if (key === this._shownKey) return;
    this._shownKey = key;

    const hh = hour.toString().padStart(2, "0");
    const mm = minute.toString().padStart(2, "0");
    this._digits[0].set(hh[0]);
    this._digits[1].set(hh[1]);
    this._digits[2].set(mm[0]);
    this._digits[3].set(mm[1]);
    this._dayText.set(`DAY ${day.toString().padStart(2, " ")}`);
  }
}

hz.Component.register(WatchHud);
