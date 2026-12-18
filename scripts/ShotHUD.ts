/**
 * ShotHUD.ts
 * Version: 6.1.0
 * Works with: Basketball.ts 1.24.0 or later.
 *
 * Power meter and shot result for the basketball, run entirely on the
 * shooter's own device.
 *
 * Setup:
 *   1. A Custom UI gizmo with Display mode: Screen Overlay, and Input mode:
 *      No interaction (otherwise it can block the shoot button on phones).
 *   2. Attach this script. Script execution mode: LOCAL.
 *   3. On the basketball, set the shotHUD field to this gizmo.
 *   4. The horizon/camera API must be enabled for scripts (green mark).
 *
 * How it works: when a phone or desktop player grabs the ball, the ball
 * hands this gizmo to that player, so this script runs on their device.
 * It takes over the shoot button there (localInput). Pressing starts the
 * bar at once, with no trip to the server; letting go freezes it and sends
 * the ball the exact power the bar shows, which is the power the shot uses.
 * The ball then reports whether the shot went in, and the result card
 * shows it.
 *
 * Changelog
 *   6.1.0  The shot uses exactly what the bar showed: when the button is
 *          read on this device, the bar's value at release is sent to the
 *          ball (by moving this gizmo), and the ball shoots with it.
 *          Meter fps: the redraw limiter dropped frames (a 60 fps setting
 *          gave about 47). It now keeps time properly, and at meterFps 60
 *          or more it redraws every frame. The debug line also shows the
 *          screen's own frame rate, e.g. "Meter 58 fps (screen 60)".
 *   6.0.1  Fix: removed leftover unreachable code that Horizon flagged
 *          ("Object is possibly 'undefined'").
 *   6.0.0  The card shows shot info instead of messages. After each shot:
 *          power, launch angle, distance to the rim and the rim's height
 *          above the release point (sent by the ball through the signal
 *          object's scale), plus a debug line with the meter's actual
 *          redraw rate and what the bar showed at the moment of release.
 *          Made/missed titles and the CARD_TEXT lines are no longer shown.
 *          showDebug (on) hides or shows the debug line.
 *   5.5.1  No more result cards out of nowhere. A card only shows for a shot
 *          this HUD watched being released (the bar was frozen); results it
 *          didn't see, such as a loose ball caught after the HUD came back,
 *          are ignored. Local presses are ignored for the first moment after
 *          the HUD arrives (the click or tap that grabbed the ball) and
 *          unless this player holds the ball, and a locally started bar is
 *          dropped if the ball never confirms the press.
 *   5.5.0  Experiment: listenLocally (on) with the new `ball` field set to
 *          the basketball. This script also listens for the ball's shoot
 *          button on the player's device (without taking it over), so the
 *          bar starts the moment the button goes down and freezes the moment
 *          it comes up, instead of waiting for the server. It tells the ball
 *          straight away, so the ball takes no delay off the shot. If it
 *          causes trouble (the ball won't release, or the bar acts oddly),
 *          untick listenLocally or clear `ball` to go back to 5.4.0.
 *   5.4.0  Timing on the card is judged against the target the ball
 *          actually aimed for (sent with the result by Basketball.ts
 *          1.22.0), not this script's own estimate from the crosshair. The
 *          live green zone on the bar still follows the crosshair.
 *   5.3.0  The green target uses the height the ball says shots start
 *          from (Basketball.ts 1.21.0 launches from above the head), so the
 *          target matches where the shot really begins.
 *   5.2.0  Made baskets mention the player again ("Nice job, tecgirl.meta").
 *          Every title and line now has several variants, picked at random
 *          without repeating the last one, and all kept in one list near the
 *          top of the file (CARD_TEXT) so they're easy to edit. {name} is
 *          the player's name, {n} the streak.
 *   5.1.1  Removed the coloured stripe on the card's left edge.
 *   5.1.0  Cyberpunk look. Panels are deep indigo at 80% with a thin neon
 *          pink edge and small rounded corners. The bar is thin and flat,
 *          with tick marks at each quarter; it charges in lavender and turns
 *          cyan in the perfect zone, and the target is a crisp cyan line.
 *          The card has a 2 px stripe down its left edge (cyan made, pink
 *          missed). All text is Roboto Mono; titles medium weight, not bold.
 *          The starburst and the 5.0.0 palette properties are gone; the new
 *          ones are panelColor, edgeColor, textColor, softTextColor,
 *          chargeColor, makeColor, missedColor, barTrackColor, zoneTint,
 *          tickColor, targetOpacity, titleWeight and lineWeight.
 *   5.0.0  New look, after the island: 1950s atomic, dark but not black.
 *          Panels are a deep translucent teal with a faint turquoise edge,
 *          in a boomerang shape (two round corners, two near-square). The
 *          bar charges in flamingo and turns turquoise in the perfect zone;
 *          the target is a small mustard starburst, and a matching starburst
 *          sits on the card's corner. The card is two lines only: a word
 *          (Swish!, Bucket!, So close, Miss) and one short line about your
 *          shot ("Three in a row", "Perfect release", "Let go a touch
 *          sooner"). No numbers, names or labels.
 *          Streaks: makes in a row are counted per player and carried over
 *          when the HUD is handed back and forth.
 *          Properties are replaced by a smaller set named after the palette
 *          (panelColor, edgeColor, creamColor, softCreamColor, flamingoColor,
 *          turquoiseColor, mustardColor, barTrackColor, zoneTint, font,
 *          titleSize, lineSize, starOpacity). The old look properties are
 *          gone. Font defaults to Optimistic.
 *   4.5.1  Player's name on the card: a made shot with off timing says
 *          "... nice job, <name>". The name comes from the player who owns
 *          this HUD (playerName() helper; use ${this.playerName()} in any
 *          card text).
 *   4.5.0  Echo for latency: the moment the bar starts, this script moves
 *          its own gizmo to a spot far above the world. The ball sees that
 *          and so knows exactly how late the bar started on this device,
 *          and works the shot's power out from what the bar showed. Fixes
 *          letting go in the green on a phone and getting 4% "Too short".
 *          (The gizmo is a screen overlay, so moving it changes nothing on
 *          screen.)
 *   4.4.0  Modern look.
 *          Meter: a slim pill bar (no backing panel) with a small "POWER"
 *          label and the power % above it, a thin outline, rounded fill and
 *          zone, and a target tick that stands a little proud of the bar.
 *          Card: left-aligned, with a coloured accent stripe (green made,
 *          coral miss), the title, then the verdict in its colour and the
 *          numbers in soft white beside it, on a dark panel with a hairline
 *          border. New properties: fontFamily, labelColor, trackBorderColor,
 *          cardBorderColor, cardDetailColor, showPowerLabel. Defaults for
 *          the bar, track, card colour, card radius and text sizes changed;
 *          values you've set in the editor are kept.
 *   4.3.0  "No hoop in sight" only when no hoop was in view. Before, the
 *          card said it whenever the crosshair wasn't on the red square at
 *          release, even if you were clearly shooting at the backboard. Now
 *          a hoop counts as in sight if its Hoop object, rim or red square
 *          is within sightAngle degrees (default 25) of the crosshair, and
 *          the card then judges your timing against that hoop. The green
 *          mark on the bar still follows the red square.
 *   4.2.1  No more "SWISH!" with "Too long". The ball's shot assist
 *          (shotAssist) pulls the power toward what reaches the hoop, so
 *          off-target timing can still score. When that happens the line
 *          now says "Long, the assist saved it" (or "Short, ...") in plain
 *          white instead of an amber "Too long".
 *   4.2.0  The green mark shows while the crosshair is on the backboard's
 *          red square, not the rim. Before, it aimed at the hoop trigger
 *          (just under the rim) within aimAngle degrees. Now it checks a
 *          box the size of the square (squareWidth x squareHeight, plus
 *          aimMargin) around the square's centre, which the ball sends:
 *          the hoop1Square / hoop2Square objects if you place them, or a
 *          point squareRaise above each hoop trigger. The mark's position
 *          (the power) still targets the rim. aimAngle is no longer used.
 *   4.1.0  Fast path: the ball now signals press, release (with the exact
 *          shot power) and the outcome by moving a hidden "signal" object,
 *          and this script watches that object every frame. In your videos
 *          the server's messages to this HUD arrived 2 to 3 seconds late,
 *          while object movement (like the ball itself) arrives almost at
 *          once. Set the new `signal` field to the same empty object as the
 *          ball's shotSignal field. With it set, the slow messages are
 *          ignored. The bar freezes at the power the shot really used.
 *          localInput is off by default: taking over the button made the
 *          player drop the ball. showInputMode is off by default.
 *   4.0.1  Test aid: with showInputMode ticked (on for now), the card says
 *          how the shoot button is being read, on the phone itself where
 *          the Console can't be seen. On grab: "Shoot button: this device"
 *          or "Shoot button: server" plus the reason. After each shot:
 *          whether this device saw the press. Untick once it's sorted.
 *   4.0.0  The shoot button is read on the device (localInput, on by
 *          default), so the bar no longer waits for the server. Your phone
 *          video showed the server's start and stop messages arriving 1 to
 *          2 seconds late: the bar started late, kept swinging after the
 *          ball had left, and the power didn't match the bar. Now the bar
 *          starts on the press, freezes on the release, and the shot uses
 *          exactly the frozen power, so inside the zone on screen means
 *          inside the zone for the shot.
 *          Result card shows what actually happened: SWISH!, BUCKET! or
 *          MISS, reported by the ball after the shot lands or scores,
 *          with your timing underneath ("Perfect timing · 71% (target
 *          70%)"). The card waits for the outcome, so it comes up a moment
 *          after the ball arrives.
 *          Legibility: the small debug line is gone from the screen (it
 *          still goes to the Console). The card has its own properties
 *          (card...), with a near-opaque dark panel and larger text; the
 *          old info... properties are no longer used.
 *          If the device can't take over the button (localInput unticked,
 *          or the Console says it failed), the bar runs from the server's
 *          messages as in 3.0.0.
 *   3.0.0  Rebuilt for reliability and looks.
 *          Performance: the bar no longer uses AnimatedBinding. Horizon's
 *          animations (and their "finished" callbacks, which chained each
 *          half-swing) were unreliable on phones: the bar could stick full,
 *          keep the last shot's value, or never move. The bar is now drawn
 *          from the device's own frame loop (meterFps, default 30), only
 *          sending a change when the bar moves a whole pixel.
 *          Meter: dark backing panel, a green "perfect" zone (perfectRange
 *          either side of the target) with a bright centre line, and a fill
 *          that turns green while it's inside the zone. The power % appears
 *          beside the bar when it freezes.
 *          Result card: replaces the debug text. A large verdict (PERFECT,
 *          GOOD, SHORT, LONG or NO HOOP), then "Power 72% · Target 70%", on
 *          a darker panel. The old debug line (showShotInfo on the ball)
 *          still shows, small, underneath. The bar snaps to the power the
 *          ball actually used, so what you see is what was shot.
 *          New properties: meterFps, perfectRange, meterPanelColor,
 *          zoneColor, fillInZoneColor, showResult, resultTitleSize,
 *          perfectColor, offColor, debugTextSize. Defaults for barWidth,
 *          barHeight, trackColor, infoTextSize, infoPanelColor and
 *          infoPanelRadius changed for legibility (values you've set in
 *          the editor are kept).
 *   2.6.1  The crosshair test is an angle now, not a distance: the mark
 *          shows while the crosshair is within aimAngle degrees (default 8)
 *          of a hoop, which is forgiving at any range. aimTolerance is
 *          replaced by aimAngle. If the hoop positions haven't arrived from
 *          the ball, the mark falls back to the server's, as before 2.6.0.
 *          New logAim checkbox (on by default): the Console says whether
 *          the hoop positions arrived, whether the camera can be read, and
 *          how far off the hoop the crosshair is, so a missing mark can be
 *          traced. Untick once it works.
 *   2.6.0  The green mark follows the crosshair: it shows whenever the
 *          centre of the screen is on a hoop, and hides when it isn't,
 *          checked 10 times a second on the device. Before, it only
 *          appeared if a hoop was within 35 degrees of the way the avatar's
 *          body faced, worked out once when the button went down. The
 *          mark's position is the power that reaches the hoop under the
 *          crosshair from where the player stands. New aimTolerance
 *          property: how close (m) to the hoop's centre the crosshair must
 *          be. Needs the horizon/camera API enabled for scripts.
 *   2.5.0  Opacity properties: meterOpacity (the whole meter: track, fill
 *          and green mark), markOpacity (the green mark on its own) and
 *          infoOpacity (the shot info panel and its text). 0 = invisible,
 *          1 = fully visible. Defaults are 1, the same as before.
 *   2.4.0  The meter's look and timing are now properties on the gizmo, so
 *          they can be changed in the editor: size, position, corner
 *          rounding, colours (with transparency), the info panel's text
 *          size, and how long the frozen meter and the shot info stay up.
 *          Defaults match 2.3.0. Colours are #RRGGBB or #RRGGBBAA (the last
 *          two digits are transparency: 00 clear, FF solid).
 *   2.3.0  Shot info shows after the shot: the meter stays frozen at the
 *          shot's power for a moment, hides, and then the info appears.
 *          Before, both showed at once.
 *          Removed watching the shoot button on the device (2.2.0's `ball`
 *          field): listening to the ball's button here stopped the ball
 *          from releasing for steady shots. The bar starts from the
 *          server's message again.
 *   2.2.0  The bar and the green mark no longer wait for the server. The
 *          shoot button is watched on the device itself (ball field), and
 *          the green mark is worked out there from the hoop positions the
 *          ball sends once per grab. Before, every press went to the server
 *          and back before anything moved. If the device never sees the
 *          button (the Console never shows "local press"), the server's
 *          messages start the bar as in 2.1.0.
 *          Fix: a new grab could show the last shot's bar still full; the
 *          meter now starts empty every time.
 *   2.1.0  The white fill slides (translateX) instead of changing width.
 *   2.0.0  Runs on the shooter's device (Local mode). Swing meter.
 *   1.4.2  Removed Animation.sequence and Animation.delay.
 *   1.4.1  No meter for VR players; short presses empty the meter again.
 *   1.4.0  Meter shows while the player holds the ball.
 *   1.3.0  Court gate.
 *   1.2.0  Meter fades in after 0.2 s; reset and fill sent together.
 *   1.1.0  The fill animates on the player's screen; one start, one stop.
 *   1.0.0  First version.
 */
import * as hz from 'horizon/core';
import { UIComponent, UINode, View, Text, Binding } from 'horizon/ui';
import LocalCamera from 'horizon/camera';

const VERSION = '6.1.0';

// The icon on the phone's shoot button. If the editor flags this line,
// replace the word after "hz.ButtonIcon." with one it suggests (e.g. Fire).
const SHOOT_ICON = hz.ButtonIcon.Throw;

type SetupMessage = {
  hoops: number[]; // aim points for Horizon throws: x, y, z, x, y, z...
  steadyHoops: number[]; // aim points for steady shots (aimHeight above)
  steady: boolean; // does this player's device use steady shots?
  seconds: number; // maxChargeSeconds
  minSpeed: number;
  maxSpeed: number;
  pitch: number;
  gravity: number;
  assistAngle: number;
  // 4.2.0 — Centre of each hoop's red square, same order as hoops.
  squares?: number[];
  // 4.3.0 — Each hoop's Hoop object, same order as hoops.
  objects?: number[];
  // 5.3.0 — Height above the feet shots start from (-1 = not sent).
  ballHeight?: number;
};

type ResultMessage = {
  power: number; // power the ball used, 0 to 1
  sweet: number; // power that reaches the hoop it aimed at, or -1
  made: boolean;
  points: number;
  swish: boolean;
};

export const ShotHUDEvents = {
  // --- From Basketball.ts to whoever holds this gizmo ---
  // Server-driven bar (only when the device isn't reading the button).
  meterStart: new hz.NetworkEvent<{ seconds: number; sweet: number }>('shotHudMeterStart'),
  meterStop: new hz.NetworkEvent<{ reason: string }>('shotHudMeterStop'),
  // Debug details (showShotInfo on the ball). Console only since 4.0.0.
  info: new hz.NetworkEvent<{ text: string }>('shotHudInfo'),
  // The shot's outcome (4.0.0: made, points, swish added).
  result: new hz.NetworkEvent<ResultMessage>('shotHudResult'),
  // The player grabbed the ball again while this HUD is still theirs.
  show: new hz.NetworkEvent<{ reason: string }>('shotHudShow'),
  // Hoop positions and shot settings, once per grab.
  setup: new hz.NetworkEvent<SetupMessage>('shotHudSetup'),

  // --- From this script to Basketball.ts (broadcast) ---
  hudReady: new hz.NetworkEvent<{ player: hz.Player }>('shotHudReady'),
  // This device reads the shoot button: the ball ignores its own button
  // events for this player.
  localInput: new hz.NetworkEvent<{ player: hz.Player }>('shotHudLocalInput'),
  // 4.0.0 — Button pressed (raise the ball), released (shoot at this
  // power), or released too soon (no shot).
  press: new hz.NetworkEvent<{ player: hz.Player }>('shotHudPress'),
  release: new hz.NetworkEvent<{ player: hz.Player; power: number; heldMs: number }>('shotHudRelease'),
  cancel: new hz.NetworkEvent<{ player: hz.Player; heldMs: number }>('shotHudCancel'),
};

// 4.1.0 — Signal object codes (its height above SIGNAL_Y). Same as in
// Basketball.ts.
const SIGNAL_Y = 5000;
// 4.5.0 — Height this gizmo is moved to, to echo a press. Same as in
// Basketball.ts.
const ECHO_Y = 6000;
const SIG_IDLE = 0;
const SIG_CHARGING = 1;
const SIG_SHOT = 2;
const SIG_CANCEL = 3;
const SIG_MISS = 4;
const SIG_BUCKET = 5;
const SIG_SWISH = 6;

// 5.2.0 — Card text. One is picked at random each time, never the same as
// the last one from that list. {name} = the player's name, {n} = how many in
// a row. Edit freely; keep lines short so the card stays compact.
const CARD_TEXT: { [key: string]: string[] } = {
  // Titles
  titleSwish: ['Swish!', 'Nothing but net!', 'Clean!', 'Splash!'],
  titleBucket: ['Bucket!', 'Count it!', 'Got it!', 'In!'],
  titleClose: ['So close', 'Rimmed out', 'Almost', 'Just off'],
  titleMiss: ['Miss', 'No good', 'Off target', 'Not this time'],

  // Made: second line
  streak: ['{n} in a row, {name}', '{name} is heating up', '{n} straight. Keep going, {name}', 'On fire, {name}'],
  perfect: ['Perfect release, {name}', 'Textbook, {name}', 'Pure, {name}', "Couldn't be cleaner, {name}"],
  good: ['Nice job, {name}', 'Nice touch, {name}', 'Smooth, {name}', 'There it is, {name}'],
  madeShort: ['A bit short, still counts, {name}', 'Lucky roll, {name}', 'Not pretty, still counts, {name}'],
  madeLong: ['A bit long, still counts, {name}', 'Lucky bounce, {name}', 'Not pretty, still counts, {name}'],
  trick: ['Trick shot, {name}!', "Didn't even look, {name}", 'Show off, {name}'],

  // Missed: second line
  missShort: ['Hold it a little longer', 'Needs a bit more power', 'Just short, give it more'],
  missLong: ['Let go a touch sooner', 'Too much on that one', 'Ease off the power a little'],
  missUnlucky: ['Good release, unlucky bounce', 'Right timing, wrong bounce', 'That one deserved to go in'],
  missNoHoop: ['Aim for the red square', 'Line up the square first', 'Find the square, then shoot'],
};

// 5.5.0 — A server "charging" this soon after a press seen on the device is
// for that press, so it doesn't restart the bar.
const LOCAL_PRESS_WINDOW_MS = 3000;
// 6.0.0 — Wait at most this long (ms) for the ball's shot details before
// showing the card without them.
const INFO_WAIT_MS = 2500;
// 5.5.1 — Ignore device presses this soon after the HUD arrives (the grab).
const GRAB_GRACE_MS = 400;
// 5.5.1 — Drop a locally started bar if the ball hasn't confirmed the press
// within this long.
const CONFIRM_MS = 2500;

// Same as MIN_HOLD_MS in Basketball.ts.
const MIN_HOLD_MS = 200;
// Give up waiting for the ball's result after this long (ms).
const RESULT_WAIT_MS = 6000;
// Same as in Basketball.ts.
const MIN_ENTRY_DEG = 35;
const MAX_SHOT_PITCH = 80;
// Height of the held ball above the player's feet, for the green mark (m).
const BALL_HEIGHT = 1.2;
// How often (ms) to check whether the crosshair is on a hoop.
const AIM_CHECK_MS = 100;
// Width of the power % label beside the bar (UI px).
const PCT_WIDTH = 60;

type Setup = {
  hoops: hz.Vec3[];
  steadyHoops: hz.Vec3[];
  steady: boolean;
  seconds: number;
  minSpeed: number;
  maxSpeed: number;
  pitch: number;
  gravity: number;
  assistAngle: number;
  squares: hz.Vec3[];
  objects: hz.Vec3[];
  ballHeight: number;
};

type Phase = 'idle' | 'swinging' | 'frozen' | 'card';

class ShotHUD extends UIComponent<typeof ShotHUD> {
  // Sizes are in UI pixels. Colours are #RRGGBB, or #RRGGBBAA where the last
  // two digits are transparency (00 clear, 80 half, FF solid).
  static propsDefinition = {
    // --- Input ---
    // Read the shoot button on this device. Leave unticked: taking over the
    // button makes the player drop the ball.
    localInput: { type: hz.PropTypes.Boolean, default: false },
    // The hidden signal object (same as the ball's shotSignal).
    signal: { type: hz.PropTypes.Entity },
    // 5.5.0 — Experiment: listen for the ball's shoot button on this device
    // (needs `ball`). Untick to go back to the server-driven start.
    listenLocally: { type: hz.PropTypes.Boolean, default: true },
    ball: { type: hz.PropTypes.Entity },

    // --- Position ---
    bottomOffset: { type: hz.PropTypes.Number, default: 170 },
    // Gap between the card and the meter.
    infoGap: { type: hz.PropTypes.Number, default: 14 },

    // --- Look (5.1.0) ---
    // Colours are #RRGGBB, or #RRGGBBAA where the last two digits are
    // transparency (00 clear, 80 half, FF solid).
    panelColor: { type: hz.PropTypes.String, default: '#141028CC' },
    edgeColor: { type: hz.PropTypes.String, default: '#FF5CB266' },
    textColor: { type: hz.PropTypes.String, default: '#F3EEFF' },
    softTextColor: { type: hz.PropTypes.String, default: '#F3EEFFA8' },
    chargeColor: { type: hz.PropTypes.String, default: '#A98BFF' },
    makeColor: { type: hz.PropTypes.String, default: '#5CF2E3' },
    missedColor: { type: hz.PropTypes.String, default: '#FF5CB2' },
    barTrackColor: { type: hz.PropTypes.String, default: '#F3EEFF1F' },
    zoneTint: { type: hz.PropTypes.String, default: '#5CF2E347' },
    tickColor: { type: hz.PropTypes.String, default: '#F3EEFF59' },
    // Roboto-Mono, Roboto, Kallisto, Optimistic or Bangers.
    font: { type: hz.PropTypes.String, default: 'Roboto-Mono' },
    // 100 (thin) to 900 (black). 400 is regular, 500 medium.
    titleWeight: { type: hz.PropTypes.String, default: '500' },
    lineWeight: { type: hz.PropTypes.String, default: '400' },
    titleSize: { type: hz.PropTypes.Number, default: 26 },
    lineSize: { type: hz.PropTypes.Number, default: 14 },
    pctSize: { type: hz.PropTypes.Number, default: 15 },

    // --- Meter ---
    barWidth: { type: hz.PropTypes.Number, default: 230 },
    barHeight: { type: hz.PropTypes.Number, default: 6 },
    // The perfect zone: this much power either side of the target (0.05 = 5%).
    perfectRange: { type: hz.PropTypes.Number, default: 0.05 },
    meterOpacity: { type: hz.PropTypes.Number, default: 1 },
    // The target line.
    targetOpacity: { type: hz.PropTypes.Number, default: 1 },
    meterFps: { type: hz.PropTypes.Number, default: 30 },

    // --- Target (crosshair) ---
    squareWidth: { type: hz.PropTypes.Number, default: 0.6 },
    squareHeight: { type: hz.PropTypes.Number, default: 0.45 },
    aimMargin: { type: hz.PropTypes.Number, default: 0.1 },
    sightAngle: { type: hz.PropTypes.Number, default: 25 },
    logAim: { type: hz.PropTypes.Boolean, default: false },
    showInputMode: { type: hz.PropTypes.Boolean, default: false },

    // --- Card ---
    showResult: { type: hz.PropTypes.Boolean, default: true },
    // 6.0.0 — Show the debug line (meter fps, bar at release).
    showDebug: { type: hz.PropTypes.Boolean, default: true },
    cardOpacity: { type: hz.PropTypes.Number, default: 1 },

    // --- Timing (milliseconds) ---
    // The frozen bar stays up at least this long before the card replaces it.
    meterAfterShotMs: { type: hz.PropTypes.Number, default: 600 },
    // How long the card stays up.
    infoShowMs: { type: hz.PropTypes.Number, default: 2500 },
  };

  // Plain bindings only (no animations).
  private meterOn = new Binding<number>(0);
  private fillWidth = new Binding<number>(0);
  private fillTint = new Binding<string>('#FFFFFF');
  private zoneLeft = new Binding<number>(0);
  private zoneWidth = new Binding<number>(0);
  private markLeft = new Binding<number>(0);
  private markShown = new Binding<number>(0);
  private pctText = new Binding<string>('');
  private cardShown = new Binding<number>(0);
  private cardTitle = new Binding<string>('');
  // 6.0.0 — Shot info card.
  private infoRow1 = new Binding<string>('');
  private infoRow2 = new Binding<string>('');
  private infoDebug = new Binding<string>('');
  private infoDebugShown = new Binding<'flex' | 'none'>('flex');
  private drawCount = 0;
  private frameCount = 0; // 6.1.0
  private screenFps = 0;
  private barAtRelease = -1;
  private measuredFps = 0;
  private shotSeq = -1;
  private cardPending = false;
  private cardWaitStart = 0;
  private cardTitleColor = new Binding<string>('#FFFFFF');
  private cardLine = new Binding<string>('');
  private cardLineColor = new Binding<string>('#FFFFFF');
  // 4.4.0 — Numbers beside the verdict.
  private cardDetail = new Binding<string>('');
  // 4.0.1 — Input-mode line (showInputMode).
  private cardDiag = new Binding<string>('');
  private cardDiagShown = new Binding<'flex' | 'none'>('none');
  private inputModeText = '';
  private localPresses = 0;
  // 5.0.0 — Makes in a row, per player id.
  private streaks = new Map<number, number>();
  // 5.2.0 — Last variant shown from each CARD_TEXT list.
  private lastPicked = new Map<string, number>();

  private owner: hz.Player | undefined = undefined;
  private setupData: Setup | undefined = undefined;
  private input: hz.PlayerInput | undefined = undefined;
  // True once this device has taken over the button (server bar ignored).
  private localMode = false;
  // 4.1.0 — Last state read from the signal object.
  private sigSeq = -1;
  // 5.5.0 — When this device last saw the button go down, and the press
  // number already echoed.
  private localPressAt = 0;
  private echoedSeq = -1;
  // 5.5.1
  private startedAt = 0;
  private confirmTimer: number | undefined = undefined;
  private sigCode = -1;

  private phase: Phase = 'idle';
  private swingStart = 0;
  private swingSeconds = 1.2;
  private shownValue = 0;
  private sweet = -1; // target power for the zone, or -1
  private shot: { power: number; sweet: number; at: number } | undefined = undefined;
  private timer: number | undefined = undefined;

  private lastFillPx = -1;
  private lastInZone: boolean | undefined = undefined;
  private lastMarkPx = -2;
  private frameAcc = 0;
  private aimAcc = 0;

  private cameraOk: boolean | undefined = undefined;
  private nearestOff = 'n/a'; // 4.2.0 — for logAim
  private aimLogCount = 0;

  // ------------------------------------------------------------ Sizes

  private get barW(): number {
    return Math.max(40, this.props.barWidth);
  }
  private get barH(): number {
    return Math.max(4, this.props.barHeight);
  }
  // 4.5.1 — The name of the player this HUD belongs to.
  private playerName(): string {
    return this.owner ? this.owner.name.get() : 'player';
  }

  private clamp01(n: number): number {
    return Math.max(0, Math.min(1, n));
  }

  // ------------------------------------------------------------ Layout

  initializeUI(): UINode {
    const p = this.props;
    const font = p.font as any;
    const titleWeight = p.titleWeight as any;
    const lineWeight = p.lineWeight as any;
    const H = this.barH;
    const W = this.barW;
    const ticks: UINode[] = [];
    for (let k = 0; k <= 4; k++) {
      ticks.push(
        View({
          style: {
            position: 'absolute',
            left: Math.min(Math.round((W * k) / 4), W - 1),
            top: H + 4,
            width: 1,
            height: 4,
            backgroundColor: p.tickColor,
          },
        })
      );
    }
    return View({
      style: {
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: p.bottomOffset,
      },
      children: [
        // 6.0.0 — Shot info card
        View({
          style: {
            opacity: this.cardShown,
            backgroundColor: p.panelColor,
            borderWidth: 1,
            borderColor: p.edgeColor,
            borderRadius: 6,
            paddingTop: 12,
            paddingBottom: 12,
            paddingLeft: 18,
            paddingRight: 18,
            marginBottom: Math.max(0, p.infoGap),
          },
          children: [
            Text({
              text: this.infoRow1,
              style: { color: p.textColor, fontFamily: font, fontWeight: lineWeight, fontSize: Math.max(8, p.lineSize + 2) },
            }),
            Text({
              text: this.infoRow2,
              style: { color: p.textColor, fontFamily: font, fontWeight: lineWeight, fontSize: Math.max(8, p.lineSize + 2), marginTop: 4 },
            }),
            Text({
              text: this.infoDebug,
              style: {
                display: this.infoDebugShown,
                color: p.softTextColor,
                fontFamily: font,
                fontWeight: lineWeight,
                fontSize: Math.max(8, p.lineSize - 2),
                marginTop: 8,
              },
            }),
          ],
        }),
        // Meter
        View({
          style: {
            opacity: this.meterOn,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: p.panelColor,
            borderWidth: 1,
            borderColor: p.edgeColor,
            borderRadius: 6,
            paddingTop: 16,
            paddingBottom: 18,
            paddingLeft: 18,
            paddingRight: 16,
          },
          children: [
            View({
              style: { width: W, height: H },
              children: [
                View({
                  style: {
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: W,
                    height: H,
                    borderRadius: 1,
                    backgroundColor: p.barTrackColor,
                  },
                }),
                View({
                  style: {
                    position: 'absolute',
                    top: 0,
                    left: this.zoneLeft,
                    width: this.zoneWidth,
                    height: H,
                    backgroundColor: p.zoneTint,
                    opacity: this.markShown,
                  },
                }),
                View({
                  style: {
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    height: H,
                    width: this.fillWidth,
                    borderRadius: 1,
                    backgroundColor: this.fillTint,
                  },
                }),
                ...ticks,
                // Target line through the bar
                View({
                  style: {
                    position: 'absolute',
                    left: this.markLeft,
                    top: -7,
                    width: 2,
                    height: H + 14,
                    marginLeft: -1,
                    backgroundColor: p.makeColor,
                    opacity: this.markShown,
                  },
                }),
              ],
            }),
            Text({
              text: this.pctText,
              style: {
                width: 46,
                marginLeft: 12,
                color: p.textColor,
                fontFamily: font,
                fontWeight: titleWeight,
                fontSize: Math.max(8, p.pctSize),
                textAlign: 'right',
              },
            }),
          ],
        }),
      ],
    });
  }

  // ------------------------------------------------------------ Start

  start() {
    const owner = this.entity.owner.get();
    const mine = owner.id !== this.world.getServerPlayer().id;

    this.resetMeter();
    this.cardShown.set(0);
    this.fillTint.set(this.props.chargeColor);
    this.lastInZone = false;
    this.meterOn.set(mine ? this.clamp01(this.props.meterOpacity) : 0);

    this.connectNetworkEvent(this.entity, ShotHUDEvents.meterStart, (d) => this.onServerStart(d.seconds, d.sweet));
    this.connectNetworkEvent(this.entity, ShotHUDEvents.meterStop, (d) => this.onServerStop(d.reason));
    this.connectNetworkEvent(this.entity, ShotHUDEvents.result, (d) => {
      // 6.0.0 — Made/missed messages are no longer shown.
    });
    this.connectNetworkEvent(this.entity, ShotHUDEvents.setup, (d) => this.onSetup(d));
    this.connectNetworkEvent(this.entity, ShotHUDEvents.show, () => this.onShow());

    if (!mine) {
      console.log(`ShotHUD script v${VERSION} | on the server: hidden`);
      return;
    }
    this.owner = owner;
    this.startedAt = Date.now(); // 5.5.1
    this.connectLocalBroadcastEvent(hz.World.onUpdate, (d: { deltaTime: number }) => this.onFrame(d.deltaTime));
    this.sendNetworkBroadcastEvent(ShotHUDEvents.hudReady, { player: owner });
    // 4.1.0 — Note the signal's current state; a press already under way
    // (made before this HUD arrived) starts the bar now.
    const sig = this.readSignal();
    if (sig) {
      this.sigSeq = sig.seq;
      this.sigCode = sig.code;
      if (sig.code === SIG_CHARGING) {
        this.beginSwing(this.setupData ? this.setupData.seconds : 1.2);
        this.echo(sig.seq);
      }
    }
    this.connectInput(owner);
    this.listenOnDevice(owner); // 5.5.0
  }

  // 4.0.0 — Read the shoot button on this device.
  private connectInput(owner: hz.Player) {
    let how = 'server messages (localInput unticked)';
    if (this.props.localInput && owner.deviceType.get() !== hz.PlayerDeviceType.VR) {
      const err = this.takeButton();
      if (err === undefined) {
        this.localMode = true;
        this.sendNetworkBroadcastEvent(ShotHUDEvents.localInput, { player: owner });
        how = 'this device (instant)';
      } else {
        how = `server messages (taking over the button failed: ${err})`;
      }
    }
    console.log(`ShotHUD script v${VERSION} | running on ${owner.name.get()}'s device | shoot button read by ${how}`);
    // 4.0.1 — Show it on screen too.
    this.inputModeText = this.localMode ? 'Shoot button: this device' : `Shoot button: ${how}`;
    if (this.props.showInputMode) {
      this.cardTitle.set('');
      this.cardLine.set('');
      this.setDiag(this.inputModeText);
      this.cardShown.set(1);
      this.timer = this.async.setTimeout(() => {
        this.timer = undefined;
        if (this.phase === 'idle') this.cardShown.set(0);
      }, 4000);
    }
  }

  private setDiag(text: string) {
    this.cardDiag.set(text);
    this.cardDiagShown.set(text ? 'flex' : 'none');
  }

  // Take over the shoot button. Returns an error message, or undefined.
  private takeButton(): string | undefined {
    if (this.input) return undefined;
    try {
      const input = hz.PlayerControls.connectLocalInput(hz.PlayerInputAction.RightTrigger, SHOOT_ICON, this);
      input.registerCallback((_action: hz.PlayerInputAction, pressed: boolean) => {
        if (pressed) this.onLocalPress();
        else this.onLocalRelease();
      });
      this.input = input;
      return undefined;
    } catch (e) {
      return String(e);
    }
  }

  // Give the button back (after a shot, so grabbing works normally).
  private releaseButton() {
    if (!this.input) return;
    try {
      this.input.disconnect();
    } catch (e) {
      // already gone
    }
    this.input = undefined;
  }

  // ------------------------------------------------------------ Frame loop

  // 4.1.0 — The signal object's state: press number, code, power.
  private readSignal(): { seq: number; code: number; power: number; raw: number } | undefined {
    const e = this.props.signal;
    if (!e) return undefined;
    const p = e.position.get();
    return { seq: Math.round(p.x), code: Math.round(p.y - SIGNAL_Y), power: this.clamp01(p.z), raw: p.z };
  }

  // 4.5.0 — Tell the ball "the bar for press number seq started now", by
  // moving this gizmo to (seq, ECHO_Y, 0). The ball measures the delay.
  private echo(seq: number, z = 0) {
    try {
      this.entity.position.set(new hz.Vec3(seq, ECHO_Y, z));
    } catch (e) {
      // not allowed: the ball falls back to meterLatencyMs
    }
  }

  private pollSignal() {
    const sig = this.readSignal();
    if (!sig || (sig.seq === this.sigSeq && sig.code === this.sigCode)) return;
    const newPress = sig.seq !== this.sigSeq;
    this.sigSeq = sig.seq;
    this.sigCode = sig.code;
    const seconds = this.setupData ? this.setupData.seconds : 1.2;
    switch (sig.code) {
      case SIG_CHARGING:
        // 5.5.0 — Already started on this device's own press: keep it.
        if (this.localPressAt > 0 && Date.now() - this.localPressAt < LOCAL_PRESS_WINDOW_MS) {
          this.clearConfirm(); // 5.5.1 — the ball saw the press
          if (this.echoedSeq !== sig.seq) {
            this.echo(sig.seq, 1); // 6.1.0 — still read on this device
            this.echoedSeq = sig.seq;
          }
          break;
        }
        if (newPress || this.phase !== 'swinging') {
          this.beginSwing(seconds);
          this.echo(sig.seq); // 4.5.0
          this.echoedSeq = sig.seq;
        }
        break;
      case SIG_SHOT:
        this.freeze(sig.power); // the power the shot really used
        break;
      case SIG_CANCEL:
        if (this.phase === 'swinging') {
          this.phase = 'idle';
          this.resetMeter();
        }
        break;
      case SIG_MISS:
      case SIG_BUCKET:
      case SIG_SWISH:
        // 6.0.0 — No made/missed card any more; the info card shows instead.
        break;
    }
  }

  private onFrame(dt: number) {
    this.pollSignal(); // 4.1.0
    this.aimAcc += dt * 1000;
    if (this.aimAcc >= AIM_CHECK_MS) {
      this.aimAcc = 0;
      if (this.phase === 'idle' || this.phase === 'swinging') this.updateAimMark();
    }
    if (this.cardPending) this.tryShowInfoCard(); // 6.0.0
    if (this.phase !== 'swinging') return;
    this.frameCount++; // 6.1.0 — screen frames while swinging
    const fps = Math.max(5, this.props.meterFps);
    if (fps < 60) {
      // 6.1.0 — Keep the remainder so frames aren't dropped by rounding.
      this.frameAcc += dt;
      if (this.frameAcc < 1 / fps) return;
      this.frameAcc = Math.min(this.frameAcc - 1 / fps, 1 / fps);
    }
    this.drawCount++; // 6.0.0
    this.drawValue(this.swingValue(Date.now()));
  }

  // Same formula as swingCharge() in Basketball.ts: 0 to 1, back to 0...
  private swingValue(now: number): number {
    const T = Math.max(0.1, this.swingSeconds);
    const t = Math.max(0, now - this.swingStart) / 1000;
    const cycle = (t / T) % 2;
    return cycle <= 1 ? cycle : 2 - cycle;
  }

  private drawValue(value: number) {
    this.shownValue = this.clamp01(value);
    const px = Math.round(this.shownValue * this.barW);
    if (px !== this.lastFillPx) {
      this.lastFillPx = px;
      this.fillWidth.set(px);
    }
    const inZone =
      this.sweet >= 0 && Math.abs(this.shownValue - this.sweet) <= Math.max(0, this.props.perfectRange);
    if (inZone !== this.lastInZone) {
      this.lastInZone = inZone;
      this.fillTint.set(inZone ? this.props.makeColor : this.props.chargeColor);
    }
  }

  // ------------------------------------------------------------ Local input

  // 5.5.0 — Listen for the ball's shoot button on this device, without
  // taking it over.
  private listenOnDevice(owner: hz.Player) {
    const ball = this.props.ball;
    if (!this.props.listenLocally || !ball || owner.deviceType.get() === hz.PlayerDeviceType.VR) return;
    this.connectCodeBlockEvent(ball, hz.CodeBlockEvents.OnIndexTriggerDown, (p: hz.Player) => {
      if (p.id === owner.id) this.onDevicePress();
    });
    this.connectCodeBlockEvent(ball, hz.CodeBlockEvents.OnIndexTriggerUp, (p: hz.Player) => {
      if (p.id === owner.id) this.onDeviceRelease();
    });
    console.log('[ShotHUD] listening for the shoot button on this device');
  }

  private onDevicePress() {
    // 5.5.1 — Ignore the click or tap that grabbed the ball, and presses
    // while this player isn't holding it.
    if (Date.now() - this.startedAt < GRAB_GRACE_MS) return;
    try {
      const ball = this.props.ball;
      if (ball && this.owner && ball.owner.get().id !== this.owner.id) return;
    } catch (e) {
      // can't tell: carry on
    }
    // If the ball doesn't confirm this press soon, drop the bar.
    this.clearConfirm();
    this.confirmTimer = this.async.setTimeout(() => {
      this.confirmTimer = undefined;
      if (this.phase === 'swinging') {
        this.phase = 'idle';
        this.resetMeter();
        this.localPressAt = 0;
      }
    }, CONFIRM_MS);
    this.localPresses++;
    this.localPressAt = Date.now();
    this.beginSwing(this.setupData ? this.setupData.seconds : 1.2);
    // Echo now, for the press the ball is about to see (its next number), so
    // the ball measures almost no delay and takes none off the shot.
    const next = (this.sigSeq + 1) % 1000;
    this.echo(next, 1); // 6.1.0 — z = 1: this device reads the button
    this.echoedSeq = next;
  }

  private onDeviceRelease() {
    if (this.phase !== 'swinging') return;
    const heldMs = Date.now() - this.swingStart;
    if (heldMs < MIN_HOLD_MS) {
      this.phase = 'idle';
      this.resetMeter();
      return;
    }
    // Freeze where it is now, and tell the ball this exact value (6.1.0).
    const value = this.swingValue(Date.now());
    this.freeze(value);
    try {
      this.entity.position.set(new hz.Vec3(this.echoedSeq, ECHO_Y + 1, value));
    } catch (e) {
      // the ball falls back to its own estimate
    }
  }

  private clearConfirm() {
    if (this.confirmTimer !== undefined) {
      this.async.clearTimeout(this.confirmTimer);
      this.confirmTimer = undefined;
    }
  }

  private onLocalPress() {
    if (!this.owner) return;
    this.localPresses++;
    this.beginSwing(this.setupData ? this.setupData.seconds : 1.2);
    this.sendNetworkBroadcastEvent(ShotHUDEvents.press, { player: this.owner });
  }

  private onLocalRelease() {
    if (!this.owner || this.phase !== 'swinging') return;
    const now = Date.now();
    const heldMs = now - this.swingStart;
    if (heldMs < MIN_HOLD_MS) {
      this.phase = 'idle';
      this.resetMeter();
      this.sendNetworkBroadcastEvent(ShotHUDEvents.cancel, { player: this.owner, heldMs });
      return;
    }
    const power = this.swingValue(now);
    this.freeze(power);
    this.sendNetworkBroadcastEvent(ShotHUDEvents.release, { player: this.owner, power, heldMs });
    // The ball has left the hand: hand the button back so grabbing works.
    this.releaseButton();
  }

  // ------------------------------------------------------------ Server bar (fallback)

  private onServerStart(seconds: number, sweet: number) {
    if (this.localMode || this.props.signal) return; // this device reads the button itself
    if (!this.setupData) this.setMark(sweet);
    this.beginSwing(seconds);
  }

  private onServerStop(reason: string) {
    if (this.localMode || this.props.signal || this.phase !== 'swinging') return;
    if (reason !== 'shot') {
      this.phase = 'idle';
      this.resetMeter();
      return;
    }
    this.freeze(this.swingValue(Date.now()));
  }

  // ------------------------------------------------------------ Meter

  private beginSwing(seconds: number) {
    this.clearTimer();
    this.cardShown.set(0);
    this.shot = undefined;
    this.pctText.set('');
    this.meterOn.set(this.clamp01(this.props.meterOpacity));
    this.swingSeconds = seconds;
    this.swingStart = Date.now();
    this.frameAcc = 1;
    this.phase = 'swinging';
    this.drawCount = 0; // 6.0.0
    this.frameCount = 0;
    this.barAtRelease = -1;
    this.cardPending = false;
    this.drawValue(0);
  }

  private freeze(power: number) {
    // 6.0.0 — Record the release the first time (local press or signal).
    const wasSwinging = this.phase === 'swinging';
    const now = Date.now();
    if (wasSwinging) {
      this.barAtRelease = this.swingValue(now);
      const secs = (now - this.swingStart) / 1000;
      this.measuredFps = secs > 0 ? this.drawCount / secs : 0;
      this.screenFps = secs > 0 ? this.frameCount / secs : 0;
      this.shotSeq = this.echoedSeq >= 0 ? this.echoedSeq : this.sigSeq;
    }
    this.drawValue(power);
    this.phase = 'frozen';
    this.shot = { power: this.shownValue, sweet: this.sweet, at: wasSwinging ? now : this.shot?.at ?? now };
    this.pctText.set(`${Math.round(this.shownValue * 100)}%`);
    if (!wasSwinging) return; // the ball's power, after a local freeze: just update
    this.clearTimer();
    // Show the frozen bar for a moment, then the info card once the ball's
    // shot details have arrived.
    this.timer = this.async.setTimeout(() => {
      this.timer = undefined;
      this.cardWaitStart = Date.now();
      this.cardPending = true;
    }, Math.max(0, this.props.meterAfterShotMs));
  }

  // 6.0.0 — The ball's shot details, from the signal object's scale.
  private readInfo(): { seq: number; dist: number; height: number; pitch: number } | undefined {
    const e = this.props.signal;
    if (!e) return undefined;
    const sc = e.scale.get();
    const z = Math.round(sc.z);
    const tenths = Math.floor(z / 100);
    return { seq: Math.round(sc.x) - 1, height: sc.y - 20, dist: tenths / 10, pitch: z - tenths * 100 };
  }

  private tryShowInfoCard() {
    const info = this.readInfo();
    const ready = info !== undefined && info.seq === this.shotSeq;
    if (!ready && Date.now() - this.cardWaitStart < INFO_WAIT_MS) return;
    this.cardPending = false;
    this.showInfoCard(ready ? info : undefined);
  }

  private showInfoCard(info: { dist: number; height: number; pitch: number } | undefined) {
    this.meterOn.set(0);
    if (!this.props.showResult || !this.shot) {
      this.phase = 'idle';
      return;
    }
    this.phase = 'card';
    const pad = (t: string, n: number) => (t.length >= n ? t : t + ' '.repeat(n - t.length));
    const power = `${Math.round(this.shot.power * 100)}%`;
    const angle = info ? `${info.pitch}°` : 'n/a';
    const dist = info ? `${info.dist.toFixed(1)} m` : 'n/a';
    const height = info ? `${info.height >= 0 ? '+' : ''}${info.height.toFixed(1)} m` : 'n/a';
    this.infoRow1.set(`${pad('Power', 7)}${pad(power, 8)}${pad('Angle', 7)}${angle}`);
    this.infoRow2.set(`${pad('Dist', 7)}${pad(dist, 8)}${pad('Rim', 7)}${height}`);
    const bar = this.barAtRelease >= 0 ? `${Math.round(this.barAtRelease * 100)}%` : 'n/a';
    this.infoDebug.set(
      `Meter ${Math.round(this.measuredFps)} fps (screen ${Math.round(this.screenFps)}), bar ${bar} at release`
    );
    this.infoDebugShown.set(this.props.showDebug ? 'flex' : 'none');
    this.cardShown.set(this.clamp01(this.props.cardOpacity));
    this.timer = this.async.setTimeout(() => {
      this.timer = undefined;
      this.cardShown.set(0);
      this.phase = 'idle';
    }, Math.max(0, this.props.infoShowMs));
  }

  // ------------------------------------------------------------ Result

  private onResult(r: ResultMessage) {
    // Server-driven shots: use the ball's numbers for the timing line.
    if (!this.shot) {
      this.shot = { power: this.clamp01(r.power), sweet: r.sweet, at: Date.now() };
    } else {
      this.shot.sweet = r.sweet; // 5.4.0 — the ball's target is the truth
    }
    const wait = Math.max(0, Math.max(0, this.props.meterAfterShotMs) - (Date.now() - this.shot.at));
    this.clearTimer();
    this.timer = this.async.setTimeout(() => {
      this.timer = undefined;
      this.meterOn.set(0);
      this.showCard(r);
    }, wait);
  }

  private showCard(r: ResultMessage) {
    this.phase = 'card';
    // 5.0.0 — Streak of makes for this player.
    const pid = this.owner ? this.owner.id : -1;
    const streak = r.made ? (this.streaks.get(pid) ?? 0) + 1 : 0;
    this.streaks.set(pid, streak);
    if (!this.props.showResult || !this.shot) {
      this.phase = 'idle';
      return;
    }
    const s = this.shot.sweet;
    const diff = s < 0 ? 0 : this.shot.power - s;
    const range = Math.max(0.001, this.props.perfectRange);
    const off = Math.abs(diff);
    const timing = s < 0 ? 'none' : off <= range ? 'perfect' : off <= range * 2 ? 'good' : diff < 0 ? 'short' : 'long';

    let titleKey: string;
    let lineKey: string;
    if (r.made) {
      titleKey = r.swish ? 'titleSwish' : 'titleBucket';
      if (streak >= 2) lineKey = 'streak';
      else if (timing === 'perfect') lineKey = 'perfect';
      else if (timing === 'good') lineKey = 'good';
      else if (timing === 'short') lineKey = 'madeShort';
      else if (timing === 'long') lineKey = 'madeLong';
      else lineKey = 'trick';
    } else {
      titleKey = timing === 'perfect' || timing === 'good' ? 'titleClose' : 'titleMiss';
      if (timing === 'short') lineKey = 'missShort';
      else if (timing === 'long') lineKey = 'missLong';
      else if (timing === 'none') lineKey = 'missNoHoop';
      else lineKey = 'missUnlucky';
    }
    const title = this.pick(titleKey, streak);
    const line = this.pick(lineKey, streak);
    this.cardTitle.set(title);
    this.cardTitleColor.set(r.made ? this.props.makeColor : this.props.missedColor);
    this.cardLine.set(line);

    if (this.props.showInputMode) {
      this.setDiag(
        this.localPresses > 0
          ? `Press seen on this device (${this.localPresses})`
          : `Press not seen on this device. ${this.inputModeText}`
      );
    } else {
      this.setDiag('');
    }
    this.cardShown.set(this.clamp01(this.props.cardOpacity));
    this.timer = this.async.setTimeout(() => {
      this.timer = undefined;
      this.cardShown.set(0);
      this.phase = 'idle';
    }, Math.max(0, this.props.infoShowMs));
  }

  // 5.2.0 — A random line from CARD_TEXT[key], not the same as last time,
  // with {name} and {n} filled in.
  private pick(key: string, streak: number): string {
    const list = CARD_TEXT[key] ?? [''];
    let i = Math.floor(Math.random() * list.length);
    const last = this.lastPicked.get(key);
    if (list.length > 1 && i === last) i = (i + 1) % list.length;
    this.lastPicked.set(key, i);
    return list[i].replace(/\{name\}/g, this.playerName()).replace(/\{n\}/g, this.countWord(streak));
  }

  // 5.0.0 — "Three", "Four"... for the streak line.
  private countWord(n: number): string {
    const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
    return n < words.length ? words[n] : String(n);
  }

  // 5.0.0 — Carry the streaks across the hand-over of this gizmo (player to
  // server to the next player), as pairs of player id and streak.
  transferOwnership(_old: hz.Player, _next: hz.Player): hz.SerializableState {
    const pairs: number[] = [];
    this.streaks.forEach((n, id) => pairs.push(id, n));
    return { streaks: pairs };
  }

  receiveOwnership(state: hz.SerializableState | null, _old: hz.Player, _next: hz.Player) {
    const pairs = (state as { streaks?: number[] } | null)?.streaks;
    if (!Array.isArray(pairs)) return;
    for (let i = 0; i + 1 < pairs.length; i += 2) this.streaks.set(pairs[i], pairs[i + 1]);
  }

  // Grabbed again while this HUD is still theirs: fresh meter.
  private onShow() {
    this.clearTimer();
    this.cardShown.set(0);
    this.phase = 'idle';
    this.shot = undefined;
    this.resetMeter();
    this.lastMarkPx = -2;
    this.meterOn.set(this.clamp01(this.props.meterOpacity));
    if (this.localMode) this.takeButton(); // holding again: take the button back
  }

  // ------------------------------------------------------------ Helpers

  private resetMeter() {
    this.shownValue = 0;
    this.lastFillPx = 0;
    this.fillWidth.set(0);
    this.pctText.set('');
    if (this.lastInZone) {
      this.lastInZone = false;
      this.fillTint.set(this.props.chargeColor);
    }
  }

  private clearTimer() {
    if (this.timer !== undefined) {
      this.async.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  // Place the target line and perfect zone (sweet < 0 hides them).
  private setMark(sweet: number) {
    this.sweet = sweet;
    const px = sweet < 0 ? -1 : Math.round(this.clamp01(sweet) * this.barW);
    if (px === this.lastMarkPx) return;
    this.lastMarkPx = px;
    if (px < 0) {
      this.markShown.set(0);
      return;
    }
    const line = px; // the target line is centred on the target
    const half = Math.round(Math.max(0, this.props.perfectRange) * this.barW);
    const zl = Math.max(0, px - half);
    const zr = Math.min(this.barW, px + half);
    this.markLeft.set(line);
    this.zoneLeft.set(zl);
    this.zoneWidth.set(Math.max(0, zr - zl));
    this.markShown.set(this.clamp01(this.props.targetOpacity));
  }

  // ------------------------------------------------------------ Green mark

  private onSetup(d: SetupMessage) {
    const toVecs = (xyz: number[]) => {
      const out: hz.Vec3[] = [];
      for (let i = 0; i + 2 < xyz.length; i += 3) {
        out.push(new hz.Vec3(xyz[i], xyz[i + 1], xyz[i + 2]));
      }
      return out;
    };
    this.setupData = {
      hoops: toVecs(d.hoops),
      steadyHoops: toVecs(d.steadyHoops),
      steady: d.steady,
      seconds: d.seconds,
      minSpeed: d.minSpeed,
      maxSpeed: d.maxSpeed,
      pitch: d.pitch,
      gravity: d.gravity,
      assistAngle: d.assistAngle,
      squares: toVecs(d.squares ?? []),
      objects: toVecs(d.objects ?? []),
      ballHeight: d.ballHeight !== undefined && d.ballHeight > 0 ? d.ballHeight : BALL_HEIGHT,
    };
    if (this.props.logAim) {
      console.log(`[ShotHUD] setup received: ${this.setupData.hoops.length} hoop(s)`);
    }
  }

  private updateAimMark() {
    const s = this.setupData;
    if (!s || !this.owner) return;
    const hoop = this.hoopUnderCrosshair(s);
    const sweet = hoop ? this.sweetFor(s, hoop) : -1;
    if (this.props.logAim && ++this.aimLogCount % 20 === 0) {
      console.log(
        `[ShotHUD] aim: camera ${this.cameraOk ? 'ok' : 'NOT readable (using head)'} | ` +
        `crosshair ${this.nearestOff} from the nearest square | mark ${sweet >= 0 ? Math.round(sweet * 100) + '%' : 'off'}`
      );
    }
    this.setMark(sweet);
  }

  private hoopUnderCrosshair(s: Setup): hz.Vec3 | undefined {
    let eye: hz.Vec3;
    let dir: hz.Vec3;
    try {
      eye = LocalCamera.position.get();
      dir = LocalCamera.forward.get().normalize();
      this.cameraOk = true;
    } catch (e) {
      this.cameraOk = false;
      const head = this.owner!.head;
      eye = head.position.get();
      dir = head.forward.get().normalize();
    }
    // 4.2.0 — Is the crosshair on a hoop's red square? Where the view line
    // passes the square's centre, measure how far off it is sideways and
    // up/down, and compare with the square's half-size (plus aimMargin).
    const hoops = s.steady ? s.steadyHoops : s.hoops;
    const halfW = Math.max(0.05, this.props.squareWidth) / 2 + Math.max(0, this.props.aimMargin);
    const halfH = Math.max(0.05, this.props.squareHeight) / 2 + Math.max(0, this.props.aimMargin);
    let best: hz.Vec3 | undefined = undefined;
    let bestScore = 999;
    for (let i = 0; i < hoops.length; i++) {
      const centre = s.squares[i] ?? hoops[i];
      const v = centre.sub(eye);
      const along = v.dot(dir);
      if (along <= 0.1) continue; // behind the camera
      const off = eye.add(dir.mul(along)).sub(centre);
      const side = Math.sqrt(off.x * off.x + off.z * off.z);
      const up = Math.abs(off.y);
      const score = Math.max(side / halfW, up / halfH); // 1 or less = on the square
      if (score < bestScore) {
        bestScore = score;
        best = hoops[i];
        this.nearestOff = `${side.toFixed(2)} m sideways, ${up.toFixed(2)} m up/down`;
      }
    }
    return bestScore <= 1 ? best : undefined;
  }

  // 4.3.0 — The power for the hoop most in view, if one is within
  // sightAngle (its Hoop object, rim or red square), or -1.
  private sweetInSight(): number {
    const s = this.setupData;
    if (!s || !this.owner) return -1;
    let eye: hz.Vec3;
    let dir: hz.Vec3;
    try {
      eye = LocalCamera.position.get();
      dir = LocalCamera.forward.get().normalize();
    } catch (e) {
      eye = this.owner.head.position.get();
      dir = this.owner.head.forward.get().normalize();
    }
    const hoops = s.steady ? s.steadyHoops : s.hoops;
    const angleTo = (p: hz.Vec3 | undefined) => {
      if (!p) return 999;
      const v = p.sub(eye);
      const d = v.magnitude();
      if (d < 0.1) return 999;
      return (Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / d))) * 180) / Math.PI;
    };
    let best = -1;
    let bestAngle = Math.max(1, this.props.sightAngle);
    for (let i = 0; i < hoops.length; i++) {
      const a = Math.min(angleTo(hoops[i]), angleTo(s.squares[i]), angleTo(s.objects[i]));
      if (a <= bestAngle) {
        bestAngle = a;
        best = i;
      }
    }
    return best < 0 ? -1 : this.sweetFor(s, hoops[best]);
  }

  private sweetFor(s: Setup, hoop: hz.Vec3): number {
    const range = s.maxSpeed - s.minSpeed;
    if (!this.owner || range <= 0) return -1;
    const from = this.owner.position.get().add(new hz.Vec3(0, s.ballHeight, 0));
    const speed = this.shotToReach(from, hoop, s.pitch, s.gravity);
    if (speed === undefined) return -1;
    return this.clamp01((speed - s.minSpeed) / range);
  }

  private shotToReach(from: hz.Vec3, target: hz.Vec3, pitchDeg: number, gravity: number): number | undefined {
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance < 0.5) return undefined;
    const rise = target.y - from.y;
    const minEntry = Math.tan((MIN_ENTRY_DEG * Math.PI) / 180);
    const needed = (Math.atan((2 * rise) / distance + minEntry) * 180) / Math.PI;
    const pitch = Math.min(MAX_SHOT_PITCH, Math.max(pitchDeg, needed));
    const angle = (pitch * Math.PI) / 180;
    const cos = Math.cos(angle);
    const room = distance * Math.tan(angle) - rise;
    if (room <= 0 || cos <= 0) return undefined;
    return Math.sqrt((gravity * distance * distance) / (2 * cos * cos * room));
  }
}

UIComponent.register(ShotHUD);