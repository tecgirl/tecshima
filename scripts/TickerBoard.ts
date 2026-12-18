import {
  AudibilityMode,
  AudioGizmo,
  Component,
  Entity,
  Player,
  PropTypes,
} from 'horizon/core';
import {
  UIComponent,
  View,
  Text,
  Pressable,
  Binding,
  UINode,
} from 'horizon/ui';

// Airport split-flap departure board with 5 real destinations plus a
// 6th "RANDOM" slot that teleports to any one of the 5. The NAME
// column flips like a mechanical Solari board; the STATUS column
// changes instantly (no scramble) but fades its color between states.
// The 5 real destination rows periodically swap positions, like a
// real board reordering. Attach to a Custom UI gizmo (World Space
// mode). Pressable rows respond to VR laser pointer, mobile touch,
// and desktop click automatically.

// ============================================================
// CONFIG — timing, animation, and behavior constants
// ============================================================

const BOARD_VERSION = 'v1.19.0'; // bump this on every meaningful change so you can eyeball which build is live

const JUMP_DELAY_MS = 2000; // pause between tapping and teleporting, so the jump sound can play. Raise/lower to taste.
const FLIP_SOUND_COOLDOWN_MS = 500; // min gap between flip clatters so several rows flipping at once don't stack
const STARTUP_SILENCE_MS = 2000; // board stays quiet while it does its first flip on world load

const FLIP_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ  ';
const FLIP_FRAME_MS = 24;
const FLIP_FRAMES = 24; // how many scrambled frames before the name settles
const AMBIENT_REFLIP_MIN_MS = 8000; // shortest gap before a row re-flips its name on its own
const AMBIENT_REFLIP_MAX_MS = 16000; // longest gap before a row re-flips its name on its own
const DELAYED_CHANCE = 0.10; // odds a row settles on DELAYED instead of READY

const SWAP_MIN_MS = 24000; // shortest gap before two real-destination rows swap
const SWAP_MAX_MS = 64000; // longest gap before two real-destination rows swap

const COLOR_FADE_MS = 400; // how long a status color fade takes
const COLOR_FADE_STEPS = 16; // how many increments the fade is broken into

const FLIP_DIM_COLOR_A = '#b88400'; // name color while letters are mid-flip (alternates with B every 2 frames)
const FLIP_DIM_COLOR_B = '#8a6200';
const FLIP_SETTLE_FLASH_COLOR = '#fff0b0'; // brief bright flash when a name locks into place
const SETTLE_FADE_MS = 300; // how long the flash takes to fade back to LABEL_COLOR
const SETTLE_FADE_STEPS = 10;

const REAL_DESTINATION_COUNT = 5;
const RANDOM_ROW_INDEX = 5; // the 6th row, right after the 5 real destinations
const TOTAL_ROW_COUNT = REAL_DESTINATION_COUNT + 1;

// ============================================================
// LAYOUT — plain hardcoded numbers, edit any of these directly.
// Nothing here is calculated from anything else, so changing one
// value can't have side effects on another.
// ============================================================

const INDEX_COL_WIDTH = 30;
const NAME_COL_WIDTH = 300;
const STATUS_COL_WIDTH = 100;
const ROW_PADDING_H = 10;

const ROW_WIDTH = 450;
const ROW_HEIGHT = 64;

const BOARD_WIDTH = 500;
const BOARD_HEIGHT = 460; // fits 6 rows (5 destinations + RANDOM)
const BOARD_PADDING = 16;

// Hinge effect: a thin line across the middle of each row, plus a
// lighter top half and darker bottom half, to suggest two flaps.
// Each letter lives in its own fixed-width flap cell, separated by a thin
// vertical split. Names are limited to NAME_CELL_COUNT characters.
const CHAR_CELL_WIDTH = 14;
const NAME_CELL_COUNT = 21; // max name length. 21 * 14 = 294, fits inside NAME_COL_WIDTH
const CHAR_FONT_SIZE = 15;
const CHAR_SPLIT_WIDTH = 1;
const CHAR_SPLIT_COLOR = '#120c09';
const NAME_CELL_HEIGHT = 36; // height of the flap-style cell behind the name text (hinge sits in its middle)
const HINGE_LINE_HEIGHT = 2;
const HINGE_LINE_COLOR = '#120c09';
const HINGE_TOP_OVERLAY_OPACITY = 0.05; // white wash on the top half
const HINGE_BOTTOM_OVERLAY_OPACITY = 0.18; // black wash on the bottom half
const BOARD_BORDER = 3;

// ============================================================
// COLORS
// ============================================================

const BOARD_BG_COLOR = '#211d1b'; // board + row background; rows reset to this after a jump
const LABEL_COLOR = '#ffb400'; // name column + row index stay yellow
const STATUS_COLORS: Record<string, string> = {
  BOARDING: '#28e4fc',
  READY: '#92fa0b',
  DELAYED: '#fb8c25',
  BOARDED: '#07a5b9',
  'N/A': '#888888',
};

// Display text shown on the board, kept separate from the internal
// status keys above (which still drive color lookup and DELAYED_CHANCE
// branching elsewhere). Change wording here without touching any logic.
const STATUS_LABELS: Record<string, string> = {
  BOARDING: 'PHASING',
  READY: 'READY',
  DELAYED: 'STANDBY',
  BOARDED: 'ON WAY',
  'N/A': 'N/A',
};

// ============================================================
// TYPES
// ============================================================

type Destination = {
  name: string;
  spawnPoint: Entity | undefined;
};

type Row = {
  chars: Binding<string>[]; // one binding per letter cell
  status: Binding<string>;
  statusColor: Binding<string>;
  currentColorHex: string; // tracked manually since Bindings aren't readable back
  currentStatusKey: string; // same reason — tracks BOARDING/READY/DELAYED/etc. for gating
  rowColor: Binding<string>;
  nameColor: Binding<string>; // name text color, driven by the flip flicker/flash
  currentNameColorHex: string;
};

// ============================================================
// HELPER FUNCTIONS — pure functions, no component state
// ============================================================

function padName(name: string, width: number): string {
  const upper = name.toUpperCase().slice(0, width);
  return upper.padEnd(width, ' ');
}

function statusColorFor(status: string): string {
  return STATUS_COLORS[status.toUpperCase()] ?? LABEL_COLOR;
}

function statusLabelFor(status: string): string {
  return STATUS_LABELS[status.toUpperCase()] ?? status.toUpperCase();
}

function randomChar(): string {
  return FLIP_CHARS[Math.floor(Math.random() * FLIP_CHARS.length)];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// ============================================================
// COMPONENT
// ============================================================

class TickerBoard extends UIComponent<typeof TickerBoard> {
  // ---- Props & state ----
  static propsDefinition = {
    destination1: { type: PropTypes.Entity },
    destination1Name: { type: PropTypes.String, default: 'Temple' },
    destination2: { type: PropTypes.Entity },
    destination2Name: { type: PropTypes.String, default: 'Yacht' },
    destination3: { type: PropTypes.Entity },
    destination3Name: { type: PropTypes.String, default: 'Mals' },
    destination4: { type: PropTypes.Entity },
    destination4Name: { type: PropTypes.String, default: 'Catalina' },
    destination5: { type: PropTypes.Entity },
    destination5Name: { type: PropTypes.String, default: 'Court' },
    randomLabel: { type: PropTypes.String, default: 'Random' },
    // Optional Audio gizmos — leave any slot empty to skip that sound.
    flipSound: { type: PropTypes.Entity }, // split-flap clatter; everyone nearby hears it
    jumpSound: { type: PropTypes.Entity }, // successful tap; only the tapping player hears it
    deniedSound: { type: PropTypes.Entity }, // blocked tap (not READY); only the tapping player hears it
  };

  private rows: Row[] = this.makeRows(TOTAL_ROW_COUNT);

  // What destination currently occupies each of the 5 real-
  // destination row slots. This is the layer of indirection that
  // lets rows swap positions: the Pressable in row N always looks up
  // rowDestination[N] fresh at click time, rather than a destination
  // captured once at setup. The RANDOM row isn't part of this array —
  // it picks from it instead.
  private rowDestination: Destination[] = [];

  private activeIntervals: number[] = [];
  private activeTimeouts: number[] = [];

  // Tracks which interval is animating the NAME binding of a given
  // row, so a new name-flip can cancel an old one first instead of
  // both running at once.
  private activeNameFlipByBinding: Map<Binding<string>, number> = new Map();

  // Tracks the running name-color fade per row so a new one cancels the old.
  private activeNameFadeByRow: Map<Row, number> = new Map();

  // Sound state: flips are silent during startup, and rate-limited after.
  private soundsEnabled = false;
  private lastFlipSoundAt = 0;

  // ---- Sound ----
  // Plays an Audio gizmo assigned via props. With a player, only that
  // player hears it; without one, everyone in range hears it (spatial
  // falloff comes from the gizmo's own settings in the editor).
  private playSound(entity: Entity | undefined, player?: Player) {
    if (!entity || !entity.exists()) {
      return;
    }
    const gizmo = entity.as(AudioGizmo);
    if (!gizmo) {
      return;
    }
    if (player) {
      gizmo.play({ fade: 0, players: [player], audibilityMode: AudibilityMode.AudibleTo });
    } else {
      gizmo.play();
    }
  }

  private playFlipSound() {
    if (!this.soundsEnabled) {
      return;
    }
    const now = Date.now();
    if (now - this.lastFlipSoundAt < FLIP_SOUND_COOLDOWN_MS) {
      return;
    }
    this.lastFlipSoundAt = now;
    this.playSound(this.props.flipSound);
  }

  private stopFlipSound() {
    const entity = this.props.flipSound;
    if (!entity || !entity.exists()) {
      return;
    }
    const gizmo = entity.as(AudioGizmo);
    if (gizmo) {
      gizmo.stop({ fade: 0.05 });
    }
  }

  // ---- Setup ----
  private makeRows(count: number): Row[] {
    const rows: Row[] = [];
    for (let i = 0; i < count; i++) {
      rows.push({
        chars: Array.from({ length: NAME_CELL_COUNT }, () => new Binding<string>(' ')),
        status: new Binding<string>(''),
        statusColor: new Binding<string>(STATUS_COLORS.BOARDING),
        currentColorHex: STATUS_COLORS.BOARDING,
        currentStatusKey: 'BOARDING',
        rowColor: new Binding<string>(BOARD_BG_COLOR),
        nameColor: new Binding<string>(LABEL_COLOR),
        currentNameColorHex: LABEL_COLOR,
      });
    }
    return rows;
  }

  private destinations(): Destination[] {
    return [
      { name: this.props.destination1Name, spawnPoint: this.props.destination1 },
      { name: this.props.destination2Name, spawnPoint: this.props.destination2 },
      { name: this.props.destination3Name, spawnPoint: this.props.destination3 },
      { name: this.props.destination4Name, spawnPoint: this.props.destination4 },
      { name: this.props.destination5Name, spawnPoint: this.props.destination5 },
    ];
  }

  // ---- Lifecycle ----
  start() {
    this.rowDestination = this.destinations();
    this.rowDestination.forEach((_, i) => {
      this.beginBoardingSequence(i);
      this.scheduleAmbientReflip(i);
    });
    this.schedulePositionSwap();

    const randomLabel = this.props.randomLabel.toUpperCase();
    this.beginBoardingSequence(RANDOM_ROW_INDEX, randomLabel);
    this.scheduleAmbientReflip(RANDOM_ROW_INDEX, randomLabel);

    // Let the initial load-in flip finish silently, then turn sound on.
    const id = this.async.setTimeout(() => {
      this.soundsEnabled = true;
    }, STARTUP_SILENCE_MS);
    this.activeTimeouts.push(id);
  }

  dispose() {
    this.activeIntervals.forEach(id => this.async.clearInterval(id));
    this.activeTimeouts.forEach(id => this.async.clearTimeout(id));
  }

  // ---- Animation (name flip, status color fade) ----
  // Split-flap flip for the NAME column only: scrambles the text,
  // then settles into finalText left-to-right, like a mechanical
  // reel. scrambleLength caps how many leading characters actually
  // animate — anything past it (the padding spaces) is shown as-is
  // from frame one, so padding never flickers with random letters.
  // Cancels any flip already running on this exact binding first, so
  // two flips never race each other.
  private flipName(row: Row, finalText: string, scrambleLength: number, onDone?: () => void) {
    const binding = row.chars[0]; // key for tracking this row's running flip
    const existing = this.activeNameFlipByBinding.get(binding);
    if (existing !== undefined) {
      this.async.clearInterval(existing);
    }

    let frame = 0;
    const settledUpTo = () => Math.floor((frame / FLIP_FRAMES) * scrambleLength);

    const id = this.async.setInterval(() => {
      frame++;
      const lockedChars = settledUpTo();
      let display = '';
      for (let c = 0; c < finalText.length; c++) {
        display += (c < lockedChars || c >= scrambleLength) ? finalText[c] : randomChar();
      }
      this.setNameText(row, display);

      // Mid-flip flicker: alternate between two dim shades every 2 frames.
      if (frame < FLIP_FRAMES) {
        this.setNameColorNow(row, Math.floor(frame / 2) % 2 === 0 ? FLIP_DIM_COLOR_A : FLIP_DIM_COLOR_B);
      }

      if (frame >= FLIP_FRAMES) {
        this.setNameText(row, finalText);
        // Settle: flash bright, then fade back to the normal yellow.
        this.setNameColorNow(row, FLIP_SETTLE_FLASH_COLOR);
        this.fadeNameColor(row, LABEL_COLOR);
        this.async.clearInterval(id);
        this.activeNameFlipByBinding.delete(binding);
        if (onDone) {
          onDone();
        }
      }
    }, FLIP_FRAME_MS);

    this.activeNameFlipByBinding.set(binding, id);
    this.activeIntervals.push(id);
  }

  // Writes one character into each letter cell (text is padded/cut to fit).
  private setNameText(row: Row, text: string) {
    for (let i = 0; i < NAME_CELL_COUNT; i++) {
      row.chars[i].set(i < text.length ? text[i] : ' ');
    }
  }

  private setNameColorNow(row: Row, hex: string) {
    const existing = this.activeNameFadeByRow.get(row);
    if (existing !== undefined) {
      this.async.clearInterval(existing);
      this.activeNameFadeByRow.delete(row);
    }
    row.nameColor.set(hex);
    row.currentNameColorHex = hex;
  }

  private fadeNameColor(row: Row, toHex: string) {
    const [fr, fg, fb] = hexToRgb(row.currentNameColorHex);
    const [tr, tg, tb] = hexToRgb(toHex);
    let step = 0;
    const id = this.async.setInterval(() => {
      step++;
      const t = step / SETTLE_FADE_STEPS;
      const hex = step >= SETTLE_FADE_STEPS ? toHex : rgbToHex(fr + (tr - fr) * t, fg + (tg - fg) * t, fb + (tb - fb) * t);
      row.nameColor.set(hex);
      row.currentNameColorHex = hex;
      if (step >= SETTLE_FADE_STEPS) {
        this.async.clearInterval(id);
        this.activeNameFadeByRow.delete(row);
      }
    }, SETTLE_FADE_MS / SETTLE_FADE_STEPS);
    this.activeNameFadeByRow.set(row, id);
    this.activeIntervals.push(id);
  }

  // Smoothly fades a row's status color from its current value to a
  // new target color.
  private fadeStatusColor(row: Row, toHex: string) {
    const fromHex = row.currentColorHex;
    if (fromHex.toLowerCase() === toHex.toLowerCase()) {
      return;
    }

    const [fr, fg, fb] = hexToRgb(fromHex);
    const [tr, tg, tb] = hexToRgb(toHex);
    let step = 0;

    const id = this.async.setInterval(() => {
      step++;
      const t = step / COLOR_FADE_STEPS;
      const hex = rgbToHex(fr + (tr - fr) * t, fg + (tg - fg) * t, fb + (tb - fb) * t);
      row.statusColor.set(hex);
      row.currentColorHex = hex;

      if (step >= COLOR_FADE_STEPS) {
        row.statusColor.set(toHex);
        row.currentColorHex = toHex;
        this.async.clearInterval(id);
      }
    }, COLOR_FADE_MS / COLOR_FADE_STEPS);

    this.activeIntervals.push(id);
  }

  // Sets the status text instantly (no scramble) and fades its color
  // to match. Also updates currentStatusKey (the plain-string tracker
  // used by travelTo to gate interaction) since Bindings can't be
  // read back. onDone fires right away since there's no animation to
  // wait on.
  private setRowStatus(row: Row, statusText: string, onDone?: () => void) {
    row.currentStatusKey = statusText.toUpperCase();
    row.status.set(statusLabelFor(statusText));
    this.fadeStatusColor(row, statusColorFor(statusText));
    if (onDone) {
      onDone();
    }
  }

  // ---- Boarding sequence & scheduling ----
  // Flips the name into place and sets the status to "BOARDING" at
  // the same time, then once the name settles, sets the status to
  // either READY or DELAYED. For the real destination rows, the name
  // comes from whatever destination currently occupies that row (so
  // it stays correct after swaps). For the RANDOM row, pass its
  // fixed label in nameOverride instead.
  private beginBoardingSequence(rowIndex: number, nameOverride?: string) {
    const row = this.rows[rowIndex];
    const rawName = (nameOverride ?? this.rowDestination[rowIndex].name).toUpperCase();
    const finalText = padName(rawName, NAME_CELL_COUNT);
    const scrambleLength = Math.min(rawName.length, NAME_CELL_COUNT);
    this.setRowStatus(row, 'BOARDING');
    this.playFlipSound();
    this.flipName(row, finalText, scrambleLength, () => {
      // Cut the clatter the moment the last running flip settles, so the
      // sound can never outlast the letters (flipName removes a finished
      // flip from the map before calling this).
      if (this.activeNameFlipByBinding.size === 0) {
        this.stopFlipSound();
      }
      const finalStatus = Math.random() < DELAYED_CHANCE ? 'DELAYED' : 'READY';
      this.setRowStatus(row, finalStatus);
    });
  }

  // Re-runs the full boarding sequence on its own timer so the board
  // stays alive even when nobody tapped it.
  private scheduleAmbientReflip(rowIndex: number, nameOverride?: string) {
    const delay =
      AMBIENT_REFLIP_MIN_MS +
      Math.random() * (AMBIENT_REFLIP_MAX_MS - AMBIENT_REFLIP_MIN_MS);

    const id = this.async.setTimeout(() => {
      this.beginBoardingSequence(rowIndex, nameOverride);
      this.scheduleAmbientReflip(rowIndex, nameOverride);
    }, delay);

    this.activeTimeouts.push(id);
  }

  // Periodically swaps which destination occupies two of the real
  // destination rows (never touching the RANDOM row), then re-runs
  // the boarding sequence for both.
  private schedulePositionSwap() {
    const delay = SWAP_MIN_MS + Math.random() * (SWAP_MAX_MS - SWAP_MIN_MS);

    const id = this.async.setTimeout(() => {
      this.swapTwoRows();
      this.schedulePositionSwap();
    }, delay);

    this.activeTimeouts.push(id);
  }

  private swapTwoRows() {
    const rowCount = this.rowDestination.length;
    if (rowCount < 2) {
      return;
    }

    const i = Math.floor(Math.random() * rowCount);
    let j = Math.floor(Math.random() * rowCount);
    while (j === i) {
      j = Math.floor(Math.random() * rowCount);
    }

    const temp = this.rowDestination[i];
    this.rowDestination[i] = this.rowDestination[j];
    this.rowDestination[j] = temp;

    this.beginBoardingSequence(i);
    this.beginBoardingSequence(j);
  }

  // ---- Travel / interaction ----
  // Picks uniformly at random among the real destinations,
  // regardless of which row they currently occupy.
  private pickRandomDestination(): Destination {
    const idx = Math.floor(Math.random() * this.rowDestination.length);
    return this.rowDestination[idx];
  }

  private travelTo(player: Player, rowIndex: number, row: Row) {
    if (row.currentStatusKey !== 'READY') {
      // Not ready to travel — BOARDING, DELAYED, BOARDED (mid-transition),
      // and N/A all block interaction. Flash red briefly as feedback that
      // the tap registered but didn't do anything, then restore whatever
      // color the status already had.
      this.playSound(this.props.deniedSound, player);
      const restoreColor = row.currentColorHex;
      row.statusColor.set('#ff0000');
      this.async.setTimeout(() => {
        row.statusColor.set(restoreColor);
      }, 200);
      return;
    }

    const dest = rowIndex === RANDOM_ROW_INDEX
      ? this.pickRandomDestination()
      : this.rowDestination[rowIndex];

    if (!dest || !dest.spawnPoint || !dest.spawnPoint.exists()) {
      this.setRowStatus(row, 'N/A');
      return;
    }
    // Start the sound and the SYNCED state right away (the status change
    // also blocks further taps on this row), then hold the player in
    // place for JUMP_DELAY_MS so the sound can be heard before takeoff.
    this.playSound(this.props.jumpSound, player);
    row.rowColor.set('#1a2e1a');
    this.setRowStatus(row, 'BOARDED');

    this.async.setTimeout(() => {
      if (dest.spawnPoint && dest.spawnPoint.exists()) {
        player.position.set(dest.spawnPoint.position.get());
      }
    }, JUMP_DELAY_MS);

    // The row resets JUMP_DELAY_MS + 900ms after the tap, same hold time
    // as before once the player has left.
    this.async.setTimeout(() => {
      row.rowColor.set(BOARD_BG_COLOR);
      const finalStatus = Math.random() < DELAYED_CHANCE ? 'DELAYED' : 'READY';
      this.setRowStatus(row, finalStatus);
    }, JUMP_DELAY_MS + 900);
  }

  // ---- Rendering ----
  private flapRow(index: number) {
    const row = this.rows[index];
    return Pressable({
      onClick: (player: Player) => this.travelTo(player, index, row),
      style: {
        width: ROW_WIDTH,
        height: ROW_HEIGHT,
        backgroundColor: row.rowColor,
        borderBottomWidth: 2,
        borderColor: '#2a2a2a',
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: ROW_PADDING_H,
      },
      children: [
        Text({
          text: `0${index + 1}`,
          style: {
            width: INDEX_COL_WIDTH,
            color: '#666666',
            fontSize: 20,
            fontWeight: 'bold',
          },
        }),
        // Name cell: the name text with the hinge layered over it. The
        // overlays are positioned inside this cell only, so the hinge
        // never touches the index or status columns.
        View({
          style: {
            width: NAME_COL_WIDTH,
            height: NAME_CELL_HEIGHT,
            justifyContent: 'center',
          },
          children: [
            View({
              style: { flexDirection: 'row', width: NAME_COL_WIDTH },
              children: row.chars.map((ch) =>
                View({
                  style: {
                    width: CHAR_CELL_WIDTH,
                    height: NAME_CELL_HEIGHT,
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderRightWidth: CHAR_SPLIT_WIDTH,
                    borderColor: CHAR_SPLIT_COLOR,
                  },
                  children: [
                    Text({
                      text: ch,
                      style: {
                        color: row.nameColor,
                        fontSize: CHAR_FONT_SIZE,
                        fontWeight: 'bold',
                        textAlign: 'center',
                      },
                    }),
                  ],
                })
              ),
            }),
            View({
              style: {
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                height: NAME_CELL_HEIGHT / 2 - HINGE_LINE_HEIGHT / 2,
                backgroundColor: '#ffffff',
                opacity: HINGE_TOP_OVERLAY_OPACITY,
              },
            }),
            View({
              style: {
                position: 'absolute',
                left: 0,
                right: 0,
                top: NAME_CELL_HEIGHT / 2 + HINGE_LINE_HEIGHT / 2,
                bottom: 0,
                backgroundColor: '#000000',
                opacity: HINGE_BOTTOM_OVERLAY_OPACITY,
              },
            }),
            View({
              style: {
                position: 'absolute',
                left: 0,
                right: 0,
                top: NAME_CELL_HEIGHT / 2 - HINGE_LINE_HEIGHT / 2,
                height: HINGE_LINE_HEIGHT,
                backgroundColor: HINGE_LINE_COLOR,
              },
            }),
          ],
        }),
        Text({
          text: row.status,
          style: {
            width: STATUS_COL_WIDTH,
            color: row.statusColor,
            fontSize: 16,
            fontWeight: 'bold',
            textAlign: 'right',
          },
        }),
      ],
    });
  }

  initializeUI(): UINode {
    return View({
      style: {
        width: BOARD_WIDTH,
        height: BOARD_HEIGHT,
        backgroundColor: BOARD_BG_COLOR,
        borderRadius: 6,
        padding: BOARD_PADDING,
        borderWidth: BOARD_BORDER,
        borderColor: '#1a1a1a',
      },
      children: [
        View({
          style: {
            height: 30,
            justifyContent: 'center',
            marginBottom: 6,
            flexDirection: 'row',
          },
          children: [
            Text({
              text: 'TECSHIMA TELEPORT SERVICE',
              style: {
                flex: 1,
                color: LABEL_COLOR,
                fontSize: 16,
                fontWeight: 'bold',
                letterSpacing: 6,
              },
            }),
            Text({
              text: BOARD_VERSION,
              style: {
                color: '#555555',
                fontSize: 11,
              },
            }),
          ],
        }),
        this.flapRow(0),
        this.flapRow(1),
        this.flapRow(2),
        this.flapRow(3),
        this.flapRow(4),
        this.flapRow(5),
      ],
    });
  }
}

Component.register(TickerBoard);