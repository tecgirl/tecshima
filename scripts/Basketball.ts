/**
 * Basketball.ts
 * Version: 1.24.0
 *
 * Attach to the basketball. Script execution mode: Default.
 * Every feature is optional: leave its fields empty (or 0) to switch it off.
 *
 * Needs CourtEvents.ts in the world. With useCourtGate on, it also needs
 * ProximityGate.ts on a trigger covering the court, with the same courtId.
 * Also needs Scoreboard.ts in the world (for its messages), even if the
 * scoreboard field is left empty.
 * Also needs ShotHUD.ts in the world (for its messages), even if the
 * shotHUD field is left empty.
 *
 * Changelog
 *   1.24.0 The shot uses exactly the power the bar showed. When ShotHUD
 *          (6.1.0) reads the button on the player's device, it reports the
 *          bar's value at release by moving its gizmo, and the ball waits
 *          up to RELEASE_WAIT_MS (300) for it before launching. Before, the
 *          ball worked the power out from the hold time minus a measured
 *          delay, which was off by about 7% (bar 50%, shot 43%). The
 *          Console says "Power from the bar" or, if it didn't arrive in
 *          time, that it fell back to the old estimate.
 *   1.23.0 Shot details for ShotHUD 6.0.0: with each phone or desktop shot
 *          the ball sets the signal object's scale to the launch angle, the
 *          flat distance to the rim and the rim's height above the release
 *          point (with the press number), for the HUD's shot info card.
 *   1.22.0 Shot results match what happened.
 *          Baskets: a ball counts if it comes down into the hoop trigger
 *          within makeRadius (default 0.3 m, about the rim) of the centre,
 *          instead of 0.2 m, and up to 15 cm below the trigger's centre, so
 *          shots that drop in off the rim or slightly off-centre count (on
 *          the card and the scoreboard).
 *          Swish only if the ball touched neither the rim nor the backboard.
 *          The outcome signal carries the target power the ball actually
 *          aimed for, so ShotHUD (5.4.0) judges timing against the real
 *          shot, not its own estimate.
 *          The HUD is taken back hudStayMs after the result, not after the
 *          ball leaves the hand, so the card always gets its full time.
 *   1.21.0 Shots look like shots. Steady shots now start from just above
 *          and in front of the shooter's head (launchAboveHead, with
 *          launchHeight and launchForward), like a jump shot, instead of
 *          from the arm-out charging pose. The avatar plays Horizon's throw
 *          animation as the ball leaves (throwAnimation), for steady shots
 *          and Horizon throws alike. The launch height goes to ShotHUD
 *          (5.3.0), so the green target matches the new start point.
 *   1.20.0 Measures the meter's delay on every press instead of guessing it
 *          (meterLatencyMs was 150 ms; on a phone it's more like 700 ms, so
 *          a release in the green came out at a few percent). ShotHUD 4.5.0
 *          moves its gizmo the moment its bar starts; the ball times that
 *          and takes it off the hold time, so the shot uses the power the
 *          bar showed. meterLatencyMs is only used until the first
 *          measurement. The shot log shows the delay used.
 *   1.19.0 Optional hoop1Object / hoop2Object fields: the Hoop objects
 *          (Hoop 1, Hoop 2). Their positions go to ShotHUD 4.3.0, which
 *          uses them, with the rim and the red square, to decide whether a
 *          hoop was in sight for the result card.
 *   1.18.0 Sends ShotHUD the centre of each backboard's red square, for
 *          the green mark (ShotHUD 4.2.0). Optional new fields hoop1Square
 *          and hoop2Square: an empty object placed at the centre of each
 *          red square. Without them, the centre is taken as squareRaise
 *          (default 0.4 m) above each hoop trigger.
 *   1.17.0 Fast signal to ShotHUD.ts 4.1.0. New shotSignal field: an empty
 *          object (no script) that the ball moves far above the world to
 *          say "charging", "shot at this power", "cancelled" and the
 *          outcome. Object movement reaches the player's device almost at
 *          once; the network messages used before took 2 to 3 seconds. Set
 *          the same object as ShotHUD's signal field.
 *   1.16.0 Works with ShotHUD.ts 4.0.0, which reads the shoot button on the
 *          player's device. For those players the ball ignores its own
 *          shoot button events and takes press / release from the HUD
 *          instead. The release carries the exact power the bar showed,
 *          and the shot uses it, so the bar and the shot always match.
 *          Shot outcome: after a phone or desktop shot the ball watches for
 *          a basket (made, points, swish if it didn't touch the rim) or a
 *          miss (the ball hits the court, is caught, falls in the water, or
 *          4 s pass), then tells the HUD for its result card. The HUD is
 *          taken back hudStayMs after the outcome (default now 3000),
 *          instead of after the ball leaves the hand.
 *   1.15.0 Works with ShotHUD.ts 3.0.0. After every phone or desktop shot,
 *          the ball tells the shooter's HUD the power it actually used and
 *          the power that reaches the hoop it aimed at, for the result card
 *          (PERFECT / GOOD / SHORT / LONG). This is sent whether or not
 *          showShotInfo is ticked; showShotInfo now only adds the small
 *          debug line under the card.
 *   1.14.0 New hudStayMs field: how long (ms) the shot UI stays up after
 *          the ball leaves the hand, before the ball takes the HUD back and
 *          everything hides. Default 3800 (enough for ShotHUD's default
 *          600 ms frozen meter plus 3000 ms of shot info). It replaces
 *          hudHideAfterMs and the fixed extra time for shot info. Keep it at
 *          least ShotHUD's meterAfterShotMs + infoShowMs.
 *   1.13.0 Works with ShotHUD.ts 2.3.0. With showShotInfo ticked, the HUD
 *          stays with the shooter long enough to show the shot info after
 *          the meter hides (it used to be taken back first). Grabbing the
 *          ball again in that time gives a fresh, empty meter.
 *   1.12.0 Works with ShotHUD.ts 2.2.0, which starts the meter on the
 *          player's device. When the HUD reports it's running there, the
 *          ball sends it the hoop positions and shot settings, so it can
 *          work out the green mark without asking the server. When the HUD
 *          reports it sees the shoot button itself, the bar starts on the
 *          press, so meterLatencyMs is no longer taken off that player's
 *          hold time (the bar and the shot power then match without it).
 *   1.11.1 Fix: late button presses relaunched a ball already in flight.
 *          Presses can reach the server in a bunch (e.g. a click made while
 *          the game lagged arrives after the shot). Each one was treated as
 *          a new shot: the ball was pulled back to where it was mid-air and
 *          relaunched at a few percent power, or sent off with "no hoop in
 *          front". Now a press only counts if this player is holding the
 *          ball and no launch is under way, and a release only shoots if
 *          they still hold it. Ignored presses are logged.
 *   1.11.0 Swing meter, drawn on the shooter's device. Needs ShotHUD.ts
 *          2.0.0 set to Local execution mode.
 *          On grab, a phone or desktop player is handed the shotHUD gizmo,
 *          so the meter runs on their device instead of through the
 *          server's UI updates (Horizon allows about 2 a second for the
 *          whole world, which made the meter lag 4 to 6 seconds). The ball
 *          takes the gizmo back hudHideAfterMs after it leaves the hand.
 *          Power now swings: holding the button fills it to 100% over
 *          maxChargeSeconds, then drains it back to 0, and so on. The shot
 *          uses the power at release, the same as the bar shows. Holding
 *          too long is no longer a free full-power shot.
 *          meterLatencyMs (default 150) is taken off the hold time, since
 *          the bar starts on the player's screen a moment after the press
 *          reaches the server. Raise it if shots come out stronger than the
 *          bar showed while it was filling, lower it if weaker.
 *          ShotHUD messages are now network events (the gizmo lives on the
 *          player's device).
 *   1.10.6 The meter's green mark now targets the same hoop, and the same
 *          point on it, as the shot that follows. Before, on a phone the
 *          mark looked for a hoop in front of the body only (the shot also
 *          tries the head), and it aimed aimHeight above the hoop even for
 *          desktop throws, which aim at the trigger itself. So the mark
 *          could be missing, or slightly off, for the shot you then took.
 *          Both shot paths and the meter now share one lookup (shotTarget).
 *          Shots themselves are unchanged. Logs the mark when it's sent.
 *   1.10.5 The power meter shows while the button is held, not after the
 *          shot: the ball now sends the HUD one start and one stop instead
 *          of 20 updates a second. Needs ShotHUD.ts 1.1.0.
 *   1.10.4 The power meter is now an on-screen Custom UI (ShotHUD.ts)
 *          instead of a Text object over the ball, and it shows the shot
 *          info too (when showShotInfo is ticked) in place of pop-ups.
 *          powerMeter, meterHeight and meterFlip are replaced by shotHUD.
 *          Without shotHUD there's no meter, and shot info uses pop-ups.
 *   1.10.3 Power meter. Set powerMeter to a Text object and, while the
 *          shoot button is held, a bar over the ball fills as the shot
 *          charges. Only the shooter sees it. When a hoop is in front, a
 *          green mark shows the power that reaches it. New fields:
 *          powerMeter, meterHeight, meterFlip.
 *   1.10.2 Shot pop-ups are short: a few compact lines instead of one long
 *          sentence, so they fit on a phone screen. The console still gets
 *          the full detail.
 *   1.10.1 Shot pop-ups for testing on a phone or headset, where the console
 *          can't be seen. Tick showShotInfo and each shot (and each press
 *          too short to count) shows on the shooter's own screen: device,
 *          how long the button was held, method, speed and angle. Untick
 *          before publishing.
 *   1.10.0 Steady shots for mobile (and VR assist). Horizon's throw aims
 *          from the player's view, which works with a mouse but not with a
 *          phone's third-person camera, so phone shots went left, came up
 *          short or dropped. Phone shots now skip Horizon's throw: the
 *          server takes the ball back, puts it at the release point and
 *          launches it itself, aimed at the hoop in front, so the shot is
 *          the same on every device. PC keeps the 1.9.1 throw unless
 *          steadyShotDesktop is ticked.
 *          New fields: steadyShotMobile, steadyShotDesktop, aimAssist,
 *          aimHeight, vrAssist. VR throws heading at a hoop are nudged
 *          toward one that reaches it (vrAssist, 0 = off).
 *          The shot log now names the device, how long the button was
 *          held and which shot method was used.
 *   1.9.1  Shots no longer go straight up. Horizon's throw adds its angle on
 *          top of where the player is looking, so looking up at the hoop
 *          plus a 50° arc sent the ball nearly vertical. The script now
 *          takes the player's view angle off first (pitchFromView), and
 *          logs the angles it used. New pitchOffset for fine tuning.
 *   1.9.0  Shots fixed for mobile and desktop. Before, the script let go of
 *          the ball and then pushed it from the server, but a released ball
 *          is run by the player's own device, so the push was ignored: the
 *          ball just fell out of the hand to the side. Shots now use
 *          Horizon's own throw (throwHeldItem), which runs on the player's
 *          device, at the speed and angle the script works out.
 *          Shot assist: when facing a hoop, the power is pulled toward the
 *          power that reaches that hoop from where the player stands
 *          (shotAssist, assistAngle, gravity).
 *   1.8.0  Works with Scoreboard.ts. When the scoreboard field is set, the
 *          ball tells the scoreboard about baskets, rim hits and grabs, and
 *          the scoreboard keeps the score, clocks and buzzers. Without it,
 *          scoreText works as before.
 *   1.7.1  New soundVolume field: the loudest the court, backboard and rim
 *          sounds will play, 0 (silent) to 1 (full). The script sets those
 *          sounds' volume on every hit, so the Volume on the sound objects
 *          in the editor doesn't apply to them. The swish is unaffected and
 *          still uses its editor Volume.
 *   1.7.0  The ball now respawns ONLY when it falls in the water. Removed
 *          idle return (idleReturnSeconds) and the 1.6.0 "send home when
 *          the court empties" step, which could pull a released ball back
 *          the moment it landed if the court gate hadn't seen the player.
 *          The court gate now only puts the ball to sleep once it's at
 *          rest, and never moves it.
 *          Shooting: the script launches the ball itself instead of using
 *          Horizon's throw, so every release flies and power follows how
 *          long the button was held. Presses shorter than 0.2 s are
 *          ignored, so a stray click doesn't drop the ball. minShotSpeed
 *          default raised to 6.5 (5 can't reach rim height).
 *   1.6.0  Court gate (built on 1.5.1). The ball's constant checks (ocean
 *          respawn, idle return, dribble tracking) only run while a player
 *          is on the court or someone is holding the ball. When the court
 *          empties, the ball is sent home if it's away from its spot, and
 *          the checks stop. Grabbing the ball always wakes it up.
 *          New fields: useCourtGate, courtId.
 *   1.5.1  Shooting pose is now chosen from Horizon's own pose list in the
 *          script (SHOOT_POSE) instead of a typed-in name. The text field
 *          is replaced by a useShootPose checkbox.
 *   1.5.0  Mobile and desktop players: hold the primary action to raise the
 *          ball into a shooting pose and charge a shot, release to shoot.
 *          Secondary action dribbles. VR players are unaffected.
 *          Dribble assist now waits to see the ball fall before the bounce.
 *   1.4.0  Dribble assist: bounce the ball off the floor near your feet and
 *          it returns to the hand that released it.
 *   1.3.0  Made-shot detection with swish sound and scoring (2s and 3s).
 *          Backspin on release. Random pitch on impact sounds.
 *          Ball returns to the court after sitting still for a while.
 *          Start-up log now lists which features are on.
 *   1.2.0  Added court / backboard / rim impact sounds.
 *          Merged with BallRespawn so the ball needs only one script.
 *   1.1.0  Respawn turns itself off if resetHeight is above the respawn spot.
 *   1.0.0  Ball respawns when it drops below resetHeight.
 */
import * as hz from 'horizon/core';
import { CourtEvents } from 'CourtEvents';
import { ScoreboardEvents } from 'Scoreboard';
import { ShotHUDEvents } from 'ShotHUD';

const VERSION = '1.24.0';

// Gameplay tags the script looks for on whatever the ball hits.
const TAG_COURT = 'court';
const TAG_BACKBOARD = 'backboard';
const TAG_RIM = 'rim';

// Shortest gap between two impact sounds, in milliseconds.
const SOUND_COOLDOWN_MS = 80;
// Impact sounds are shifted up or down by up to this many semitones.
const PITCH_VARIATION_SEMITONES = 1.5;

// Shortest gap between two baskets, in milliseconds.
const SCORE_COOLDOWN_MS = 1000;
// The ball's centre must be within this distance (m) of the hoop's centre
// line when it enters the hoop trigger. Keeps out balls arriving from the side.
const MAX_OFF_CENTRE = 0.2;

// Wait this long after release before reading the throw direction.
const RELEASE_READ_DELAY_MS = 50;
// Releases slower than this (m/s, sideways speed) are drops, not throws.
const MIN_THROW_SPEED = 1;

// Dribble assist: a release counts as a dribble if the ball is heading down
// at least this fast (m/s) and more down than sideways.
const DRIBBLE_MIN_DOWN_SPEED = 1;
// Give up on a dribble if the ball hasn't come back after this long.
const DRIBBLE_TIMEOUT_MS = 2500;
// Catch the rising ball once it is within this distance (m) below the hand...
const DRIBBLE_CATCH_BELOW_HAND = 0.15;
// ...or once its upward speed (m/s) has almost run out.
const DRIBBLE_APEX_SPEED = 0.3;
// The ball must be seen falling at least this fast (m/s) before a bounce counts.
const DRIBBLE_FALLING_SPEED = 0.5;
// Dribble button: wait this long after letting go before pushing the ball down.
const DRIBBLE_PUSH_DELAY_MS = 30;

// Shoot button: the pose the avatar holds while charging a shot (mobile and
// desktop only). To change it, replace the word after "hz.AvatarGripPose."
// with another pose from the ball's Grip Pose dropdown, for example
// CarryHeavy or CarryLight. The editor lists the valid choices as you type,
// and flags a wrong one as an error.
const SHOOT_POSE: hz.AvatarGripPose = hz.AvatarGripPose.Torch;

// Shoot button: keep the shooting pose this long after the throw so the
// throw animation isn't cut short.
const POSE_CLEAR_DELAY_MS = 400;

// Shoot button: presses shorter than this are ignored (stray clicks/taps).
const MIN_HOLD_MS = 200;

// Shot assist: assisted shots come down into the hoop at least this steeply
// (degrees below level), and are never launched steeper than MAX_SHOT_PITCH.
const MIN_ENTRY_DEG = 35;
const MAX_SHOT_PITCH = 80;

// Steady shots: after taking the ball back from the player's device, wait
// this long for the server to be in charge of it before launching.
const OWNERSHIP_SETTLE_MS = 100;


// 1.17.0 — Signal object codes (its height above SIGNAL_Y). Same as in
// ShotHUD.ts.
const SIGNAL_Y = 5000;
// 1.20.0 — ShotHUD moves its gizmo to this height to echo a press.
const ECHO_Y = 6000;
// Stop waiting for the echo after this long (ms).
const ECHO_TIMEOUT_MS = 5000;
// 1.24.0 — Wait at most this long (ms) for the bar's value at release.
const RELEASE_WAIT_MS = 300;
const SIG_CHARGING = 1;
const SIG_SHOT = 2;
const SIG_CANCEL = 3;
const SIG_MISS = 4;
const SIG_BUCKET = 5;
const SIG_SWISH = 6;

// 1.16.0 — A shot that hasn't scored or landed after this long (ms) is a miss.
const OUTCOME_TIMEOUT_MS = 4000;

// Court gate: the ball only goes to sleep once it is slower than this (m/s),
// so a ball still rolling or falling toward the water is never left there.
const REST_SPEED = 0.1;

class Basketball extends hz.Component<typeof Basketball> {
  static propsDefinition = {
    // --- Court gate ---
    // Only run the ball's constant checks while a player is on the court.
    // Untick to run them all the time (no ProximityGate needed).
    useCourtGate: { type: hz.PropTypes.Boolean, default: true },
    // Must match the courtId on the court's ProximityGate.
    courtId: { type: hz.PropTypes.String, default: 'court1' },

    // --- Respawn ---
    // Optional: an empty object placed where the ball should reappear.
    // If left empty, the ball returns to where it started.
    respawnPoint: { type: hz.PropTypes.Entity },
    // World Y value. Below this, the ball counts as "in the ocean".
    resetHeight: { type: hz.PropTypes.Number, default: 0 },
    // How often to check the ball, in seconds.
    checkInterval: { type: hz.PropTypes.Number, default: 0.25 },

    // --- Impact sounds ---
    // Sound objects to play for each surface. Any left empty stay silent.
    courtSound: { type: hz.PropTypes.Entity },
    backboardSound: { type: hz.PropTypes.Entity },
    rimSound: { type: hz.PropTypes.Entity },
    // Loudest the court, backboard and rim sounds will play, 0 (silent) to
    // 1 (full). Use this instead of the Volume on those sound objects: the
    // script sets their volume on every hit, which overrides the editor value.
    soundVolume: { type: hz.PropTypes.Number, default: 0.6 },
    // Impacts slower than this (m/s) make no sound.
    minImpactSpeed: { type: hz.PropTypes.Number, default: 0.5 },
    // Impacts at or above this speed (m/s) play at full volume.
    fullVolumeSpeed: { type: hz.PropTypes.Number, default: 8 },

    // --- Scoring ---
    // A trigger zone just under each rim. Leave hoop2Trigger empty for one basket.
    hoop1Trigger: { type: hz.PropTypes.Entity },
    hoop2Trigger: { type: hz.PropTypes.Entity },
    // 1.18.0 — Optional: an empty object at the centre of each backboard's
    // red square, for the meter's green mark. Without them, the centre is
    // taken as squareRaise metres above each hoop trigger.
    hoop1Square: { type: hz.PropTypes.Entity },
    hoop2Square: { type: hz.PropTypes.Entity },
    squareRaise: { type: hz.PropTypes.Number, default: 0.4 },
    // 1.19.0 — Optional: the Hoop objects, for "hoop in sight" on the card.
    hoop1Object: { type: hz.PropTypes.Entity },
    hoop2Object: { type: hz.PropTypes.Entity },
    // Optional sound for a made shot.
    swishSound: { type: hz.PropTypes.Entity },
    // The object running Scoreboard.ts. When set, it keeps the score,
    // clocks and buzzers, and scoreText below is not used.
    scoreboard: { type: hz.PropTypes.Entity },
    // Simple text scoreboard, used only when scoreboard is empty.
    scoreText: { type: hz.PropTypes.Entity },
    // Shots released at least this far (m) from the hoop are worth 3.
    threePointDistance: { type: hz.PropTypes.Number, default: 6.75 },
    // 1.22.0 — A basket counts if the ball comes down within this distance
    // (m) of the hoop's centre line. About the rim's radius.
    makeRadius: { type: hz.PropTypes.Number, default: 0.3 },

    // --- Throw feel ---
    // Spin added when the ball is thrown. 0 = off. Raise it if you see no
    // spin; make it negative if the ball spins forwards instead of backwards.
    backspin: { type: hz.PropTypes.Number, default: 0.05 },

    // --- Dribbling ---
    // Bounce the ball off the floor and it returns to the hand that let go.
    dribbleAssist: { type: hz.PropTypes.Boolean, default: true },
    // The ball must stay within this distance (m) of the player to come back.
    dribbleRange: { type: hz.PropTypes.Number, default: 1.5 },

    // --- Mobile / desktop buttons (VR players are unaffected) ---
    // Primary action: hold to raise the ball and charge, release to shoot.
    shootButton: { type: hz.PropTypes.Boolean, default: true },
    // Switch to the shooting pose (SHOOT_POSE, near the top of this file)
    // while charging. Untick to keep the ball's normal grip pose.
    useShootPose: { type: hz.PropTypes.Boolean, default: true },
    // Shot speed (m/s) for a quick tap and for a full charge.
    minShotSpeed: { type: hz.PropTypes.Number, default: 6.5 },
    maxShotSpeed: { type: hz.PropTypes.Number, default: 11 },
    // Seconds of holding needed to reach full power.
    maxChargeSeconds: { type: hz.PropTypes.Number, default: 1.2 },
    // Optional: a Custom UI gizmo running ShotHUD.ts. Shows a power meter
    // while charging and, with showShotInfo ticked, each shot's details.
    // Each player sees only their own.
    shotHUD: { type: hz.PropTypes.Entity },
    // 1.17.0 — An empty object (no script) the ball moves to signal the
    // meter quickly. Set the same object as ShotHUD's signal field.
    shotSignal: { type: hz.PropTypes.Entity },
    // 1.14.0 — How long (ms) the shot UI stays up after the ball leaves the
    // hand. Keep it at least ShotHUD's meterAfterShotMs + infoShowMs.
    hudStayMs: { type: hz.PropTypes.Number, default: 3000 },
    // 1.11.0 — Taken off the hold time to match the bar on the player's
    // screen, which starts a moment after the press reaches the server.
    meterLatencyMs: { type: hz.PropTypes.Number, default: 150 },
    // Upward angle of the shot, in degrees.
    shotPitch: { type: hz.PropTypes.Number, default: 50 },
    // Shot assist, 0 to 1. When facing a hoop, the shot's power is pulled
    // this far toward the power that reaches it: 1 = always the right
    // power, 0 = power only from how long the button was held.
    shotAssist: { type: hz.PropTypes.Number, default: 0.75 },
    // The assist helps only if a hoop is within this many degrees of the
    // way the player faces.
    assistAngle: { type: hz.PropTypes.Number, default: 35 },
    // Your world's gravity in m/s², used by the assist (Earth is 9.81).
    gravity: { type: hz.PropTypes.Number, default: 9.81 },
    // Horizon's throw angle is measured from where the player is looking,
    // so the script subtracts the view angle to get a true arc. Untick if
    // shots come out too flat when looking up.
    pitchFromView: { type: hz.PropTypes.Boolean, default: true },
    // Degrees added to every shot's angle, for fine tuning (+ = higher).
    pitchOffset: { type: hz.PropTypes.Number, default: 0 },

    // --- Steady shots (same shot on every device) ---
    // The server launches the ball itself instead of using Horizon's throw,
    // so the camera can't pull the shot off line. On for phones; desktop
    // keeps Horizon's throw (it already works with a mouse) unless ticked.
    steadyShotMobile: { type: hz.PropTypes.Boolean, default: true },
    steadyShotDesktop: { type: hz.PropTypes.Boolean, default: false },
    // Steady shots only, 0 to 1. When a hoop is within assistAngle, the
    // shot's direction is turned this far toward it: 1 = straight at the
    // hoop, 0 = the way the player faces.
    aimAssist: { type: hz.PropTypes.Number, default: 1 },
    // Steady shots and VR assist: aim this far (m) above the hoop trigger,
    // at the middle of the rim. Raise it if shots hit the front of the
    // rim, lower it if they hit the back.
    aimHeight: { type: hz.PropTypes.Number, default: 0.15 },
    // VR, 0 to 1. A VR throw heading up at a hoop within assistAngle is
    // pulled this far toward a throw that reaches it. 0 = off.
    vrAssist: { type: hz.PropTypes.Number, default: 0.5 },

    // --- Shot look (1.21.0) ---
    // Play the avatar's throw animation as the ball leaves the hand.
    throwAnimation: { type: hz.PropTypes.Boolean, default: true },
    // Steady shots start from above and in front of the head, like a jump
    // shot. Untick to launch from wherever the ball is held.
    launchAboveHead: { type: hz.PropTypes.Boolean, default: true },
    // Metres above the head, and in front of it, the ball starts from.
    launchHeight: { type: hz.PropTypes.Number, default: 0.3 },
    launchForward: { type: hz.PropTypes.Number, default: 0.3 },

    // --- Testing ---
    // Show each shot's details as a pop-up on the shooter's screen, for
    // testing on a phone or headset where the console can't be seen.
    // Untick before publishing.
    showShotInfo: { type: hz.PropTypes.Boolean, default: false },
    // Secondary action: bounce the ball once and catch it.
    dribbleButton: { type: hz.PropTypes.Boolean, default: true },
    // Extra downward speed (m/s) given to a button dribble. 0 = a plain drop.
    dribblePush: { type: hz.PropTypes.Number, default: 3 },
  };

  private startPos: hz.Vec3 = hz.Vec3.zero;
  private startRot: hz.Quaternion = hz.Quaternion.one;

  private respawnEnabled = false;
  private isHeld = false;

  private lastSoundTime = 0;

  private scores: number[] = [0, 0];
  private lastScoreTime = 0;
  private releasePos: hz.Vec3 | undefined = undefined;

  private lastHolder: hz.Player | undefined = undefined;
  private lastHand: hz.Handedness = hz.Handedness.Right;
  private lastHolderVR = false;
  // Steady shot / VR assist: the ball has been let go and the server is
  // about to launch it.
  private launching = false;
  private launchTimer: number | undefined = undefined;
  private dribbling = false;
  private dribbleBounced = false;
  private dribbleStartTime = 0;
  private dribbleFalling = false;

  private chargingPlayer: hz.Player | undefined = undefined;
  private chargeStartTime = 0;
  private meterPlayer: hz.Player | undefined = undefined;
  // 1.11.0 — Pending hand-back of the HUD gizmo to the server.
  private hudReturnTimer: number | undefined = undefined;
  // 1.17.0 — Press number for the signal object.
  private signalSeq = 0;
  // 1.22.0 — A shot is being released (before its result is being watched).
  private shotStarting = false;
  // 1.20.0 — Measured meter delay per player (ms), and the echo watch.
  private meterDelay = new Map<number, number>();
  private echoSub: hz.EventSubscription | undefined = undefined;
  private lastDelayUsed = 0;
  // 1.24.0 — Players whose HUD reads the button on their device, and the
  // wait for the bar's value at release.
  private localBar = new Map<number, boolean>();
  private releaseSub: hz.EventSubscription | undefined = undefined;
  // 1.16.0 — The shot in the air, waiting for a basket or a miss.
  private pendingShot:
    | { player: hz.Player; power: number; sweet: number; rim: boolean; timer: number | undefined }
    | undefined = undefined;
  // 1.12.0 — Players whose HUD sees the shoot button on their device.
  private localInputPlayers = new Set<number>();

  // Court gate
  private courtActive = false;
  private loopsRunning = false;
  private tickTimer: number | undefined = undefined;
  private updateSub: hz.EventSubscription | undefined = undefined;

  preStart() {
    // 1.12.0 — The HUD on a player's device asks for the hoop positions.
    this.connectNetworkBroadcastEvent(ShotHUDEvents.hudReady, ({ player }) => this.sendHUDSetup(player));
    this.connectNetworkBroadcastEvent(ShotHUDEvents.localInput, ({ player }) => {
      if (!this.localInputPlayers.has(player.id)) {
        this.localInputPlayers.add(player.id);
        console.log(`[Basketball] ${player.name.get()}'s shoot button is read on their device`);
      }
    });
    // 1.16.0 — Shoot button from the HUD on the player's device.
    this.connectNetworkBroadcastEvent(ShotHUDEvents.press, ({ player }) => {
      this.localInputPlayers.add(player.id);
      this.onShootPressed(player, true);
    });
    this.connectNetworkBroadcastEvent(ShotHUDEvents.release, ({ player, power, heldMs }) => {
      this.localInputPlayers.add(player.id);
      this.onShootReleased(player, power, heldMs);
    });
    this.connectNetworkBroadcastEvent(ShotHUDEvents.cancel, ({ player, heldMs }) => {
      this.onShootReleased(player, undefined, heldMs);
    });
    if (this.props.useCourtGate) {
      this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, ({ courtId, active }) => {
        if (courtId === this.props.courtId) {
          this.onCourtState(active);
        }
      });
    }
  }

  start() {
    this.startPos = this.entity.position.get();
    this.startRot = this.entity.rotation.get();

    this.setUpGrabTracking();
    this.setUpButtons();
    this.setUpSounds();
    this.setUpScoring();
    this.setUpRespawn();

    const hoops =
      (this.props.hoop1Trigger ? 1 : 0) + (this.props.hoop2Trigger ? 1 : 0);
    console.log(
      `Basketball script v${VERSION} | ` +
      `court gate: ${this.props.useCourtGate ? `on (${this.props.courtId})` : 'off'} | ` +
      `ocean respawn: ${this.respawnEnabled ? 'on' : 'OFF'} | ` +
      `hoops: ${hoops} | ` +
      `scoreboard: ${this.props.scoreboard ? 'Scoreboard.ts' : this.props.scoreText ? 'text only' : 'none'} | ` +
      `sound volume: ${this.props.soundVolume} | ` +
      `backspin: ${this.props.backspin} | ` +
      `dribble assist: ${this.props.dribbleAssist ? 'on' : 'off'} | ` +
      `shoot button: ${this.props.shootButton ? 'on' : 'off'} | ` +
      `dribble button: ${this.props.dribbleButton ? 'on' : 'off'}`
    );

    if (this.props.useCourtGate) {
      // Wait for a player. Ask the gate in case someone is already there.
      this.sendNetworkBroadcastEvent(CourtEvents.requestState, {
        courtId: this.props.courtId,
      });
    } else {
      this.courtActive = true;
      this.startLoops();
    }
  }

  // ------------------------------------------------------------ Court gate

  private onCourtState(active: boolean) {
    if (active === this.courtActive) {
      return;
    }
    this.courtActive = active;
    if (active) {
      console.log('[Basketball] Player on the court: ball active');
      this.startLoops();
    }
    // Going idle is handled by the next tick, so a ball that is held,
    // dribbling or rolling home isn't cut off mid-way.
  }

  // The constant work: the respawn/idle-return check and dribble tracking.
  // Everything else in this script only runs when something happens
  // (a grab, a button, a collision, a hoop trigger), so it needs no gating.
  private startLoops() {
    if (this.loopsRunning) {
      return;
    }
    this.loopsRunning = true;

    this.tickTimer = this.async.setInterval(
      () => this.tick(),
      this.props.checkInterval * 1000
    );

    if (this.props.dribbleAssist || this.props.dribbleButton) {
      this.updateSub = this.connectLocalBroadcastEvent(hz.World.onUpdate, () => {
        if (this.dribbling) {
          this.updateDribble();
        }
      });
    }
  }

  private stopLoops() {
    if (!this.loopsRunning) {
      return;
    }
    this.loopsRunning = false;

    if (this.tickTimer !== undefined) {
      this.async.clearInterval(this.tickTimer);
      this.tickTimer = undefined;
    }
    this.updateSub?.disconnect();
    this.updateSub = undefined;
  }

  // --------------------------------------------------------- Grab tracking

  private setUpGrabTracking() {
    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnGrabStart,
      (isRightHand: boolean, player: hz.Player) => {
        // 1.16.0 — Caught before it scored or landed: a miss.
        this.finishShot(false, 0);
        this.isHeld = true;
        this.dribbling = false;
        this.cancelLaunch(); // caught before the launch: keep it in the hand
        this.lastHolder = player;
        this.lastHolderVR = this.isVR(player);
        this.lastHand = isRightHand ? hz.Handedness.Right : hz.Handedness.Left;
        if (this.props.scoreboard) {
          this.sendLocalEvent(this.props.scoreboard, ScoreboardEvents.ballGrabbed, {
            playerId: player.id,
          });
        }
        // Someone has the ball: always wake up, even off the court.
        this.startLoops();
        // 1.11.0 — Their device draws the meter.
        this.giveHUD(player);
      }
    );

    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnGrabEnd,
      (player: hz.Player) => {
        this.isHeld = false;
        // Let go while still charging a shot: drop the pose.
        this.cancelCharge();
        // 1.11.0 — Hide the meter a moment after the ball leaves the hand.
        // 1.16.0 — After a shot, that waits for the outcome instead.
        // 1.22.0 — A shot being released waits for its result instead.
        if (!this.pendingShot && !this.shotStarting) this.returnHUDLater();
        // A steady shot let go of the ball itself and has already noted
        // where it was taken from.
        if (this.launching) {
          return;
        }
        // Remember where the shot was taken from, for 2 vs 3 points.
        this.releasePos = this.entity.position.get();

        // Give the throw a moment to register, then see what kind it was.
        this.async.setTimeout(() => this.afterRelease(), RELEASE_READ_DELAY_MS);
      }
    );
  }

  private afterRelease() {
    // Picked up again already, or the dribble button has taken over.
    if (this.isHeld || this.dribbling) {
      return;
    }
    const v = this.entity.as(hz.PhysicalEntity).velocity.get();
    const flatSpeed = Math.sqrt(v.x * v.x + v.z * v.z);

    // Heading mostly downward: treat it as a dribble, not a shot.
    const isDribble =
      this.props.dribbleAssist &&
      this.lastHolder !== undefined &&
      v.y < -DRIBBLE_MIN_DOWN_SPEED &&
      flatSpeed < -v.y;
    if (isDribble) {
      this.beginDribble();
      return;
    }

    if (this.lastHolderVR && this.tryVRAssist(v, flatSpeed)) {
      return; // the assisted relaunch adds its own backspin
    }

    this.applyBackspin(v, flatSpeed);
  }

  // VR: a throw heading up at a hoop is pulled toward one that reaches it.
  // Returns true if the ball is being relaunched.
  private tryVRAssist(v: hz.Vec3, flatSpeed: number): boolean {
    const assist = Math.max(0, Math.min(1, this.props.vrAssist));
    if (assist === 0 || v.y <= 0 || flatSpeed < MIN_THROW_SPEED) {
      return false;
    }
    const pos = this.entity.position.get();
    const dir = new hz.Vec3(v.x, 0, v.z).normalize();
    const hoop = this.hoopInFront(pos, dir);
    if (!hoop) {
      return false;
    }
    const speed = v.magnitude();
    const pitch = (Math.atan2(v.y, flatSpeed) * 180) / Math.PI;

    // Work the throw out once the server has the ball, from wherever it
    // has got to by then.
    this.launch(undefined, (from) => {
      const aim = this.aimPoint(hoop);
      const ideal = this.shotToReach(from, aim, pitch);
      if (!ideal) {
        return undefined;
      }
      const toHoop = new hz.Vec3(aim.x - from.x, 0, aim.z - from.z).normalize();
      const newDir = this.blendDir(dir, toHoop, assist);
      const newSpeed = speed * (1 - assist) + ideal.speed * assist;
      const newPitch = pitch * (1 - assist) + ideal.pitch * assist;
      this.report(
        this.lastHolder,
        `VR assist: thrown ${speed.toFixed(1)} m/s at ${Math.round(pitch)}°, ` +
        `sent ${newSpeed.toFixed(1)} m/s at ${Math.round(newPitch)}° ` +
        `(hoop ${this.flatDistance(from, aim).toFixed(1)} m away)`,
        `VR assist\n${speed.toFixed(1)} → ${newSpeed.toFixed(1)} m/s · ` +
        `${Math.round(pitch)}° → ${Math.round(newPitch)}°`
      );
      return this.velocityFrom(newDir, newPitch, newSpeed);
    });
    return true;
  }

  private applyBackspin(v: hz.Vec3, flatSpeed: number) {
    if (this.props.backspin === 0 || flatSpeed < MIN_THROW_SPEED) {
      return; // off, or dropped rather than thrown
    }
    // Spin axis is level and at right angles to the direction of the throw.
    const flat = new hz.Vec3(v.x, 0, v.z);
    const axis = flat.normalize().cross(hz.Vec3.up);
    this.entity.as(hz.PhysicalEntity).applyTorque(axis.mul(this.props.backspin));
  }

  // -------------------------------------------------------- Dribble assist

  private beginDribble() {
    this.dribbling = true;
    this.dribbleFalling = false;
    this.dribbleBounced = false;
    this.dribbleStartTime = Date.now();
  }

  private updateDribble() {
    const player = this.lastHolder;
    if (!player || this.isHeld) {
      this.dribbling = false;
      return;
    }
    if (Date.now() - this.dribbleStartTime > DRIBBLE_TIMEOUT_MS) {
      this.dribbling = false; // never came back: it's a loose ball
      return;
    }

    const ballPos = this.entity.position.get();
    if (this.flatDistance(ballPos, player.position.get()) > this.props.dribbleRange) {
      this.dribbling = false; // bounced away from the player
      return;
    }

    const vy = this.entity.as(hz.PhysicalEntity).velocity.get().y;

    // Wait for the floor bounce: the ball falls, then starts moving upward.
    if (!this.dribbleBounced) {
      if (vy < -DRIBBLE_FALLING_SPEED) {
        this.dribbleFalling = true;
      } else if (this.dribbleFalling && vy > 0) {
        this.dribbleBounced = true;
      }
      return;
    }

    // On the way up: catch it at hand height, or at the top of a low bounce.
    const hand =
      this.lastHand === hz.Handedness.Right ? player.rightHand : player.leftHand;
    const handY = hand.position.get().y;
    if (ballPos.y >= handY - DRIBBLE_CATCH_BELOW_HAND || vy <= DRIBBLE_APEX_SPEED) {
      this.dribbling = false;
      this.isHeld = true;
      this.entity.as(hz.GrabbableEntity).forceHold(player, this.lastHand, true);
    }
  }

  // ------------------------------------------- Mobile / desktop buttons

  private setUpButtons() {
    if (this.props.shootButton) {
      // Primary action (index trigger): press to charge, release to shoot.
      this.connectCodeBlockEvent(
        this.entity,
        hz.CodeBlockEvents.OnIndexTriggerDown,
        (player: hz.Player) => {
          // 1.16.0 — Read on their device instead.
          if (!this.localInputPlayers.has(player.id)) this.onShootPressed(player);
        }
      );
      this.connectCodeBlockEvent(
        this.entity,
        hz.CodeBlockEvents.OnIndexTriggerUp,
        (player: hz.Player) => {
          if (!this.localInputPlayers.has(player.id)) this.onShootReleased(player);
        }
      );
    }

    if (this.props.dribbleButton) {
      // Secondary action (button 1): one bounce and catch.
      this.connectCodeBlockEvent(
        this.entity,
        hz.CodeBlockEvents.OnButton1Down,
        (player: hz.Player) => this.onDribblePressed(player)
      );
    }
  }

  private isVR(player: hz.Player): boolean {
    return player.deviceType.get() === hz.PlayerDeviceType.VR;
  }

  // fromHud: the press came from the HUD on the player's device, which
  // draws its own bar.
  private onShootPressed(player: hz.Player, fromHud = false) {
    if (this.isVR(player)) {
      return; // VR players shoot with their own arm
    }
    // 1.11.1 — Only count a press from the player actually holding the ball,
    // and not while a shot is being launched (late presses arrive in bunches).
    if (!this.isHeld || this.launching || !this.lastHolder || this.lastHolder.id !== player.id) {
      console.log(
        `[Basketball] Press ignored: ball not in ${player.name.get()}'s hand ` +
        `(held: ${this.isHeld}, launching: ${this.launching})`
      );
      return;
    }
    this.chargingPlayer = player;
    this.chargeStartTime = Date.now();

    if (this.props.useShootPose) {
      player.setAvatarGripPoseOverride(SHOOT_POSE);
    }
    this.signalSeq = (this.signalSeq + 1) % 1000;
    this.setSignal(SIG_CHARGING, 0); // 1.17.0
    this.watchEcho(player, this.signalSeq); // 1.20.0
    if (!fromHud) this.showMeter(player);
  }

  // 1.11.0 — Power (0 to 1) for a button held this long: up, down, up...
  private swingCharge(heldMs: number, player: hz.Player): number {
    const T = this.props.maxChargeSeconds;
    if (T <= 0) {
      return 1;
    }
    // 1.12.0 — No latency to take off when the bar starts on the press.
    // 1.20.0 — Otherwise the measured delay, if there is one.
    const measured = this.meterDelay.get(player.id);
    const latency = this.localInputPlayers.has(player.id)
      ? 0
      : measured !== undefined
        ? measured
        : Math.max(0, this.props.meterLatencyMs);
    this.lastDelayUsed = latency;
    const t = Math.max(0, heldMs - latency) / 1000;
    const cycle = (t / T) % 2;
    return cycle <= 1 ? cycle : 2 - cycle;
  }

  // hudPower / hudHeldMs: from the HUD on the player's device (the power its
  // bar showed at release, and how long the button was held). A cancel
  // from the HUD passes hudHeldMs only.
  private onShootReleased(player: hz.Player, hudPower?: number, hudHeldMs?: number) {
    if (!this.chargingPlayer || this.chargingPlayer.id !== player.id) {
      return;
    }
    this.chargingPlayer = undefined;

    // 1.11.1 — The ball left the hand since the press: no shot.
    if (!this.isHeld || this.launching) {
      this.hideMeter('cancel');
      console.log('[Basketball] Release ignored: ball no longer in hand');
      return;
    }

    // A very short press is a stray click or tap: keep the ball in the hand.
    const heldMs = hudHeldMs !== undefined ? Math.round(hudHeldMs) : Date.now() - this.chargeStartTime;
    const tooShort = hudHeldMs !== undefined ? hudPower === undefined : heldMs < MIN_HOLD_MS;
    this.hideMeter(tooShort ? 'short' : 'shot');
    if (tooShort) {
      this.setSignal(SIG_CANCEL, 0); // 1.17.0
      player.clearAvatarGripPoseOverride();
      this.report(
        player,
        `Press too short to shoot (${this.deviceName(player)}, held ${heldMs} ms, ` +
        `needs ${MIN_HOLD_MS} ms)`,
        `Too short: ${heldMs} ms\n(needs ${MIN_HOLD_MS})`
      );
      return;
    }

    // 1.11.0 — Swing power: 0 to 100% over maxChargeSeconds, back down to
    // 0 over the same time, and so on, as the bar shows. The bar starts a
    // moment late on the player's screen, so that moment is taken off.
    // 1.24.0 — Use exactly what the bar showed. When the HUD reads the button
    // on the player's device, it reports the bar's value at release; wait a
    // moment for it. Otherwise work it out from the hold time.
    if (hudPower !== undefined) {
      this.shootWith(player, Math.max(0, Math.min(1, hudPower)), heldMs);
    } else if (this.props.shotHUD && this.props.shotSignal && this.hudIsWith(player) && this.localBar.get(player.id)) {
      this.awaitBarPower(player, heldMs);
    } else {
      this.shootWith(player, this.swingCharge(heldMs, player), heldMs);
    }
  }

  // 1.24.0 — Wait (up to RELEASE_WAIT_MS) for the HUD to report the bar's
  // value at release, then shoot with it.
  private awaitBarPower(player: hz.Player, heldMs: number) {
    const hud = this.props.shotHUD!;
    const seq = this.signalSeq;
    const started = Date.now();
    this.releaseSub?.disconnect();
    this.releaseSub = this.connectLocalBroadcastEvent(hz.World.onUpdate, () => {
      const p = hud.position.get();
      const got = Math.round(p.x) === seq && Math.abs(p.y - (ECHO_Y + 1)) < 0.5;
      const waited = Date.now() - started;
      if (!got && waited < RELEASE_WAIT_MS) return;
      this.releaseSub?.disconnect();
      this.releaseSub = undefined;
      if (!this.isHeld || this.launching) return; // ball gone meanwhile
      if (got) {
        console.log(`[Basketball] Power from the bar: ${Math.round(p.z * 100)}% (waited ${waited} ms)`);
        this.shootWith(player, Math.max(0, Math.min(1, p.z)), heldMs);
      } else {
        console.log(`[Basketball] Bar value didn't arrive in ${RELEASE_WAIT_MS} ms: power worked out from the hold time`);
        this.shootWith(player, this.swingCharge(heldMs, player), heldMs);
      }
    });
  }

  // The shot, at this charge (0 to 1).
  private shootWith(player: hz.Player, charge: number, heldMs: number) {

    this.setSignal(SIG_SHOT, charge); // 1.17.0 — the meter freezes at this
    this.shotStarting = true; // 1.22.0 — until sendResult takes over
    const speed =
      this.props.minShotSpeed +
      (this.props.maxShotSpeed - this.props.minShotSpeed) * charge;

    if (this.useSteadyShot(player)) {
      this.steadyShot(player, charge, speed, heldMs);
      return;
    }

    // Shot assist: pull the power toward what reaches the hoop in front.
    const from = this.entity.position.get();
    const assist = Math.max(0, Math.min(1, this.props.shotAssist));
    let throwSpeed = speed;
    let throwPitch = this.props.shotPitch;
    let assistNote = 'no hoop in front';
    const hoop = this.shotTarget(player, from, false).aim;
    if (hoop && assist > 0) {
      const ideal = this.shotToReach(from, hoop, this.props.shotPitch);
      if (ideal !== undefined) {
        throwSpeed = speed * (1 - assist) + ideal.speed * assist;
        throwPitch = ideal.pitch;
        assistNote =
          `hoop ${this.flatDistance(from, hoop).toFixed(1)} m away, ` +
          `needs ${ideal.speed.toFixed(1)} m/s at ${Math.round(ideal.pitch)}°`;
      }
    }

    // Horizon's own throw runs on the player's device, so the ball leaves
    // the hand at exactly this speed and angle, in the direction the
    // player faces.
    // The throw's angle is relative to the player's view, so remove how
    // far up or down they're looking.
    const look = player.head.forward.get();
    const lookDeg =
      (Math.asin(Math.max(-1, Math.min(1, look.y / Math.max(0.0001, look.magnitude())))) *
        180) /
      Math.PI;
    const sentPitch =
      throwPitch + this.props.pitchOffset - (this.props.pitchFromView ? lookDeg : 0);

    player.throwHeldItem({
      speed: throwSpeed,
      pitch: sentPitch,
      playThrowAnimation: this.props.throwAnimation, // 1.21.0
    });
    this.sendResult(player, charge, hoop ? this.chargeToReach(from, hoop) : -1);
    this.setShotInfo(from, hoop, throwPitch); // 1.23.0

    this.report(
      player,
      `Shot (${this.deviceName(player)}, Horizon throw, held ${heldMs} ms, meter delay ${this.lastDelayUsed} ms): ` +
      `${Math.round(charge * 100)}% power, ` +
      `${throwSpeed.toFixed(1)} m/s at ${Math.round(throwPitch)}° ` +
      `(looking ${Math.round(lookDeg)}°, sent ${Math.round(sentPitch)}°) (${assistNote})`,
      `${this.deviceName(player)} · throw · ${heldMs} ms\n` +
      `${Math.round(charge * 100)}% · ${throwSpeed.toFixed(1)} m/s · ${Math.round(sentPitch)}°` +
      (hoop ? '' : '\nno hoop in front')
    );

    this.async.setTimeout(
      () => player.clearAvatarGripPoseOverride(),
      POSE_CLEAR_DELAY_MS
    );
  }

  // The hoop the coming shot will go for, worked out the way that shot
  // does it, so the meter and the shot always agree.
  // Steady shots: a phone's camera, head and body can point different ways,
  // so look in front of the body, then of the head, and aim aimHeight above
  // the trigger. Horizon throws: in front of the body, at the trigger.
  private shotTarget(
    player: hz.Player,
    from: hz.Vec3,
    steady: boolean
  ): { facing: hz.Vec3; hoop: hz.Vec3 | undefined; aim: hz.Vec3 | undefined } {
    const body = player.forward.get();
    const bodyFlat = new hz.Vec3(body.x, 0, body.z).normalize();
    let facing = bodyFlat;
    let hoop = this.hoopInFront(from, bodyFlat);
    if (steady && !hoop) {
      const head = player.head.forward.get();
      const headFlat = new hz.Vec3(head.x, 0, head.z).normalize();
      if (headFlat.magnitude() > 0.5) {
        hoop = this.hoopInFront(from, headFlat);
        if (hoop) {
          facing = headFlat;
        }
      }
    }
    const aim = hoop ? (steady ? this.aimPoint(hoop) : hoop) : undefined;
    return { facing, hoop, aim };
  }

  // ------------------------------------------------------- Steady shots

  private useSteadyShot(player: hz.Player): boolean {
    const device = player.deviceType.get();
    if (device === hz.PlayerDeviceType.Mobile) {
      return this.props.steadyShotMobile;
    }
    if (device === hz.PlayerDeviceType.Desktop) {
      return this.props.steadyShotDesktop;
    }
    return false;
  }

  // Shot details: the full message to the console, and the short one to
  // the shooter's screen when showShotInfo is ticked.
  private report(player: hz.Player | undefined, message: string, short?: string) {
    console.log(`[Basketball] ${message}`);
    if (!this.props.showShotInfo || !player) {
      return;
    }
    // 1.11.0 — The HUD is on the player's device while they have the ball.
    if (this.props.shotHUD && this.hudIsWith(player)) {
      this.sendNetworkEvent(this.props.shotHUD, ShotHUDEvents.info, {
        text: short ?? message,
      });
    } else {
      this.world.ui.showPopupForPlayer(player, short ?? message, 3);
    }
  }

  private deviceName(player: hz.Player): string {
    const device = player.deviceType.get();
    if (device === hz.PlayerDeviceType.Mobile) return 'mobile';
    if (device === hz.PlayerDeviceType.Desktop) return 'desktop';
    if (device === hz.PlayerDeviceType.VR) return 'VR';
    return 'unknown device';
  }

  // The shot is worked out here and launched by the server, so it doesn't
  // depend on where the device's camera points.
  private steadyShot(player: hz.Player, charge: number, speed: number, heldMs: number) {
    // 1.21.0 — Start from above and in front of the head, or from the hand.
    const from = this.launchPoint(player);
    const target = this.shotTarget(player, from, true);
    const facing = target.facing;
    const hoop = target.hoop;

    const powerAssist = Math.max(0, Math.min(1, this.props.shotAssist));
    const aimAssist = Math.max(0, Math.min(1, this.props.aimAssist));
    let dir = facing;
    let shotSpeed = speed;
    let pitch = this.props.shotPitch + this.props.pitchOffset;
    let note = 'no hoop in front';
    if (hoop) {
      const aim = this.aimPoint(hoop);
      const ideal = this.shotToReach(from, aim, this.props.shotPitch);
      if (ideal) {
        shotSpeed = speed * (1 - powerAssist) + ideal.speed * powerAssist;
        pitch = ideal.pitch + this.props.pitchOffset;
        const toHoop = new hz.Vec3(aim.x - from.x, 0, aim.z - from.z).normalize();
        dir = this.blendDir(facing, toHoop, aimAssist);
        note =
          `hoop ${this.flatDistance(from, aim).toFixed(1)} m away, ` +
          `needs ${ideal.speed.toFixed(1)} m/s at ${Math.round(ideal.pitch)}°`;
      }
    }

    const velocity = this.velocityFrom(dir, pitch, shotSpeed);
    this.releasePos = from;
    this.playThrow(player); // 1.21.0
    this.launch(from, () => velocity);
    this.sendResult(player, charge, hoop ? this.chargeToReach(from, this.aimPoint(hoop)) : -1);
    this.setShotInfo(from, hoop, pitch); // 1.23.0

    this.report(
      player,
      `Shot (${this.deviceName(player)}, steady, held ${heldMs} ms, meter delay ${this.lastDelayUsed} ms): ` +
      `${Math.round(charge * 100)}% power, ` +
      `${shotSpeed.toFixed(1)} m/s at ${Math.round(pitch)}° (${note})`,
      `${this.deviceName(player)} · steady · ${heldMs} ms\n` +
      `${Math.round(charge * 100)}% · ${shotSpeed.toFixed(1)} m/s · ${Math.round(pitch)}°` +
      (hoop ? '' : '\nno hoop in front')
    );

    this.async.setTimeout(
      () => player.clearAvatarGripPoseOverride(),
      POSE_CLEAR_DELAY_MS
    );
  }

  // Let go of the ball, take it back from the player's device (a ball run
  // by the player's device ignores pushes from the server), then launch it.
  // `resetTo`: put the ball back here first (undoes the drop while the
  // server takes over). `getVelocity` gets the ball's position at launch.
  private launch(resetTo: hz.Vec3 | undefined, getVelocity: (from: hz.Vec3) => hz.Vec3 | undefined) {
    this.cancelLaunch();
    this.launching = true;
    this.isHeld = false;

    const grabbable = this.entity.as(hz.GrabbableEntity);
    grabbable.forceRelease();
    this.entity.owner.set(this.world.getServerPlayer());

    this.launchTimer = this.async.setTimeout(() => {
      this.launchTimer = undefined;
      if (!this.launching || this.isHeld) {
        this.launching = false;
        return;
      }
      this.launching = false;

      const phys = this.entity.as(hz.PhysicalEntity);
      phys.zeroVelocity();
      if (resetTo) {
        this.entity.position.set(resetTo);
      }
      const from = resetTo ?? this.entity.position.get();
      const v = getVelocity(from);
      if (!v) {
        return; // no throw that reaches it: let the ball fall as it was
      }
      phys.applyForce(v, hz.PhysicsForceMode.VelocityChange);
      this.applyBackspin(v, Math.sqrt(v.x * v.x + v.z * v.z));
    }, OWNERSHIP_SETTLE_MS);
  }

  private cancelLaunch() {
    if (this.launchTimer !== undefined) {
      this.async.clearTimeout(this.launchTimer);
      this.launchTimer = undefined;
    }
    this.launching = false;
  }

  private aimPoint(hoop: hz.Vec3): hz.Vec3 {
    return new hz.Vec3(hoop.x, hoop.y + this.props.aimHeight, hoop.z);
  }

  // Level direction turned `amount` (0 to 1) of the way from `a` to `b`.
  private blendDir(a: hz.Vec3, b: hz.Vec3, amount: number): hz.Vec3 {
    const mixed = new hz.Vec3(
      a.x * (1 - amount) + b.x * amount,
      0,
      a.z * (1 - amount) + b.z * amount
    );
    return mixed.magnitude() < 0.001 ? b : mixed.normalize();
  }

  private velocityFrom(flatDir: hz.Vec3, pitchDeg: number, speed: number): hz.Vec3 {
    const angle = (pitchDeg * Math.PI) / 180;
    const across = Math.cos(angle) * speed;
    return new hz.Vec3(flatDir.x * across, Math.sin(angle) * speed, flatDir.z * across);
  }

  // The hoop closest to the way the player faces, if one is within
  // assistAngle.
  private hoopInFront(from: hz.Vec3, facing: hz.Vec3): hz.Vec3 | undefined {
    let best: hz.Vec3 | undefined = undefined;
    let bestAngle = this.props.assistAngle;
    for (const hoopEntity of [this.props.hoop1Trigger, this.props.hoop2Trigger]) {
      if (!hoopEntity) {
        continue;
      }
      const hoop = hoopEntity.position.get();
      const toHoop = new hz.Vec3(hoop.x - from.x, 0, hoop.z - from.z);
      if (toHoop.magnitude() < 0.5) {
        continue;
      }
      const cos = Math.max(-1, Math.min(1, toHoop.normalize().dot(facing)));
      const angle = (Math.acos(cos) * 180) / Math.PI;
      if (angle <= bestAngle) {
        bestAngle = angle;
        best = hoop;
      }
    }
    return best;
  }

  // Launch speed and angle that carry the ball from `from` down into
  // `target`. Uses pitchDeg, or steeper when close so the ball is falling
  // (at least MIN_ENTRY_DEG) as it reaches the hoop. Undefined if no
  // sensible angle reaches it.
  private shotToReach(
    from: hz.Vec3,
    target: hz.Vec3,
    pitchDeg: number
  ): { speed: number; pitch: number } | undefined {
    const distance = this.flatDistance(from, target);
    if (distance < 0.5) {
      return undefined;
    }
    const rise = target.y - from.y;
    // Arrival slope on any arc through the target is 2*rise/d - tan(launch).
    const minEntry = Math.tan((MIN_ENTRY_DEG * Math.PI) / 180);
    const needed = (Math.atan((2 * rise) / distance + minEntry) * 180) / Math.PI;
    const pitch = Math.min(MAX_SHOT_PITCH, Math.max(pitchDeg, needed));
    const angle = (pitch * Math.PI) / 180;
    const cos = Math.cos(angle);
    const room = distance * Math.tan(angle) - rise;
    if (room <= 0 || cos <= 0) {
      return undefined;
    }
    const speed = Math.sqrt((this.props.gravity * distance * distance) / (2 * cos * cos * room));
    return { speed, pitch };
  }

  private cancelCharge() {
    if (this.chargingPlayer) this.setSignal(SIG_CANCEL, 0); // 1.17.0
    this.hideMeter('cancel');
    if (this.chargingPlayer) {
      this.chargingPlayer.clearAvatarGripPoseOverride();
      this.chargingPlayer = undefined;
    }
  }

  // ----------------------------------------------------------- Power meter

  // 1.11.0 — Hand the HUD gizmo to a phone or desktop player, so ShotHUD
  // (Local mode) runs on their device and draws the meter there.
  private giveHUD(player: hz.Player) {
    const hud = this.props.shotHUD;
    if (!hud || this.isVR(player)) {
      return;
    }
    if (this.hudReturnTimer !== undefined) {
      this.async.clearTimeout(this.hudReturnTimer);
      this.hudReturnTimer = undefined;
    }
    if (!this.hudIsWith(player)) {
      this.localInputPlayers.clear(); // 1.16.0 — the last holder's HUD is gone
      hud.owner.set(player);
      console.log(`[Basketball] Meter handed to ${player.name.get()}`);
    } else {
      // 1.13.0 — Still theirs from the last shot: show a fresh meter.
      this.sendNetworkEvent(hud, ShotHUDEvents.show, { reason: 'grab' });
    }
  }

  // 1.11.0 — Take the HUD gizmo back (hides the meter) after a moment.
  private returnHUDLater() {
    const hud = this.props.shotHUD;
    if (!hud || this.hudReturnTimer !== undefined) {
      return;
    }
    this.hudReturnTimer = this.async.setTimeout(() => {
      this.hudReturnTimer = undefined;
      if (this.isHeld || this.dribbling) {
        return; // caught again, or mid-dribble: keep the meter with them
      }
      const server = this.world.getServerPlayer();
      if (hud.owner.get().id !== server.id) {
        hud.owner.set(server);
      }
      // 1.16.0 — Nobody's device reads the button until their HUD says so.
      this.localInputPlayers.clear();
    }, Math.max(0, this.props.hudStayMs));
  }

  // 1.12.0 — Hoop positions and shot settings for the HUD on this player's
  // device, so it can work out the green mark itself.
  private sendHUDSetup(player: hz.Player) {
    const hud = this.props.shotHUD;
    if (!hud || !this.hudIsWith(player)) {
      return;
    }
    const hoops: number[] = [];
    const steadyHoops: number[] = [];
    const squares: number[] = [];
    const objects: number[] = [];
    const pairs: [hz.Entity | undefined, hz.Entity | undefined, hz.Entity | undefined][] = [
      [this.props.hoop1Trigger, this.props.hoop1Square, this.props.hoop1Object],
      [this.props.hoop2Trigger, this.props.hoop2Square, this.props.hoop2Object],
    ];
    for (const [trigger, square, object] of pairs) {
      if (!trigger) continue;
      const h = trigger.position.get();
      const a = this.aimPoint(h);
      // 1.18.0 — The red square's centre.
      const q = square ? square.position.get() : new hz.Vec3(h.x, h.y + this.props.squareRaise, h.z);
      hoops.push(h.x, h.y, h.z);
      steadyHoops.push(a.x, a.y, a.z);
      squares.push(q.x, q.y, q.z);
      // 1.19.0 — The Hoop object (or the rim, if not set).
      const o = object ? object.position.get() : h;
      objects.push(o.x, o.y, o.z);
    }
    this.sendNetworkEvent(hud, ShotHUDEvents.setup, {
      hoops,
      steadyHoops,
      steady: this.useSteadyShot(player),
      seconds: Math.max(0.1, this.props.maxChargeSeconds),
      minSpeed: this.props.minShotSpeed,
      maxSpeed: this.props.maxShotSpeed,
      pitch: this.props.shotPitch,
      gravity: this.props.gravity,
      assistAngle: this.props.assistAngle,
      squares,
      objects,
      // 1.21.0 — Height above the feet the shot starts from, for the target.
      ballHeight: this.props.launchAboveHead
        ? Math.max(0.5, player.head.position.get().y - player.position.get().y) + this.props.launchHeight
        : -1,
    });
    console.log(`[Basketball] Sent hoop positions to ${player.name.get()}'s meter`);
  }

  // 1.15.0 — The charge (0 to 1) whose speed reaches this point, or -1.
  private chargeToReach(from: hz.Vec3, target: hz.Vec3): number {
    const range = this.props.maxShotSpeed - this.props.minShotSpeed;
    const ideal = this.shotToReach(from, target, this.props.shotPitch);
    if (!ideal || range <= 0) return -1;
    return Math.max(0, Math.min(1, (ideal.speed - this.props.minShotSpeed) / range));
  }

  // 1.16.0 — Start watching the shot; the HUD hears the outcome.
  private sendResult(player: hz.Player, power: number, sweet: number) {
    this.finishShot(false, 0); // an earlier shot still pending: a miss
    this.shotStarting = false; // 1.22.0
    const hud = this.props.shotHUD;
    if (!hud || !this.hudIsWith(player)) return;
    this.pendingShot = { player, power, sweet, rim: false, timer: undefined };
    this.pendingShot.timer = this.async.setTimeout(() => this.finishShot(false, 0), OUTCOME_TIMEOUT_MS);
  }

  // 1.16.0 — The shot scored (made) or didn't: tell the HUD, then take the
  // HUD back after hudStayMs. Does nothing if no shot is pending.
  private finishShot(made: boolean, points: number) {
    const shot = this.pendingShot;
    if (!shot) return;
    this.pendingShot = undefined;
    if (shot.timer !== undefined) this.async.clearTimeout(shot.timer);
    const hud = this.props.shotHUD;
    if (hud && this.hudIsWith(shot.player)) {
      this.sendNetworkEvent(hud, ShotHUDEvents.result, {
        power: shot.power,
        sweet: shot.sweet,
        made,
        points,
        swish: made && !shot.rim,
      });
    }
    // 1.17.0 — The outcome via the signal object too (much faster).
    // 1.22.0 — z carries the target the ball aimed for (2 = no hoop).
    this.setSignal(made ? (!shot.rim ? SIG_SWISH : SIG_BUCKET) : SIG_MISS, shot.sweet < 0 ? 2 : shot.sweet);
    // 1.22.0 — The HUD's stay starts now, from the result.
    if (this.hudReturnTimer !== undefined) {
      this.async.clearTimeout(this.hudReturnTimer);
      this.hudReturnTimer = undefined;
    }
    this.returnHUDLater();
  }

  // 1.21.0 — Where a steady shot starts: above and in front of the head
  // (launchAboveHead), or wherever the ball is.
  private launchPoint(player: hz.Player): hz.Vec3 {
    if (!this.props.launchAboveHead) return this.entity.position.get();
    const head = player.head.position.get();
    const f = player.forward.get();
    const flat = new hz.Vec3(f.x, 0, f.z).normalize();
    return head
      .add(new hz.Vec3(0, this.props.launchHeight, 0))
      .add(flat.mul(this.props.launchForward));
  }

  // 1.21.0 — The avatar's throw animation, if Horizon allows it here.
  private playThrow(player: hz.Player) {
    if (!this.props.throwAnimation) return;
    try {
      player.playAvatarGripPoseAnimationByName(hz.AvatarGripPoseAnimationNames.Throw);
    } catch (e) {
      console.log(`[Basketball] Throw animation not available: ${e}`);
    }
  }

  // 1.20.0 — Wait for ShotHUD to echo this press (it moves its gizmo to
  // (seq, ECHO_Y, 0) when its bar starts) and record how long that took.
  private watchEcho(player: hz.Player, seq: number) {
    this.echoSub?.disconnect();
    this.echoSub = undefined;
    const hud = this.props.shotHUD;
    if (!hud || !this.props.shotSignal || !this.hudIsWith(player)) return;
    const pressedAt = Date.now();
    this.echoSub = this.connectLocalBroadcastEvent(hz.World.onUpdate, () => {
      const waited = Date.now() - pressedAt;
      const p = hud.position.get();
      if (Math.round(p.x) === seq && Math.abs(p.y - ECHO_Y) < 0.5) {
        this.localBar.set(player.id, p.z > 0.5); // 1.24.0 — z = 1: read on the device
        const old = this.meterDelay.get(player.id);
        // Smooth it a little so one slow frame doesn't throw it off.
        const delay = old === undefined ? waited : Math.round(old * 0.3 + waited * 0.7);
        this.meterDelay.set(player.id, delay);
        console.log(`[Basketball] Meter delay for ${player.name.get()}: ${waited} ms (using ${delay} ms)`);
      } else if (waited < ECHO_TIMEOUT_MS) {
        return;
      }
      this.echoSub?.disconnect();
      this.echoSub = undefined;
    });
  }

  // 1.23.0 — Shot details for the HUD, in the signal object's scale:
  // x = press number + 1, y = rim height above the release point + 20,
  // z = distance to the rim (tenths of a metre) x 100 + launch angle.
  private setShotInfo(from: hz.Vec3, rim: hz.Vec3 | undefined, pitchDeg: number) {
    const e = this.props.shotSignal;
    if (!e) return;
    let t = rim;
    if (!t) {
      const trigger = this.nearestHoop(from) === 0 ? this.props.hoop1Trigger : this.props.hoop2Trigger;
      t = trigger ? trigger.position.get() : undefined;
    }
    if (!t) return;
    const dist = Math.min(99, this.flatDistance(from, t));
    const height = Math.max(-19, Math.min(19, t.y - from.y));
    const pitch = Math.max(0, Math.min(99, Math.round(pitchDeg)));
    e.scale.set(new hz.Vec3(this.signalSeq + 1, height + 20, Math.round(dist * 10) * 100 + pitch));
  }

  // 1.17.0 — Move the signal object: x = press number, y = SIGNAL_Y + code,
  // z = power (0 to 1). ShotHUD watches it on the player's device.
  private setSignal(code: number, power: number) {
    const e = this.props.shotSignal;
    if (!e) return;
    e.position.set(new hz.Vec3(this.signalSeq, SIGNAL_Y + code, Math.max(0, Math.min(2, power))));
  }

  private hudIsWith(player: hz.Player): boolean {
    const hud = this.props.shotHUD;
    return !!hud && hud.owner.get().id === player.id;
  }

  // Start the swing on the player's screen.
  private showMeter(player: hz.Player) {
    const hud = this.props.shotHUD;
    if (!hud || !this.hudIsWith(player)) {
      return;
    }
    this.meterPlayer = player;

    // The charge that reaches the hoop this shot will go for, if any.
    const ball = this.entity.position.get();
    const aim = this.shotTarget(player, ball, this.useSteadyShot(player)).aim;
    let sweet = -1;
    const range = this.props.maxShotSpeed - this.props.minShotSpeed;
    if (aim && range > 0) {
      const ideal = this.shotToReach(ball, aim, this.props.shotPitch);
      if (ideal) {
        sweet = Math.max(0, Math.min(1, (ideal.speed - this.props.minShotSpeed) / range));
      }
    }
    console.log(
      `[Basketball] Meter start (${this.deviceName(player)}): ` +
      (sweet < 0 ? 'no green mark (no hoop in front)' : `green mark at ${Math.round(sweet * 100)}%`)
    );

    this.sendNetworkEvent(hud, ShotHUDEvents.meterStart, {
      seconds: Math.max(0.1, this.props.maxChargeSeconds),
      sweet,
    });
  }

  // reason: 'shot', 'short' or 'cancel' (ShotHUD keeps the bar frozen for
  // a shot, and empties it otherwise).
  private hideMeter(reason: string) {
    const player = this.meterPlayer;
    this.meterPlayer = undefined;
    if (player && this.props.shotHUD && this.hudIsWith(player)) {
      this.sendNetworkEvent(this.props.shotHUD, ShotHUDEvents.meterStop, { reason });
    }
  }

  private onDribblePressed(player: hz.Player) {
    if (this.isVR(player) || this.dribbling) {
      return;
    }
    this.cancelCharge();

    // Let go of the ball and let the dribble assist bring it back.
    this.lastHolder = player;
    this.isHeld = false;
    this.beginDribble();
    this.entity.as(hz.GrabbableEntity).forceRelease();

    if (this.props.dribblePush > 0) {
      this.async.setTimeout(() => {
        if (this.dribbling) {
          this.entity.as(hz.PhysicalEntity).applyForce(
            new hz.Vec3(0, -this.props.dribblePush, 0),
            hz.PhysicsForceMode.VelocityChange
          );
        }
      }, DRIBBLE_PUSH_DELAY_MS);
    }
  }

  // --------------------------------------------------------- Impact sounds

  private setUpSounds() {
    this.connectCodeBlockEvent(
      this.entity,
      hz.CodeBlockEvents.OnEntityCollision,
      (
        collidedWith: hz.Entity,
        collisionAt: hz.Vec3,
        normal: hz.Vec3,
        relativeVelocity: hz.Vec3
      ) => {
        this.onHit(collidedWith, collisionAt, relativeVelocity.magnitude());
      }
    );
  }

  private onHit(other: hz.Entity, at: hz.Vec3, speed: number) {
    // 1.16.0 — Shot outcome: a rim touch spoils a swish; the court is a miss.
    if (this.pendingShot && !this.launching) {
      if (other.tags.contains(TAG_RIM) || other.tags.contains(TAG_BACKBOARD)) {
        this.pendingShot.rim = true; // 1.22.0 — touched rim or backboard: no swish
      } else if (other.tags.contains(TAG_COURT)) {
        this.finishShot(false, 0);
      }
    }
    if (speed < this.props.minImpactSpeed) {
      return;
    }

    // A rim hit resets the shot clock.
    if (this.props.scoreboard && other.tags.contains(TAG_RIM)) {
      this.sendLocalEvent(this.props.scoreboard, ScoreboardEvents.rimHit, {
        hoop: this.nearestHoop(at),
      });
    }

    const now = Date.now();
    if (now - this.lastSoundTime < SOUND_COOLDOWN_MS) {
      return;
    }

    let sound: hz.Entity | undefined;
    if (other.tags.contains(TAG_RIM)) {
      sound = this.props.rimSound;
    } else if (other.tags.contains(TAG_BACKBOARD)) {
      sound = this.props.backboardSound;
    } else if (other.tags.contains(TAG_COURT)) {
      sound = this.props.courtSound;
    }
    if (!sound) {
      return;
    }

    this.lastSoundTime = now;

    // Harder hits are louder; soft hits never drop below 15% of soundVolume.
    const master = Math.max(0, Math.min(1, this.props.soundVolume));
    if (master === 0) {
      return;
    }
    const volume =
      master * Math.max(0.15, Math.min(1, speed / this.props.fullVolumeSpeed));
    // A small random pitch shift so repeated bounces don't sound identical.
    const pitch = (Math.random() * 2 - 1) * PITCH_VARIATION_SEMITONES;

    // Move the sound to the point of impact so it comes from the right place.
    sound.position.set(at);
    const audio = sound.as(hz.AudioGizmo);
    audio.volume.set(volume);
    audio.pitch.set(pitch);
    audio.play();
  }

  // --------------------------------------------------------------- Scoring

  private setUpScoring() {
    const hoops = [this.props.hoop1Trigger, this.props.hoop2Trigger];
    hoops.forEach((trigger, index) => {
      if (!trigger) {
        return;
      }
      this.connectCodeBlockEvent(
        trigger,
        hz.CodeBlockEvents.OnEntityEnterTrigger,
        (enteredBy: hz.Entity) => {
          this.onHoopEntered(index, trigger, enteredBy);
        }
      );
    });
    this.updateScoreboard();
  }

  private onHoopEntered(hoopIndex: number, trigger: hz.Entity, enteredBy: hz.Entity) {
    if (enteredBy.id !== this.entity.id || this.isHeld) {
      return;
    }

    const now = Date.now();
    if (now - this.lastScoreTime < SCORE_COOLDOWN_MS) {
      return;
    }

    // Only count the ball if it came down through the rim: it must be
    // falling, above the trigger, and close to the hoop's centre line.
    const ballPos = this.entity.position.get();
    const hoopPos = trigger.position.get();
    const velocity = this.entity.as(hz.PhysicalEntity).velocity.get();
    const offCentre = this.flatDistance(ballPos, hoopPos);
    const cameFromAbove =
      velocity.y < 0 &&
      ballPos.y > hoopPos.y - 0.15 &&
      offCentre < Math.max(0.05, this.props.makeRadius); // 1.22.0
    if (!cameFromAbove) {
      return;
    }

    let points = 2;
    if (
      this.releasePos &&
      this.flatDistance(this.releasePos, hoopPos) >= this.props.threePointDistance
    ) {
      points = 3;
    }
    this.releasePos = undefined;
    this.lastScoreTime = now;

    if (this.props.scoreboard) {
      this.sendLocalEvent(this.props.scoreboard, ScoreboardEvents.basket, {
        hoop: hoopIndex,
        points: points,
      });
    } else {
      this.scores[hoopIndex] += points;
      this.updateScoreboard();
    }
    console.log(`Basket at hoop ${hoopIndex + 1}: +${points}`);
    this.finishShot(true, points); // 1.16.0

    if (this.props.swishSound) {
      this.props.swishSound.position.set(hoopPos);
      this.props.swishSound.as(hz.AudioGizmo).play();
    }
  }

  // Index (0 or 1) of the hoop closest to a point.
  private nearestHoop(at: hz.Vec3): number {
    const h1 = this.props.hoop1Trigger;
    const h2 = this.props.hoop2Trigger;
    if (!h1 || !h2) {
      return 0;
    }
    return this.flatDistance(at, h1.position.get()) <= this.flatDistance(at, h2.position.get())
      ? 0
      : 1;
  }

  private updateScoreboard() {
    if (!this.props.scoreText || this.props.scoreboard) {
      return;
    }
    // Left number = baskets made in hoop 1, right number = hoop 2.
    const text = this.props.hoop2Trigger
      ? `${this.scores[0]}  -  ${this.scores[1]}`
      : `${this.scores[0]}`;
    this.props.scoreText.as(hz.TextGizmo).text.set(text);
  }

  private flatDistance(a: hz.Vec3, b: hz.Vec3): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // --------------------------------------------------------------- Respawn

  private setUpRespawn() {
    // Safety check: if the respawn spot is itself below resetHeight, the ball
    // would respawn forever and could never be grabbed. Leave it off then.
    const targetY = this.getTarget().y;
    if (targetY < this.props.resetHeight) {
      console.warn(
        `Basketball ocean respawn is off: resetHeight (${this.props.resetHeight}) ` +
        `is above the respawn spot (Y = ${targetY.toFixed(2)}). Set resetHeight ` +
        `lower than the court.`
      );
    } else {
      this.respawnEnabled = true;
    }
    // The check itself is started by startLoops() when the court is in use.
  }

  private tick() {
    const pos = this.entity.position.get();

    // Fell in the water: the only time the ball respawns.
    if (this.respawnEnabled && pos.y < this.props.resetHeight) {
      console.log(`[Basketball] Ball in the water (Y = ${pos.y.toFixed(2)}): respawning`);
      this.respawn();
      return;
    }

    // Court empty and nobody has the ball: once it has come to rest, stop
    // checking. The ball stays exactly where it is.
    if (!this.courtActive && !this.isHeld && !this.dribbling) {
      const speed = this.entity.as(hz.PhysicalEntity).velocity.get().magnitude();
      if (speed < REST_SPEED) {
        this.stopLoops();
        console.log('[Basketball] Court empty: ball idle');
      }
    }
  }

  private getTarget(): hz.Vec3 {
    return this.props.respawnPoint
      ? this.props.respawnPoint.position.get()
      : this.startPos;
  }

  private respawn() {
    const target = this.getTarget();
    this.finishShot(false, 0); // 1.16.0 — in the water: a miss

    this.isHeld = false;
    this.releasePos = undefined;
    this.dribbling = false;
    this.cancelCharge();
    this.cancelLaunch();

    // Drop the ball out of anyone's hand, kill its momentum, then move it.
    this.entity.as(hz.GrabbableEntity).forceRelease();
    this.entity.as(hz.PhysicalEntity).zeroVelocity();
    this.entity.position.set(target);
    this.entity.rotation.set(this.startRot);
  }
}

hz.Component.register(Basketball);