// =====================================================================
// WristWatchFace.ts   (UI gizmo inside the WristWatch asset, Display mode: Spatial)
// Version: 1.1.0   (2026-11-14)
//
// The VR wrist watch face: same look and time as WatchHud, centered in its
// panel, no tapping. WristFollow.ts on the WristWatch asset root keeps it on
// the player's wrist. Time comes from TimeOfDayClock.ts.
//
// Changelog
//  1.1.0
//   - Rebuilt from WatchHud 1.7.0 (the last screen watch that drew); 1.0.x
//     used the restructured layout code that drew nothing.
//  1.0.0
//   - Split out of WatchHud.ts into its own file.
// =====================================================================

import * as hz from "horizon/core";
import { UIComponent, UINode, View, Text, Binding } from "horizon/ui";

const WATCH_HUD_VERSION = "1.1.0";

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

class WristWatchFace extends UIComponent<typeof WristWatchFace>
{
  static propsDefinition = {
    brandText:    { type: hz.PropTypes.String,  default: "TECSHIMA" },
    accentText:   { type: hz.PropTypes.String,  default: "ALARM CHRONOGRAPH" },
    footerText:   { type: hz.PropTypes.String,  default: "WATER  RESIST" },
    showDay:      { type: hz.PropTypes.Boolean, default: true },
    blinkColon:   { type: hz.PropTypes.Boolean, default: true },
    scale:        { type: hz.PropTypes.Number,  default: 1 },   // full watch size
  };

  private _digits = [new Binding("-"), new Binding("-"), new Binding("-"), new Binding("-")];
  private _dayText = new Binding("DAY --");
  private _colonOn = true;
  private _colonColor = new Binding(SEG_ON);

  initializeUI(): UINode
  {
    const s = Math.max(0.3, Number(this.props.scale) || 1);
    const px = (n: number) => Math.round(n * s);
    return View({
      style: { position: "absolute", width: "100%", height: "100%", justifyContent: "center", alignItems: "center" },
      children: [this.buildWatch(px, s)],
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
    console.log(`[ToD] WristWatchFace v${WATCH_HUD_VERSION} on ${onServer ? "server" : "client"}`);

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

hz.Component.register(WristWatchFace);