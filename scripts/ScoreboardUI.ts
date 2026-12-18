/**
 * ScoreboardUI.ts
 * Version: 2.6.2
 * Works with: Scoreboard.ts 2.9.1 or later.
 *
 * Attach to a Custom UI gizmo (World Space mode) placed where the board
 * hangs. Script execution mode: Default. Point the `display` field on the
 * Scoreboard object at this gizmo.
 *
 * Draws an LED arena board with true seven-segment digits: every digit is
 * built from seven bars that light up or stay dim, like a real scoreboard,
 * with a colon and decimal point between digits. Includes HOME / GUEST /
 * PERIOD / SHOT labels, a flash on the team that scores, and a red border
 * pulse when the horn sounds.
 *
 * The board is 1200 x 520 units. Scale the gizmo in the editor to fit.
 *
 * Changelog
 *   2.6.2  The REGULATION / STREETBALL buttons stay unlit until the board
 *          has fully powered on (the end of the flicker), instead of the
 *          current one glowing on a dark board. They still work while dark.
 *          The border and buttons only send an update when their colour
 *          actually changes (before: 5 updates on every clock tick).
 *   2.6.1  Fix: 2.6.0's board stayed dark (only ghosts and the game type
 *          button showed). Its flicker animation crashed Horizon's UI bridge
 *          ("SetUIAnimation: Unterminated string"), so the lit bars never
 *          faded in. Brightness is now a plain number again, set by the
 *          scoreboard for each flicker step: 1 update per step instead of
 *          2.5.0's ~18. No animations are used on the board. Needs
 *          Scoreboard.ts 2.9.1.
 *   2.6.0  Far fewer updates, so the start-up flicker shows again.
 *          Horizon shares about 2 UI updates a second across the whole
 *          world, and 2.5.0 recoloured every bar for each flicker step
 *          (around 200 updates at power-on), which jammed the queue for
 *          seconds: the flicker got lost and other UI (the shot meter) lagged.
 *          Now each bar is drawn twice: an unlit ghost that never changes,
 *          and a lit bar on top. Brightness is one shared fade on all lit
 *          bars, and the flicker is sent once and played on each player's
 *          screen, so it can't be bunched up or lost. Off still shows only
 *          ghosts, half still glows dimmer. Needs Scoreboard.ts 2.9.0.
 *   2.5.0  Follows the scoreboard's power level for the start-up flicker.
 *          Off: every bar shows as an unlit ghost and the colon/decimal
 *          dots go dark. Half: lit bars glow dimmer. The border's horn
 *          glow only shows while powered. Labels and the game type
 *          buttons aren't affected, so players can still pick a game type
 *          while the board is dark. Missing power (older Scoreboard.ts)
 *          counts as full.
 *   2.4.0  The game type no longer shows above the clock; the lit button
 *          shows it instead. The text above the clock is now your own
 *          (clockLabel, empty by default), and the two buttons' text can be
 *          changed (regulationButtonText, streetballButtonText).
 *   2.3.0  REGULATION and STREETBALL buttons at the bottom corners choose
 *          the game type. The current one is lit; the other dims while a
 *          game is in progress. Needs the gizmo set to be interactable.
 *   2.2.0  Shows the game type (REGULATION or STREETBALL) above the clock.
 *   2.1.0  Removed the NEW GAME button (the board resets itself) and the
 *          "End" display.
 *   2.0.0  Digits are now drawn as seven-segment bars instead of text, so
 *          they look like real LED digits in any font. FINAL shows as "End"
 *          on the clock, the classic seven-segment way.
 *   1.2.0  A NEW GAME button lights up in the corner once the game is
 *          FINAL. Pressing it (VR pointer, tap or click) resets the board.
 *   1.1.1  Listens for the scoreboard's updates before any script starts, so
 *          the first update isn't missed. Logs when the first update arrives.
 *   1.1.0  Each digit now sits in its own fixed-width cell. Removed the font
 *          setting and the glow and vertical-alignment styles.
 *   1.0.0  First version.
 */
import { Component, PropTypes } from 'horizon/core';
import { UIComponent, UINode, View, Text, Binding, Pressable } from 'horizon/ui';
import { ScoreboardEvents } from 'Scoreboard';

const VERSION = '2.6.2';

const BOARD_BG = '#050505';
const BOARD_EDGE = '#222222';
const WINDOW_BG = '#0b0b0b';
const WINDOW_EDGE = '#1a1a1a';
const LABEL_COLOR = '#E6E6E6';
// 2.6.0 — A lit bar or dot that is switched off: fully see-through, so the
// ghost underneath shows.
const UNLIT = '#00000000';
// How bright the unlit segments are, as a fraction of the digit colour.
const GHOST_BRIGHTNESS = 0.12;
// Digit shape: height of a digit as a fraction of its window's height,
// width as a fraction of the digit's height, and bar thickness as a
// fraction of the digit's width.
const DIGIT_HEIGHT = 0.7;
const DIGIT_WIDTH = 0.52;
const BAR_THICKNESS = 0.17;

// Which bars light for each character. a = top, b = upper right,
// c = lower right, d = bottom, e = lower left, f = upper left, g = middle.
const SEGMENTS: { [ch: string]: string } = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  a: 'abcefg',
  d: 'bcdeg',
  e: 'adefg',
  f: 'aefg',
  l: 'def',
  n: 'ceg',
};
const SEGMENT_ORDER = 'abcdefg';

// Darken a #RRGGBB colour towards black.
function dim(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) {
    return '#151515';
  }
  const n = parseInt(m[1], 16);
  const ch = (shift: number) =>
    Math.round(((n >> shift) & 255) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

// A colour binding that only sends an update when the colour changes.
class Paint {
  binding: Binding<string>;
  private current: string;
  constructor(color: string) {
    this.current = color;
    this.binding = new Binding<string>(color);
  }
  set(color: string) {
    if (color !== this.current) {
      this.current = color;
      this.binding.set(color);
    }
  }
}

// One LED readout: a row of seven-segment digits, with a separator slot
// (colon or decimal point) between each pair of digits.
type Readout = {
  digits: Paint[][]; // [digit][segment a..g], lit layer only
  slots: { top: Paint; middle: Paint; bottom: Paint }[];
  lit: string;
  text: string;
};

class ScoreboardUI extends UIComponent<typeof ScoreboardUI> {
  static propsDefinition = {
    homeLabel: { type: PropTypes.String, default: 'HOME' },
    guestLabel: { type: PropTypes.String, default: 'GUEST' },
    // Digit colours, as #RRGGBB.
    scoreColor: { type: PropTypes.String, default: '#FF3B1F' },
    clockColor: { type: PropTypes.String, default: '#FFB000' },
    periodColor: { type: PropTypes.String, default: '#3DFF6B' },
    shotColor: { type: PropTypes.String, default: '#FF3B1F' },
    flashColor: { type: PropTypes.String, default: '#FFFFFF' },
    // Colour the border pulses to when the horn sounds.
    hornColor: { type: PropTypes.String, default: '#FF3B1F' },
    // Text above the clock, e.g. your court's name. Empty = nothing.
    clockLabel: { type: PropTypes.String, default: '' },
    // Text on the game type buttons. The lit one is the current game type.
    regulationButtonText: { type: PropTypes.String, default: 'REGULATION' },
    streetballButtonText: { type: PropTypes.String, default: 'STREETBALL' },
  };

  panelWidth = 1200;
  panelHeight = 520;

  private home = this.readout(3);
  private guest = this.readout(3);
  private clock = this.readout(4);
  private period = this.readout(1);
  private shot = this.readout(2);
  // 2.6.2 — Paint: only sends an update when the colour changes.
  private edgeColor = new Paint(BOARD_EDGE);
  // Game type buttons: border and text colours. Unlit until powered on.
  private regEdge = new Paint(WINDOW_EDGE);
  private regText = new Paint(dim(LABEL_COLOR, 0.3));
  private streetEdge = new Paint(WINDOW_EDGE);
  private streetText = new Paint(dim(LABEL_COLOR, 0.3));

  private gotUpdate = false;
  // 2.6.0 — Brightness of every lit bar and dot, 0 (off) to 1 (full). One
  // shared value, so a power change is a single update.
  // 2.6.1 — A plain number: the animated version crashed the UI bridge.
  private power = new Binding<number>(0);
  private shownPower = 0;

  // Listening starts here, before any script's start(), so the scoreboard's
  // first update can't arrive before this board is ready for it.
  preStart() {
    this.connectLocalEvent(this.entity, ScoreboardEvents.display, (d) => {
      if (!this.gotUpdate) {
        this.gotUpdate = true;
        console.log('ScoreboardUI: first update received from the scoreboard');
      }
      const p = this.props;
      // 2.5.0 — Brightness from the scoreboard (start-up flicker).
      const power = typeof d.power === 'number' ? d.power : 1;
      this.setPower(power);
      this.show(this.home, d.home, d.homeFlash ? p.flashColor : p.scoreColor);
      this.show(this.guest, d.guest, d.guestFlash ? p.flashColor : p.scoreColor);
      this.show(this.clock, d.clock, p.clockColor);
      this.show(this.period, d.period, p.periodColor);
      this.show(this.shot, d.shot, p.shotColor);
      this.edgeColor.set(d.horn && power > 0 ? p.hornColor : BOARD_EDGE);
      // Lit = current game type. Dim = can't switch right now.
      const street = d.mode === 'STREETBALL';
      // 2.6.2 — Buttons stay unlit until the board is fully on.
      const powered = power >= 1;
      const on = powered ? p.periodColor : dim(LABEL_COLOR, 0.3);
      const off = powered && d.canSwitch ? LABEL_COLOR : dim(LABEL_COLOR, 0.3);
      const offEdge = powered && d.canSwitch ? '#444444' : WINDOW_EDGE;
      this.regEdge.set(street ? offEdge : on);
      this.regText.set(street ? off : on);
      this.streetEdge.set(street ? on : offEdge);
      this.streetText.set(street ? on : off);
    });

  }

  // 2.6.0 — Jump straight to a brightness (only when it actually changes).
  private setPower(level: number) {
    if (level === this.shownPower) {
      return;
    }
    this.shownPower = level;
    this.power.set(level);
  }

  start() {
    console.log(`ScoreboardUI script v${VERSION}`);
  }

  initializeUI(): UINode {
    return View({
      style: {
        width: 1200,
        height: 520,
        backgroundColor: BOARD_BG,
        borderRadius: 18,
        borderWidth: 6,
        borderColor: this.edgeColor.binding,
        paddingVertical: 24,
        paddingHorizontal: 32,
        justifyContent: 'space-between',
      },
      children: [
        // Top row: HOME score, game clock, GUEST score.
        View({
          style: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
          },
          children: [
            this.panel(this.props.homeLabel, this.window(this.home, 200, this.props.scoreColor)),
            this.panel(this.props.clockLabel, this.window(this.clock, 180, this.props.clockColor), 26),
            this.panel(this.props.guestLabel, this.window(this.guest, 200, this.props.scoreColor)),
          ],
        }),
        // Bottom row: game type buttons either side of period and shot clock.
        View({
          style: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
          },
          children: [
            this.modeButton(this.props.regulationButtonText, false, this.regEdge.binding, this.regText.binding),
            View({
              style: { flexDirection: 'row', alignItems: 'flex-end' },
              children: [
                View({
                  style: { marginHorizontal: 30 },
                  children: [this.panel('PERIOD', this.window(this.period, 120, this.props.periodColor))],
                }),
                View({
                  style: { marginHorizontal: 30 },
                  children: [this.panel('SHOT', this.window(this.shot, 120, this.props.shotColor))],
                }),
              ],
            }),
            this.modeButton(this.props.streetballButtonText, true, this.streetEdge.binding, this.streetText.binding),
          ],
        }),
      ],
    });
  }

  // ------------------------------------------------------------- Readouts

  private readout(digitCount: number): Readout {
    const digits: Paint[][] = [];
    for (let i = 0; i < digitCount; i++) {
      const segs: Paint[] = [];
      for (let s = 0; s < 7; s++) {
        segs.push(new Paint(UNLIT));
      }
      digits.push(segs);
    }
    const slots = [];
    for (let i = 0; i < digitCount - 1; i++) {
      slots.push({
        top: new Paint(UNLIT),
        middle: new Paint(UNLIT),
        bottom: new Paint(UNLIT),
      });
    }
    return { digits, slots, lit: '', text: '' };
  }

  // Lights the readout's bars for the text, right-aligned. A ':' or '.'
  // in the text lights the separator after the digit before it.
  // 2.6.0 — Only the lit layer changes here; brightness is the shared
  // power fade, and the ghosts underneath never change.
  private show(r: Readout, text: string, litColor: string) {
    if (text === r.text && litColor === r.lit) {
      return;
    }
    r.text = text;
    r.lit = litColor;

    // Split the text into characters, each with the separator after it.
    const chars: { ch: string; sep: string }[] = [];
    for (const c of text) {
      if (c === ':' || c === '.') {
        if (chars.length > 0) {
          chars[chars.length - 1].sep = c;
        }
      } else {
        chars.push({ ch: c === ' ' ? '' : c.toLowerCase(), sep: '' });
      }
    }
    const count = r.digits.length;
    const shown = chars.slice(-count);
    while (shown.length < count) {
      shown.unshift({ ch: '', sep: '' });
    }

    for (let i = 0; i < count; i++) {
      const on = SEGMENTS[shown[i].ch] ?? '';
      for (let s = 0; s < 7; s++) {
        r.digits[i][s].set(on.indexOf(SEGMENT_ORDER.charAt(s)) >= 0 ? litColor : UNLIT);
      }
      if (i < count - 1) {
        const sep = shown[i].sep;
        const slot = r.slots[i];
        slot.top.set(sep === ':' ? litColor : UNLIT);
        slot.middle.set(sep === ':' ? litColor : UNLIT);
        slot.bottom.set(sep === '.' ? litColor : UNLIT);
      }
    }
  }

  // ------------------------------------------------------------- Pieces

  // A tappable game-type button. Works with VR pointer, mobile tap and
  // desktop click, as long as the gizmo is set to be interactable.
  private modeButton(
    label: string,
    street: boolean,
    edge: Binding<string>,
    textColor: Binding<string>
  ): UINode {
    return Pressable({
      onClick: (player) => {
        this.sendLocalBroadcastEvent(ScoreboardEvents.chooseGameType, {
          street: street,
          playerId: player.id,
        });
      },
      style: {
        width: 260,
        height: 76,
        marginBottom: 22,
        borderRadius: 12,
        borderWidth: 4,
        borderColor: edge,
        backgroundColor: '#141414',
        justifyContent: 'center',
        alignItems: 'center',
      },
      children: [
        Text({
          text: label,
          style: { color: textColor, fontSize: 30, fontWeight: 'bold', letterSpacing: 3 },
        }),
      ],
    });
  }

  // A label above a window.
  private panel(label: string | Binding<string>, window: UINode, fontSize = 34): UINode {
    return View({
      style: { alignItems: 'center' },
      children: [
        Text({
          text: label,
          style: {
            color: LABEL_COLOR,
            fontSize: fontSize,
            fontWeight: 'bold',
            letterSpacing: 8,
            marginBottom: 8,
            height: 44,
          },
        }),
        window,
      ],
    });
  }

  // A recessed window holding a readout's digits and separators.
  private window(r: Readout, height: number, baseColor: string): UINode {
    const ghost = dim(baseColor, GHOST_BRIGHTNESS);
    const digitH = Math.round(height * DIGIT_HEIGHT);
    const digitW = Math.round(digitH * DIGIT_WIDTH);
    const t = Math.max(4, Math.round(digitW * BAR_THICKNESS));
    const slotW = Math.round(t * 2);

    const children: UINode[] = [];
    r.digits.forEach((segs, i) => {
      children.push(this.digit(segs, digitW, digitH, t, ghost));
      if (i < r.slots.length) {
        children.push(this.slot(r.slots[i], slotW, digitH, t));
      }
    });

    return View({
      style: {
        height: height,
        paddingHorizontal: Math.round(digitW * 0.35),
        backgroundColor: WINDOW_BG,
        borderRadius: 10,
        borderWidth: 3,
        borderColor: WINDOW_EDGE,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      },
      children,
    });
  }

  // One seven-segment digit, w wide and h tall, with bars t thick.
  // 2.6.0 — Unlit ghost bars underneath (fixed colour), lit bars on top in
  // a layer that follows the shared power fade.
  private digit(segs: Paint[], w: number, h: number, t: number, ghost: string): UINode {
    const inset = Math.round(t * 0.6); // gap so bars don't touch at corners
    const across = w - inset * 2; // length of a horizontal bar
    const upright = Math.round(h / 2 - t * 1.1); // length of a vertical bar
    const upperTop = Math.round(t * 0.8);
    const lowerTop = Math.round(h / 2 + t * 0.3);
    // [left, top, width, height] for bars a..g.
    const boxes: [number, number, number, number][] = [
      [inset, 0, across, t], // a top
      [w - t, upperTop, t, upright], // b upper right
      [w - t, lowerTop, t, upright], // c lower right
      [inset, h - t, across, t], // d bottom
      [0, lowerTop, t, upright], // e lower left
      [0, upperTop, t, upright], // f upper left
      [inset, Math.round((h - t) / 2), across, t], // g middle
    ];
    const bar = ([left, top, width, height]: [number, number, number, number], color: string | Binding<string>) =>
      View({
        style: {
          position: 'absolute',
          left,
          top,
          width,
          height,
          borderRadius: Math.round(t / 2),
          backgroundColor: color,
        },
      });
    return View({
      style: { width: w, height: h, marginHorizontal: Math.round(w * 0.08) },
      children: [
        ...boxes.map((box) => bar(box, ghost)),
        View({
          style: { position: 'absolute', left: 0, top: 0, width: w, height: h, opacity: this.power },
          children: boxes.map((box, s) => bar(box, segs[s].binding)),
        }),
      ],
    });
  }

  // The space between two digits: two dots for a colon, one low dot for a
  // decimal point.
  private slot(
    s: { top: Paint; middle: Paint; bottom: Paint },
    w: number,
    h: number,
    t: number
  ): UINode {
    const dot = (top: number, paint: Paint) =>
      View({
        style: {
          position: 'absolute',
          left: Math.round((w - t) / 2),
          top: Math.round(top),
          width: t,
          height: t,
          borderRadius: Math.round(t / 2),
          backgroundColor: paint.binding,
        },
      });
    // 2.6.0 — Dots are dark when off, so they sit in the power fade too.
    return View({
      style: { width: w, height: h, opacity: this.power },
      children: [dot(h * 0.3 - t / 2, s.top), dot(h * 0.7 - t / 2, s.middle), dot(h - t, s.bottom)],
    });
  }
}

Component.register(ScoreboardUI);
