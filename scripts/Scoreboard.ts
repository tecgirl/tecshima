/**
 * Scoreboard.ts
 * Version: 2.12.0
 * Works with: Basketball.ts 1.8.0 or later, ScoreboardUI.ts 2.6.1 or later,
 * ProximityGate.ts 1.0.0 or later.
 *
 * Attach to an empty object near your scoreboard. Script execution mode:
 * Default. Point the ball's `scoreboard` field at this object.
 *
 * Runs a basketball scoreboard with two game types. It starts in the one
 * set by startWithStreetball (on by default), and players switch with the
 * LED board's buttons. Each game type uses its own rules fields (reg... and
 * street...), so nothing needs changing when the type switches:
 *
 *   regulation  Game clock and periods (default 4 x 5 minutes), 24-second
 *               shot clock, baskets worth 2 and 3. At 0:00 the horn sounds;
 *               the next period starts on the next grab.
 *   streetball  No game clock. Baskets worth 1 and 2 (1 inside the arc,
 *               2 beyond it), first to 21, win by 2. Shot clock off unless
 *               you set streetShotClock (3x3 uses 12).
 *
 * In both, the clock or shot clock starts when someone grabs the ball, the
 * shot clock resets on a made basket, a rim hit, or a new player grabbing
 * the ball, and the board resets itself finalResetSeconds after the game
 * ends. With the court gate on, the board stays idle until a player reaches
 * the court, play pauses when the court empties, and the board resets after
 * resetAfterEmptySeconds.
 *
 * Court lights (2.10.0): link up to three Dynamic Light gizmos to
 * courtLight1-3. They stay off until the first grab, flicker on with the
 * board, and switch off as soon as the court empties (ProximityGate's
 * idle, after its exit grace). Static Light gizmos can't be switched by a
 * script, so the lights must be Dynamic Lights.
 *
 * Court floors (2.11.0): link your two textured planes to streetCourt
 * (Streetball_Court) and regulationCourt (Regulation_Court). Only the one
 * matching the game type is visible: set at world start with no effect,
 * and swapped with a short power-surge flicker when players switch game
 * type on the board. The two floors are never visible at the same time,
 * so overlapping planes won't z-fight.
 *
 * Changelog
 *   2.12.0 The empty-court reset now also puts the game type back to the
 *          starting one (startWithStreetball), and the floor with it. The
 *          swap is instant, since nobody is on the court to see it. Like
 *          the rest of that reset, it happens resetAfterEmptySeconds
 *          after the last player leaves (0 = never).
 *   2.11.0 Court floors. New streetCourt and regulationCourt fields
 *          (the two floor planes) and courtSwapFlicker (on by default).
 *          The floor follows the game type: whichever plane matches is
 *          shown, the other hidden. At world start it just snaps to the
 *          starting type. When players switch type with the board's
 *          buttons, the floors flicker between old and new a few times
 *          (COURT_SWAP_STEPS, about half a second) and settle on the new
 *          one; if the court lights are on they dip during the flicker
 *          and come back to full. Untick courtSwapFlicker for an instant
 *          swap. A switch the board refuses (game in progress) leaves the
 *          floor alone. The start-up line shows whether both floors are
 *          linked.
 *   2.10.0 Court lights. New courtLight1, courtLight2, courtLight3 fields
 *          (Dynamic Light gizmos), lightIntensity (0 = keep each light's
 *          own Intensity) and lightStaggerMs (each light starts its
 *          flicker up to this late, so they don't blink in perfect sync).
 *          Lights are off at world start, flicker on using FLICKER_STEPS
 *          on the first grab, and go off when the court goes idle. The
 *          next grab after that flickers them on again. With
 *          startupFlicker off they simply switch on. The start-up line
 *          shows how many lights are linked, and warns about any linked
 *          object that isn't a Dynamic Light.
 *   2.9.1  The flicker steps are sent to the LED board one by one again (the
 *          2.9.0 one-message flicker crashed ScoreboardUI's animation and
 *          left the board dark). With ScoreboardUI 2.6.1 each step is a
 *          single UI update, so the 7 steps cost 7 updates, not ~130.
 *   2.9.0  The LED board's start-up flicker is sent once (the new flicker
 *          message) and played by ScoreboardUI on each player's screen,
 *          instead of 7 separate brightness updates. Those were getting
 *          bunched up and lost in Horizon's UI queue, so the board just
 *          snapped on seconds after the power-on sound. Text objects still
 *          step through the flicker from here. Needs ScoreboardUI.ts 2.6.0.
 *   2.8.0  Start-up flicker (startupFlicker, on by default). The board
 *          stays dark until the first grab, then stutters on over about
 *          a second (a few uneven blinks and a half-bright step) in time
 *          with powerOnSound. It goes dark again when it resets after the
 *          court has been empty. The game type buttons stay usable while
 *          it's dark. Text objects blank out when off and dim at half.
 *          Needs ScoreboardUI.ts 2.5.0 for the LED board to flicker.
 *   2.7.0  powerOnSound now plays on the first ball grab, not when the
 *          board wakes. Walking onto the court wakes the board silently;
 *          the first player to pick up the ball powers it on. It re-arms
 *          when the board resets after the court has been empty, so the
 *          next group hears it too.
 *   2.6.0  New powerOnSound field: plays once when the board wakes up
 *          (first grab, or first player on the court with the gate on).
 *          It doesn't replay on later games or resets, only after the
 *          board has been asleep.
 *   2.5.0  New scoreSound field: plays on every counted basket, including
 *          the game winner (the horn follows it). Baskets ignored while the
 *          board is asleep or the game is over stay silent.
 *   2.4.0  Court gate now covers world start. With useCourtGate on, the
 *          board does nothing at load (no game setup, no display updates,
 *          no re-sends) until ProximityGate reports the court active. It
 *          asks for the court state on start, so a player already on the
 *          court still wakes it. Always logs "waiting for court" and
 *          "court active: waking".
 *   2.3.0  The gameType text field is replaced by a startWithStreetball
 *          checkbox (on by default). Rules fields are renamed with reg and
 *          street prefixes so it's clear each set applies automatically to
 *          its own game type; nothing needs changing when you switch.
 *          Each shot clock is now one number (0 = off). Fixed the start-up
 *          line showing 2.1.0 in version 2.2.0.
 *   2.2.0  Players choose the game type with REGULATION / STREETBALL
 *          buttons on the LED board (tap, click or VR pointer) instead of
 *          floor pads. Switching only works between games, never mid-game;
 *          the other button dims while a game is in progress.
 *   2.1.0  Floor pads for choosing the game type (replaced in 2.2.0).
 *   2.0.0  Game types: regulation or streetball (gameType field).
 *          Removed the NEW GAME button; the board now resets itself 60
 *          seconds after the game ends (finalResetSeconds). The end of a
 *          regulation game now shows 0.0 and the last period, instead of
 *          FINAL / End.
 *   1.2.0  Reset after FINAL: timer and NEW GAME button.
 *   1.1.1  Re-sends the board a moment after start, in case the LED board
 *          wasn't listening yet. Start-up line says whether a display is linked.
 *   1.1.0  New display field for the LED board (ScoreboardUI.ts).
 *   1.0.0  First version.
 */
import * as hz from 'horizon/core';
import { CourtEvents } from 'CourtEvents';

const VERSION = '2.12.0';

// Messages from Basketball.ts.
export const ScoreboardEvents = {
  basket: new hz.LocalEvent<{ hoop: number; points: number }>('scoreboardBasket'),
  rimHit: new hz.LocalEvent<{ hoop: number }>('scoreboardRimHit'),
  ballGrabbed: new hz.LocalEvent<{ playerId: number }>('scoreboardBallGrabbed'),
  // From this script to ScoreboardUI.ts.
  display: new hz.LocalEvent<{
    home: string;
    guest: string;
    clock: string;
    period: string;
    shot: string;
    homeFlash: boolean;
    guestFlash: boolean;
    horn: boolean;
    mode: string;
    canSwitch: boolean;
    // 2.8.0 — Brightness: 0 = off, 1 = full, in between = dim.
    power: number;
  }>('scoreboardDisplay'),
  // 2.9.0 — Start-up flicker for ScoreboardUI.ts to play by itself:
  // brightness levels, and how long (ms) each is held before the next.
  flicker: new hz.LocalEvent<{ levels: number[]; holds: number[] }>('scoreboardFlicker'),
  // From the LED board's REGULATION / STREETBALL buttons.
  chooseGameType: new hz.LocalEvent<{ street: boolean; playerId: number }>(
    'scoreboardChooseGameType'
  ),
};

// How often the clocks update, in ms.
const TICK_MS = 100;
// Under this much time (ms) the clocks show tenths, like a real board.
const TENTHS_BELOW_MS = 60000;
const SHOT_TENTHS_BELOW_MS = 5000;
// Score flash: number of on/off blinks, and ms per half-blink.
const FLASH_BLINKS = 3;
const FLASH_STEP_MS = 180;
// Winning score flashes this many times.
const WIN_FLASH_BLINKS = 8;
// Pause (ms) after a period horn before the board moves to the next period.
const PERIOD_CHANGE_DELAY_MS = 1500;
// How long (ms) the LED board's border glows when the horn sounds.
const HORN_GLOW_MS = 1500;
// What the clock shows in streetball, where there is no game clock.
const NO_CLOCK = '--:--';
// 2.8.0 — Start-up flicker: brightness, then how long (ms) it holds.
// Uneven gaps read as "faulty power" rather than "blinking". Steps are
// 60 ms or longer so they survive the trip over the network. The last
// step (full brightness) holds for good.
// 2.10.0 — The court lights use the same steps.
const FLICKER_STEPS: [number, number][] = [
  [1, 70],
  [0, 130],
  [1, 60],
  [0, 220],
  [0.5, 160],
  [0, 90],
  [1, 0],
];
// 2.11.0 — Floor swap: which floor shows (true = the new one), the court
// lights' brightness at that moment (only if they're on), and how long
// (ms) it holds. Ends on the new floor with the lights at full.
const COURT_SWAP_STEPS: [boolean, number, number][] = [
  [false, 0.3, 120],
  [true, 0.3, 70],
  [false, 0.3, 110],
  [true, 0.6, 60],
  [false, 0.3, 160],
  [true, 1, 0],
];

// Darken a #RRGGBB colour towards black. Anything else is returned as is.
function dimHex(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) {
    return hex;
  }
  const n = parseInt(m[1], 16);
  const ch = (shift: number) =>
    Math.round(((n >> shift) & 255) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

type Team = 'home' | 'guest';

// 2.10.0 — A court light and its full-brightness intensity.
type CourtLight = { name: string; light: hz.DynamicLightGizmo; full: number };

class Scoreboard extends hz.Component<typeof Scoreboard> {
  static propsDefinition = {
    // --- Game type ---
    // Start in streetball. Untick to start in regulation. Players can switch
    // with the buttons on the LED board; the rules below follow the game
    // type automatically.
    startWithStreetball: { type: hz.PropTypes.Boolean, default: true },
    // Let the board's buttons switch game type during a game (wiping the
    // score). Off: they only work before the first basket or after a game
    // ends.
    allowSwitchMidGame: { type: hz.PropTypes.Boolean, default: false },

    // --- Regulation rules (used only in regulation) ---
    // Length of each period in minutes. NBA is 12, FIBA 10.
    regPeriodMinutes: { type: hz.PropTypes.Number, default: 5 },
    regPeriods: { type: hz.PropTypes.Number, default: 4 },
    // Shot clock in seconds. 0 = off. NBA and FIBA use 24.
    regShotClock: { type: hz.PropTypes.Number, default: 24 },

    // --- Streetball rules (used only in streetball) ---
    // First to this score wins.
    streetPlayTo: { type: hz.PropTypes.Number, default: 21 },
    // The winner must lead by 2 (21-20 plays on).
    streetWinByTwo: { type: hz.PropTypes.Boolean, default: true },
    // Shot clock in seconds. 0 = off. FIBA 3x3 uses 12.
    streetShotClock: { type: hz.PropTypes.Number, default: 0 },

    // --- Both ---
    // Baskets in hoop 1 count for HOME, hoop 2 for GUEST. Tick to swap.
    swapHoops: { type: hz.PropTypes.Boolean, default: false },
    // Reset the board this long after a game ends. 0 = only on the next grab.
    finalResetSeconds: { type: hz.PropTypes.Number, default: 60 },

    // --- Displays ---
    // A Custom UI gizmo running ScoreboardUI.ts (the LED board).
    display: { type: hz.PropTypes.Entity },
    // Text objects, optional (e.g. shot clocks over the backboards).
    homeScoreText: { type: hz.PropTypes.Entity },
    guestScoreText: { type: hz.PropTypes.Entity },
    clockText: { type: hz.PropTypes.Entity },
    periodText: { type: hz.PropTypes.Entity },
    shotClockText: { type: hz.PropTypes.Entity },
    shotClockText2: { type: hz.PropTypes.Entity },
    // Text-object colours, as #RRGGBB. Leave empty to keep each object's own.
    digitColor: { type: hz.PropTypes.String, default: '#FF3B1F' },
    flashColor: { type: hz.PropTypes.String, default: '#FFFFFF' },
    padScores: { type: hz.PropTypes.Boolean, default: false },
    // Board stays dark until the first grab, then flickers on. Untick for
    // a board that's simply on whenever it's awake.
    startupFlicker: { type: hz.PropTypes.Boolean, default: true },

    // --- Court lights (2.10.0) ---
    // Dynamic Light gizmos (not Static Lights, which scripts can't switch).
    // Off until the first grab, flicker on with the board, off when the
    // court empties.
    courtLight1: { type: hz.PropTypes.Entity },
    courtLight2: { type: hz.PropTypes.Entity },
    courtLight3: { type: hz.PropTypes.Entity },
    // Full brightness for all three. 0 = keep each light's own Intensity.
    lightIntensity: { type: hz.PropTypes.Number, default: 0 },
    // Each light after the first starts its flicker up to this many ms
    // late, so they don't blink in perfect sync. 0 = all together.
    lightStaggerMs: { type: hz.PropTypes.Number, default: 60 },

    // --- Court floors (2.11.0) ---
    // The two textured floor planes. Only the one matching the game type
    // is visible.
    streetCourt: { type: hz.PropTypes.Entity },
    regulationCourt: { type: hz.PropTypes.Entity },
    // Flicker between the floors when the game type changes. Untick for
    // an instant swap.
    courtSwapFlicker: { type: hz.PropTypes.Boolean, default: true },

    // --- Sounds ---
    // Board powering on: the first grab after the board wakes, or after it
    // resets from an empty court.
    powerOnSound: { type: hz.PropTypes.Entity },
    // Point scored. Plays on every counted basket.
    scoreSound: { type: hz.PropTypes.Entity },
    // Horn at the end of a period or game.
    buzzerSound: { type: hz.PropTypes.Entity },
    // Shot clock running out. If empty, buzzerSound is used.
    shotClockSound: { type: hz.PropTypes.Entity },

    // --- Court gate (needs CourtEvents.ts, like the ball) ---
    useCourtGate: { type: hz.PropTypes.Boolean, default: true },
    courtId: { type: hz.PropTypes.String, default: 'court1' },
    // Reset the board once the court has been empty this long. 0 = never.
    resetAfterEmptySeconds: { type: hz.PropTypes.Number, default: 60 },

    logEvents: { type: hz.PropTypes.Boolean, default: false },
  };

  private street = false;
  // 2.4.0 — false until the court first becomes active (or no gate is used).
  private awake = false;
  // 2.7.0 — false until the first grab; re-armed by an empty-court reset.
  private poweredOn = false;
  // 2.8.0 — Current brightness, and the flicker's pending steps.
  // 2.9.0 — power is what the LED board is told (it plays the flicker
  // itself); textPower steps through the flicker for the text objects.
  private power = 1;
  private textPower = 1;
  private flickerTimers: number[] = [];

  // 2.10.0 — Court lights, whether they're up, and their pending steps.
  private lights: CourtLight[] = [];
  private lightsOn = false;
  private lightTimers: number[] = [];

  // 2.11.0 — Pending steps of a floor swap.
  private courtTimers: number[] = [];

  private home = 0;
  private guest = 0;
  private period = 1;
  private clockMs = 0;
  private shotMs = 0;
  private running = false;
  private final = false;
  private lastHolderId: number | undefined = undefined;

  private lastTick = 0;
  private tickTimer: number | undefined = undefined;
  private emptyTimer: number | undefined = undefined;
  private finalTimer: number | undefined = undefined;
  private flashing: Team[] = [];
  private flashOn = false;
  private hornUntil = 0;
  private lastDisplay = '';

  // Last text written to each text object, so unchanged text isn't re-sent.
  private shown = new Map<string, string>();

  preStart() {
    this.connectLocalEvent(this.entity, ScoreboardEvents.basket, ({ hoop, points }) =>
      this.onBasket(hoop, points)
    );
    this.connectLocalEvent(this.entity, ScoreboardEvents.rimHit, () => this.onRimHit());
    this.connectLocalEvent(this.entity, ScoreboardEvents.ballGrabbed, ({ playerId }) =>
      this.onGrab(playerId)
    );
    this.connectLocalBroadcastEvent(ScoreboardEvents.chooseGameType, ({ street }) =>
      this.chooseGameType(street)
    );
    if (this.props.useCourtGate) {
      this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, ({ courtId, active }) => {
        if (courtId === this.props.courtId) {
          this.onCourtState(active);
        }
      });
    }
  }

  start() {
    this.street = this.props.startWithStreetball;
    // 2.10.0 — Find the court lights and switch them off until the first grab.
    this.setupLights();
    // 2.11.0 — Show the floor for the starting game type, no effect.
    this.swapCourt(this.street, false);

    const rules = this.street
      ? `streetball, to ${this.props.streetPlayTo}${this.props.streetWinByTwo ? ' win by 2' : ''}`
      : `regulation, ${this.props.regPeriods} x ${this.props.regPeriodMinutes} min`;
    const shot = this.shotClockSeconds();
    console.log(
      `Scoreboard script v${VERSION} | ${rules} | ` +
      `shot clock: ${shot > 0 ? shot + 's' : 'off'} | ` +
      `LED display: ${this.props.display ? 'linked' : 'NOT linked'} | ` +
      `court lights: ${this.lights.length} | ` +
      `floors: ${this.floorsLinked()} | ` +
      `power-on sound: ${this.props.powerOnSound ? 'linked' : 'none'} | ` +
      `score sound: ${this.props.scoreSound ? 'linked' : 'none'} | ` +
      `court gate: ${this.props.useCourtGate ? `on (${this.props.courtId})` : 'off'}`
    );
    if (this.lights.length > 0 && !this.props.useCourtGate) {
      console.warn('[Scoreboard] court gate is off, so the court lights will never switch off');
    }

    if (this.props.useCourtGate) {
      // 2.4.0 — Stay idle; ask ProximityGate whether anyone is already there.
      console.log(`[Scoreboard] waiting for court ${this.props.courtId}`);
      this.sendNetworkBroadcastEvent(CourtEvents.requestState, { courtId: this.props.courtId });
      return;
    }
    this.wake();
  }

  // 2.4.0 — Everything start() used to do immediately.
  private wake() {
    if (this.awake) {
      return;
    }
    this.awake = true;
    // 2.8.0 — Dark until the first grab powers it on.
    this.power = this.props.startupFlicker && !this.poweredOn ? 0 : 1;
    this.textPower = this.power;
    this.resetGame();
    // The LED board may not be listening yet on the very first update, and
    // repeats are skipped, so send it again shortly after waking.
    for (const delay of [500, 2000]) {
      this.async.setTimeout(() => {
        this.lastDisplay = '';
        this.render();
      }, delay);
    }
  }

  // ---------------------------------------------------------------- Events

  private onGrab(playerId: number) {
    // 2.4.0 — A grab always means someone is on the court.
    if (!this.awake) {
      this.wake();
    }
    // 2.7.0 — First grab powers the board on.
    if (!this.poweredOn) {
      this.poweredOn = true;
      this.log('Powered on');
      this.play(this.props.powerOnSound);
      this.startFlicker();
    }
    // 2.10.0 — First grab since the court emptied brings the lights up.
    if (!this.lightsOn) {
      this.lightsUp();
    }
    if (this.final) {
      this.log('New game');
      this.resetGame();
    }
    if (this.lastHolderId !== undefined && playerId !== this.lastHolderId) {
      this.resetShotClock(); // change of possession
    }
    this.lastHolderId = playerId;
    if (!this.running) {
      this.startClock();
    }
  }

  private onBasket(hoop: number, points: number) {
    if (!this.awake || this.final) {
      return;
    }
    // Streetball scores 1s and 2s: a 2 becomes 1, a 3 becomes 2.
    const scored = this.street ? Math.max(1, points - 1) : points;
    const team: Team = (hoop === 0) !== this.props.swapHoops ? 'home' : 'guest';
    if (team === 'home') {
      this.home += scored;
    } else {
      this.guest += scored;
    }
    this.log(`${team.toUpperCase()} +${scored}: ${this.home}-${this.guest}`);
    // 2.5.0 — Point scored sound.
    this.play(this.props.scoreSound);
    this.resetShotClock();

    if (this.street && this.streetballWon(team)) {
      this.endGame(team);
      return;
    }
    this.flash(team, FLASH_BLINKS);
    this.render();
  }

  private streetballWon(team: Team): boolean {
    const mine = team === 'home' ? this.home : this.guest;
    const theirs = team === 'home' ? this.guest : this.home;
    if (mine < this.props.streetPlayTo) {
      return false;
    }
    return !this.props.streetWinByTwo || mine - theirs >= 2;
  }

  // A game counts as in progress once it has a score, a later period, or
  // a running game clock.
  private gameInProgress(): boolean {
    return (
      !this.final &&
      (this.home > 0 || this.guest > 0 || this.period > 1 || (!this.street && this.running))
    );
  }

  private chooseGameType(street: boolean) {
    if (street === this.street) {
      return;
    }
    if (this.gameInProgress() && !this.props.allowSwitchMidGame) {
      this.log('Game type not changed: a game is in progress');
      return;
    }
    this.street = street;
    this.log(`Game type: ${street ? 'streetball' : 'regulation'}`);
    // 2.11.0 — Floor follows the game type.
    this.swapCourt(street, true);
    if (this.awake) {
      this.resetGame();
    }
  }

  private onRimHit() {
    if (this.running) {
      this.resetShotClock();
    }
  }

  private onCourtState(active: boolean) {
    if (this.emptyTimer !== undefined) {
      this.async.clearTimeout(this.emptyTimer);
      this.emptyTimer = undefined;
    }
    if (active) {
      // 2.4.0 — First player on the court wakes the board.
      if (!this.awake) {
        console.log('[Scoreboard] court active: waking');
        this.wake();
      }
      return; // the next grab restarts the clock
    }
    // 2.10.0 — Last player has left: lights off straight away.
    if (this.lightsOn) {
      this.lightsDown();
    }
    if (!this.awake) {
      return; // never woke, nothing to pause
    }
    this.stopClock();
    this.log('Court empty: paused');
    if (this.props.resetAfterEmptySeconds > 0) {
      this.emptyTimer = this.async.setTimeout(() => {
        this.emptyTimer = undefined;
        this.log('Court empty: board reset');
        this.poweredOn = false; // 2.7.0 — next group hears power-on
        // 2.8.0 — Board goes dark until the next first grab.
        this.cancelFlicker();
        this.power = this.props.startupFlicker ? 0 : 1;
        this.textPower = this.power;
        // 2.12.0 — Back to the starting game type and its floor.
        if (this.street !== this.props.startWithStreetball) {
          this.street = this.props.startWithStreetball;
          this.log(`Game type back to ${this.street ? 'streetball' : 'regulation'}`);
        }
        this.swapCourt(this.street, false);
        this.resetGame();
      }, this.props.resetAfterEmptySeconds * 1000);
    }
  }

  // ---------------------------------------------------------------- Lights

  // 2.10.0 — Collects the linked Dynamic Lights and remembers each one's
  // full intensity, then switches them all off.
  private setupLights() {
    const linked: [string, hz.Entity | undefined][] = [
      ['courtLight1', this.props.courtLight1],
      ['courtLight2', this.props.courtLight2],
      ['courtLight3', this.props.courtLight3],
    ];
    for (const [name, entity] of linked) {
      if (!entity) {
        continue;
      }
      try {
        const light = entity.as(hz.DynamicLightGizmo);
        const own = light.intensity.get();
        const full =
          this.props.lightIntensity > 0 ? this.props.lightIntensity : own > 0 ? own : 1;
        this.lights.push({ name, light, full });
        this.log(`${name}: full intensity ${full}`);
      } catch (e) {
        console.warn(`[Scoreboard] ${name} is not a Dynamic Light, skipped (${e})`);
      }
    }
    this.setAllLights(0);
  }

  // Brightness: 0 = off, 1 = full, in between = dimmer.
  private setLight(entry: CourtLight, level: number) {
    try {
      if (level > 0) {
        entry.light.intensity.set(entry.full * level);
        entry.light.enabled.set(true);
      } else {
        entry.light.enabled.set(false);
      }
    } catch (e) {
      console.warn(`[Scoreboard] couldn't set ${entry.name}: ${e}`);
    }
  }

  private setAllLights(level: number) {
    for (const entry of this.lights) {
      this.setLight(entry, level);
    }
  }

  // Flickers the lights on with FLICKER_STEPS, each light slightly offset.
  private lightsUp() {
    this.cancelLightFlicker();
    this.lightsOn = true;
    if (this.lights.length === 0) {
      return;
    }
    this.log('Court lights on');
    if (!this.props.startupFlicker) {
      this.setAllLights(1);
      return;
    }
    const stagger = Math.max(0, this.props.lightStaggerMs);
    this.lights.forEach((entry, i) => {
      let at = i === 0 ? 0 : Math.round(Math.random() * stagger);
      for (const [level, holdMs] of FLICKER_STEPS) {
        this.lightTimers.push(this.async.setTimeout(() => this.setLight(entry, level), at));
        at += holdMs;
      }
    });
  }

  private lightsDown() {
    this.cancelLightFlicker();
    this.lightsOn = false;
    this.setAllLights(0);
    this.log('Court lights off');
  }

  private cancelLightFlicker() {
    for (const timer of this.lightTimers) {
      this.async.clearTimeout(timer);
    }
    this.lightTimers = [];
  }

  // ---------------------------------------------------------------- Floors

  // 2.11.0 — Shows the floor for this game type. With animate (and
  // courtSwapFlicker on) it flickers between the floors first, dipping
  // the court lights if they're on.
  private swapCourt(street: boolean, animate: boolean) {
    this.cancelCourtSwap();
    const { streetCourt, regulationCourt } = this.props;
    if (!streetCourt && !regulationCourt) {
      return;
    }
    if (!animate || !this.props.courtSwapFlicker) {
      this.showFloor(street);
      return;
    }
    this.log(`Floor: swapping to ${street ? 'streetball' : 'regulation'}`);
    const dipLights = this.lightsOn && this.lights.length > 0;
    if (dipLights) {
      this.cancelLightFlicker(); // a swap overrides a start-up flicker
    }
    let at = 0;
    for (const [showNew, lightLevel, holdMs] of COURT_SWAP_STEPS) {
      this.courtTimers.push(
        this.async.setTimeout(() => this.showFloor(showNew ? street : !street), at)
      );
      if (dipLights) {
        // Kept with the light timers so the court emptying cancels them.
        this.lightTimers.push(this.async.setTimeout(() => this.setAllLights(lightLevel), at));
      }
      at += holdMs;
    }
  }

  // Exactly one floor visible, never both, so the planes can't z-fight.
  // Hides the old one first.
  private showFloor(street: boolean) {
    const show = street ? this.props.streetCourt : this.props.regulationCourt;
    const hide = street ? this.props.regulationCourt : this.props.streetCourt;
    try {
      hide?.visible.set(false);
      show?.visible.set(true);
    } catch (e) {
      console.warn(`[Scoreboard] couldn't swap the court floor: ${e}`);
    }
  }

  private cancelCourtSwap() {
    for (const timer of this.courtTimers) {
      this.async.clearTimeout(timer);
    }
    this.courtTimers = [];
  }

  private floorsLinked(): string {
    const s = !!this.props.streetCourt;
    const r = !!this.props.regulationCourt;
    if (s && r) {
      return 'linked';
    }
    if (!s && !r) {
      return 'none';
    }
    return s ? 'regulationCourt NOT linked' : 'streetCourt NOT linked';
  }

  // ---------------------------------------------------------------- Clock

  private resetGame() {
    this.stopClock();
    if (this.finalTimer !== undefined) {
      this.async.clearTimeout(this.finalTimer);
      this.finalTimer = undefined;
    }
    this.home = 0;
    this.guest = 0;
    this.period = 1;
    this.final = false;
    this.lastHolderId = undefined;
    this.clockMs = this.periodLengthMs();
    this.resetShotClock();
    this.render();
  }

  private periodLengthMs(): number {
    return Math.max(0.1, this.props.regPeriodMinutes) * 60000;
  }

  // The shot clock length for the current game type, in seconds. 0 = off.
  private shotClockSeconds(): number {
    if (this.street) {
      return Math.max(0, this.props.streetShotClock);
    }
    return Math.max(0, this.props.regShotClock);
  }

  private resetShotClock() {
    this.shotMs = this.shotClockSeconds() * 1000;
  }

  private startClock() {
    if (this.running || this.final) {
      return;
    }
    // Streetball with no shot clock has nothing to count.
    if (this.street && this.shotClockSeconds() <= 0) {
      return;
    }
    this.running = true;
    this.lastTick = Date.now();
    this.tickTimer = this.async.setInterval(() => this.tick(), TICK_MS);
    this.log(this.street ? 'Shot clock running' : `Clock running: period ${this.period}`);
  }

  private stopClock() {
    this.running = false;
    if (this.tickTimer !== undefined) {
      this.async.clearInterval(this.tickTimer);
      this.tickTimer = undefined;
    }
  }

  private tick() {
    const now = Date.now();
    const dt = now - this.lastTick;
    this.lastTick = now;

    if (!this.street) {
      this.clockMs = Math.max(0, this.clockMs - dt);
    }

    if (this.shotClockSeconds() > 0) {
      this.shotMs -= dt;
      // The shot clock can't outlast the game clock, as on a real board.
      if (this.shotMs <= 0 && (this.street || this.clockMs > 0)) {
        this.log('Shot clock violation');
        this.play(this.props.shotClockSound ?? this.props.buzzerSound);
        this.resetShotClock();
      }
    }

    if (!this.street && this.clockMs <= 0) {
      this.endPeriod();
    }
    this.render();
  }

  private soundHorn() {
    this.play(this.props.buzzerSound);
    this.hornUntil = Date.now() + HORN_GLOW_MS;
    this.async.setTimeout(() => this.render(), HORN_GLOW_MS + 50);
  }

  private endPeriod() {
    this.stopClock();
    this.clockMs = 0;
    this.log(`End of period ${this.period}: ${this.home}-${this.guest}`);

    if (this.period >= this.props.regPeriods) {
      const leader: Team | undefined =
        this.home > this.guest ? 'home' : this.guest > this.home ? 'guest' : undefined;
      this.endGame(leader);
      return;
    }
    this.soundHorn();
    // Next period starts on the next grab.
    this.async.setTimeout(() => {
      if (this.final) {
        return;
      }
      this.period++;
      this.clockMs = this.periodLengthMs();
      this.resetShotClock();
      this.render();
    }, PERIOD_CHANGE_DELAY_MS);
  }

  // Game over: horn, winner's score flashes, board resets itself later.
  private endGame(winner: Team | undefined) {
    this.stopClock();
    this.final = true;
    this.soundHorn();
    this.log(`Game over: ${this.home}-${this.guest}`);
    if (winner) {
      this.flash(winner, WIN_FLASH_BLINKS);
    }
    this.render();
    if (this.props.finalResetSeconds > 0) {
      this.finalTimer = this.async.setTimeout(() => {
        this.finalTimer = undefined;
        this.log('New game (timer)');
        this.resetGame();
      }, this.props.finalResetSeconds * 1000);
    }
  }

  // ---------------------------------------------------------------- Display

  // 2.8.0 — Runs FLICKER_STEPS, ending at full brightness.
  // 2.9.0 — The LED board gets the whole pattern in one message and plays it
  // itself; only the text objects are stepped from here.
  private startFlicker() {
    this.cancelFlicker();
    if (!this.props.startupFlicker) {
      this.power = 1;
      this.textPower = 1;
      this.render();
      return;
    }
    // 2.9.1 — Each step goes to the LED board and the text objects.
    let at = 0;
    for (const [level, holdMs] of FLICKER_STEPS) {
      const timer = this.async.setTimeout(() => {
        this.power = level;
        this.textPower = level;
        this.render();
      }, at);
      this.flickerTimers.push(timer);
      at += holdMs;
    }
  }

  private cancelFlicker() {
    for (const timer of this.flickerTimers) {
      this.async.clearTimeout(timer);
    }
    this.flickerTimers = [];
  }

  private render() {
    const clock = this.street ? NO_CLOCK : this.clockString();
    const period = this.street ? '' : String(this.period);
    const shot = this.shotClockSeconds() > 0 ? this.shotString() : '';

    this.show(this.props.homeScoreText, 'home', this.scoreText(this.home), 'home');
    this.show(this.props.guestScoreText, 'guest', this.scoreText(this.guest), 'guest');
    this.show(this.props.clockText, 'clock', clock);
    this.show(this.props.periodText, 'period', period);
    this.show(this.props.shotClockText, 'shot1', shot);
    this.show(this.props.shotClockText2, 'shot2', shot);

    const display = this.props.display;
    if (!display) {
      return;
    }
    const payload = {
      home: this.scoreText(this.home),
      guest: this.scoreText(this.guest),
      clock: clock,
      period: period,
      shot: shot,
      homeFlash: this.flashOn && this.flashing.indexOf('home') >= 0,
      guestFlash: this.flashOn && this.flashing.indexOf('guest') >= 0,
      horn: Date.now() < this.hornUntil,
      mode: this.street ? 'STREETBALL' : 'REGULATION',
      canSwitch: this.props.allowSwitchMidGame || !this.gameInProgress(),
      power: this.power,
    };
    const key = JSON.stringify(payload);
    if (key === this.lastDisplay) {
      return;
    }
    this.lastDisplay = key;
    this.sendLocalEvent(display, ScoreboardEvents.display, payload);
  }

  private scoreText(score: number): string {
    return this.props.padScores && score < 10 ? `0${score}` : String(score);
  }

  private clockString(): string {
    const ms = this.clockMs;
    if (ms < TENTHS_BELOW_MS) {
      return (Math.floor(ms / 100) / 10).toFixed(1); // "45.3"
    }
    const totalSeconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`; // "4:07"
  }

  private shotString(): string {
    const ms = Math.max(0, this.shotMs);
    if (ms < SHOT_TENTHS_BELOW_MS) {
      return (Math.floor(ms / 100) / 10).toFixed(1); // "4.2"
    }
    return String(Math.ceil(ms / 1000)); // "24"
  }

  private show(display: hz.Entity | undefined, key: string, text: string, team?: Team) {
    if (!display) {
      return;
    }
    const flashing = team !== undefined && this.flashOn && this.flashing.indexOf(team) >= 0;
    let color = flashing ? this.props.flashColor : this.props.digitColor;
    // 2.8.0 — Blank when the board is off, dimmer when it's half on.
    const shownText = this.textPower <= 0 ? '' : text;
    if (color && this.textPower > 0 && this.textPower < 1) {
      color = dimHex(color, this.textPower);
    }
    const full = color ? `<color=${color}>${shownText}</color>` : shownText;
    if (this.shown.get(key) === full) {
      return;
    }
    this.shown.set(key, full);
    display.as(hz.TextGizmo).text.set(full);
  }

  private flash(team: Team, blinks: number) {
    if (this.flashing.indexOf(team) >= 0) {
      return;
    }
    this.flashing.push(team);
    for (let i = 0; i < blinks * 2; i++) {
      this.async.setTimeout(() => {
        this.flashOn = i % 2 === 0;
        this.render();
      }, i * FLASH_STEP_MS);
    }
    this.async.setTimeout(() => {
      this.flashing = this.flashing.filter((t) => t !== team);
      this.flashOn = this.flashing.length > 0;
      this.render();
    }, blinks * 2 * FLASH_STEP_MS);
  }

  private play(sound: hz.Entity | undefined) {
    sound?.as(hz.AudioGizmo).play();
  }

  private log(message: string) {
    if (this.props.logEvents) {
      console.log(`[Scoreboard] ${message}`);
    }
  }
}

hz.Component.register(Scoreboard);
