/**
 * BoomboxPanel v3.9.1
 *
 * A 90s digital boombox control panel, built on the Custom UI Gizmo.
 *   [speaker]  [ backlit LCD: status, volume meter, track ]  [speaker]
 *              [ VOL- ]  [ PLAY/STOP ]  [ >>| ]  [ VOL+ ]
 * VR: point the controller laser at a key and pull the trigger.
 * Mobile / desktop: tap or click the key.
 *
 * Setup: put this script on a Custom UI Gizmo and set `boombox` to the entity
 * that has the Boombox script. Keep the gizmo's scale at 1,1,1 (scaling the
 * gizmo misaligns the press areas) and resize with PANEL_SCALE below instead.
 * Set `courtId` to the Court's ProximityGate id (`court1` by default). The panel
 * sits dimmed while nobody is on the Court and lights up when the Court goes
 * active, so it doesn't glow from across the island. `standbyDim` sets how dark.
 *
 * Changelog
 * 3.9.1  Fix: 3.9.0 scrambled the panel (status/track/PLAY text showed color
 *        codes, both speaker rings showed at once). Its six overlay bindings were
 *        declared in the middle of the existing ones and the panel was wrapped in
 *        an extra View. Layout and binding order are back to 3.8.0 exactly; the
 *        dimming is now one shade (a background-color binding) declared after
 *        all other bindings and drawn as the last child of the panel. New
 *        `standbyDim` property (0-1, default 0.75) sets the standby darkness.
 * 3.9.0  Standby dimming. The panel starts dimmed and listens to the Court gate
 *        (CourtEvents.stateChanged for `courtId`): it fades up when a player is
 *        on the Court and fades back down when the Court goes idle. Asks the gate
 *        for the current state on start, so it lights up straight away if a
 *        player is already there. The fade steps through prebuilt overlays
 *        switched with display bindings (the same safe method as the reels and
 *        speaker kicks); no animated bindings. STANDBY_DIM sets how dark it gets.
 * 3.8.0  Track names are never cut off: a name too long for the LCD holds on its
 *        start, then scrolls through and loops, like a 90s CD deck. The track
 *        number is shown as "01" instead of "01/03" to give names more room.
 *        LCD_LINE_CHARS lowered to 26 so the line can't wrap.
 * 3.7.2  Fix: long track names widened the middle column and shoved the
 *        speakers sideways. The column now has a fixed width (CENTER_WIDTH), and
 *        the whole track line (number + name) is cut to LCD_LINE_CHARS. Repeated
 *        spaces in track names are collapsed. TAGLINE shows the panel version.
 * 3.7.1  Tighter: panel is 150 tall instead of 190, closing the gap the analyzer
 *        left (it gets physically shorter in the world). A touch more realistic:
 *        brushed-metal speaker bezels, a grille lip and cone shading, a soft
 *        highlight on each dust cap, a faint glass sheen on the LCD, a trimmed
 *        key bank and a small printed tagline (TAGLINE) beside the brand.
 * 3.7.0  Removed the spectrum analyzer (it couldn't follow the actual music).
 *        The LCD text is larger to fill the space. The speakers still kick on the
 *        beat for tracks with a BPM (KICK_EVERY_BEATS sets how often) and stay
 *        still for tracks without one.
 * 3.6.0  Beat sync (needs Boombox 3.2.0). When the track has a BPM, the analyzer
 *        runs on a beat clock: a bass-heavy frame and a speaker kick on every
 *        beat, lighter frames in between. The clock counts from the track's start
 *        and holds its place across pause/resume. Tracks without a BPM animate
 *        freely as before.
 * 3.5.5  Badge reads ONKYO TECSHIMA (BRAND_NAME) with the grey dashes removed.
 *        The analyzer and speaker kicks now only run while playing; while
 *        seeking to the next track the bars stay flat.
 * 3.5.4  Speaker hubs stay dark grey. On bass peaks the speaker rings now kick
 *        out slightly (RING_PUSH_SCALE) and snap back after RING_KICK_MS, so the
 *        cones look like they vibrate. Uses display bindings only.
 * 3.5.3  Badge strip is silver and grey instead of rainbow chips.
 * 3.5.2  Keys look like real boombox buttons: raised silver plastic with a dark
 *        base edge and a light top edge, set in a dark recessed key bank. The
 *        PLAY/STOP key keeps its label swap and gets a small red LED that lights
 *        while playing (replaces the green/red key color).
 * 3.5.1  Speakers back to black and grey (no neon rims). The hub now pulses
 *        light grey only on bass peaks, i.e. when the lowest analyzer bands hit
 *        BASS_PEAK_LEVEL, instead of on every frame.
 * 3.5.0  90s digital look. Cassette window replaced by a backlit cyan LCD with
 *        "ghost" (unlit) segments, a 10-segment volume meter and a 10-band
 *        spectrum analyzer that bounces while playing, races while skipping and
 *        drops flat when paused/stopped. Speakers get neon rims and a hub that
 *        pulses with the music. Keys are colored rubber buttons; NEXT is ">>|".
 *        Animation uses the same safe method as the 3.4.0 reels: prebuilt frames
 *        switched with display bindings; everything else is background/text
 *        bindings. Fix: the skip animation never ran (checked for 'next track'
 *        instead of 'rewinding').
 * 3.4.0  Panel stays visible the whole time a player is on the Court (it only
 *        exists then, via BoomboxSpawner); removed the distance check and
 *        showDistance prop. Tape reels animate again with a safe method: a tooth
 *        on each reel steps around clockwise while playing and fast in reverse
 *        while rewinding, and stops in place when paused or stopped. Uses only
 *        display/background bindings, which are known to work in this panel.
 * 3.3.0  Fix: panel stayed hidden when the boombox spawned with a player already
 *        nearby (no trigger "enter" event fires in that case). Visibility is now a
 *        distance check (showDistance, default 3 m) every 0.25 s, so the
 *        proximityTrigger prop is no longer used. PANEL_SCALE back to 2, the
 *        last value confirmed to render.
 * 3.2.1  Reverted the spinning reels (the animation broke the panel build, leaving
 *        a stale image with dead buttons). Reels are static again and light up
 *        while playing. PANEL_SCALE raised to 4.24 so the panel is drawn at full
 *        resolution instead of being stretched by the gizmo scale.
 * 3.2.0  Tape reels spin: slow while playing, fast in reverse while rewinding,
 *        and stop in place when paused/stopped. Uses an AnimatedBinding, so the
 *        animation runs on each player's device (smooth, no network traffic).
 * 3.1.3  PLAY/STOP key is now solid green/red with white text (readable).
 *        Track names get the full width of the cassette window before
 *        shortening (26 characters instead of 18). Track name text brightened.
 * 3.1.2  Sharper: PANEL_SCALE raised 0.6 -> 2 so the panel renders at a higher
 *        resolution (920 x 380 px). Low resolution was what made it blurry.
 * 3.1.1  Fix: panel failed to draw. Live (bound) values are now used only for
 *        background colors and text, as in earlier working versions: reel rings
 *        are a fixed color with a hub that lights up, and the PLAY/STOP key
 *        changes its key color instead of its text color.
 * 3.1.0  Boombox look: speaker grilles, cassette window with amber LCD and tape
 *        reels that light up while playing, chrome tape-deck keys (NEXT is now FF).
 *        Smaller by default; one PANEL_SCALE knob sizes everything.
 * 3.0.0  Show/hide now toggles the panel's own contents per player (UI binding)
 *        instead of entity visibility, which Horizon was ignoring for Custom UI.
 *        Players already inside the zone at startup are not detected until they
 *        re-enter. Versioned with Boombox 3.0.0 (trigger-zone controls removed).
 * 2.2.1  Fix: panel stayed visible after everyone left. Now hides the whole
 *        panel when nobody is near. Added console logs for zone enter/exit,
 *        visibility changes, and the version + proximityTrigger at startup.
 * 2.2.0  Panel shows only to players inside proximityTrigger (per player),
 *        hiding hideDelaySec after they leave. No trigger = always visible.
 * 2.1.0  First version: PLAY/STOP, NEXT, VOL -, VOL + and a live status readout.
 *        (Versioned together with Boombox.ts.)
 */
import { Component, Player, PropTypes } from 'horizon/core';
import { UIComponent, UINode, View, Text, Pressable, Binding } from 'horizon/ui';
import { BoomboxCommand, BoomboxCommandEvent, BoomboxStateEvent } from 'Boombox';
import { CourtEvents } from 'CourtEvents';

const PANEL_VERSION = '3.9.1';

/** Brand name printed on the body above the keys. */
const BRAND_NAME = 'ONKYO TECSHIMA';

/** Small printed lettering to the right of the brand name ('' to hide). */
const TAGLINE = `v${PANEL_VERSION}`;

/**
 * Render resolution of the panel (1 = 460 x 150 px). Higher = sharper.
 * 2 is the last value confirmed to render; 4.24 may be too large for Horizon.
 */
const PANEL_SCALE = 2;

/**
 * Monospace font for the LCD text. If the panel ever fails to draw after this
 * update, set this to null first: it falls back to the default font.
 */
const LCD_FONT: string | null = 'Roboto-Mono';

/** Speaker ring size at rest and pushed out on a bass hit (fraction of the speaker). */
const RING_REST_SCALE = 0.68;
const RING_PUSH_SCALE = 0.71; // subtle; raise for a bigger kick
const RING_KICK_MS = 70;      // how long the ring stays pushed out

/** Kick the speakers on every Nth beat (1 = every beat, 2 = every other beat). */
const KICK_EVERY_BEATS = 1;

/**
 * Standby dimming while nobody is on the Court. STANDBY_DIM is the default for
 * the standbyDim property (0 = not dimmed, 1 = black). The fade steps through
 * DIM_STEPS levels: quick to wake, slower to sleep.
 */
const STANDBY_DIM = 0.75;
const shade = (alpha: number) => `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
const DIM_STEPS = 6;
const WAKE_STEP_MS = 60;   // ~0.35 s to light up
const SLEEP_STEP_MS = 200; // ~1.2 s to dim down

const VOL_SEGMENTS = 10;

const px = (n: number) => Math.round(n * PANEL_SCALE);
const lcdFont = LCD_FONT ? ({ fontFamily: LCD_FONT } as any) : {};
const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

const COLORS = {
  body: '#1B1C24',         // graphite plastic with a cool tint
  trim: '#3A3D4C',
  trimShadow: '#0E0F14',
  grille: '#060608',
  grilleRing: '#2B2D38',
  neonTeal: '#19E3D1',
  neonMagenta: '#FF3EA5',
  neonPurple: '#7B4DFF',
  neonYellow: '#FFD23F',
  lcdBg: '#06202B',        // backlit LCD
  lcdEdge: '#0A0B10',
  lcdOn: '#5CF2FF',        // lit segments / text
  lcdGhost: '#0F3542',     // unlit segments (the classic LCD "ghost")
  lcdTrack: '#3FC6D6',
  hub: '#24262E',          // speaker dust cap (dark grey, never lights up)
  hubShine: '#3A3D48',     // soft highlight on the dust cap
  cone: '#0D0E12',         // speaker cone, a hair lighter than the grille
  bezel: '#555966',        // brushed-metal ring around each speaker
  lcdSheen: '#0B2E3C',     // faint glass reflection across the top of the LCD
  printText: '#6E7280',    // small printed lettering on the body
  ringPush: '#363945',     // speaker ring while pushed out on a bass hit
  keyWell: '#0B0C10',      // dark recess the keys sit in
  keyBase: '#4A4D57',      // key's side/bottom edge (gives the raised look)
  keyFace: '#B8BBC3',      // silver plastic key face
  keyHighlight: '#E2E4EA', // light catching the top edge of the face
  keyText: '#1B1C24',
  ledOff: '#3A2A2A',
  ledPlay: '#FF3B30',      // red "playing" LED on the PLAY key
};

/**
 * Characters that fit on one LCD track line at fontSize 11.5, track number
 * included. Kept a little under the measured limit so the line never wraps.
 */
const LCD_LINE_CHARS = 26;

/** Long track names scroll across the LCD like a 90s CD deck. */
const MARQUEE_STEP_MS = 300;    // one character every step
const MARQUEE_HOLD_STEPS = 6;   // pause on the start of the name before scrolling
const MARQUEE_GAP = '    ';     // blank space between the end of the name and its repeat

/**
 * Fixed width of the middle column (LCD, brand, keys): panel width minus body
 * padding (12+12), border (4+4), both speakers (96+96) and their gaps (10+10).
 * Fixed so long track names can't push the speakers aside.
 */
const CENTER_WIDTH = 460 - 24 - 8 - 192 - 20;

class BoomboxPanel extends UIComponent<typeof BoomboxPanel> {
  static propsDefinition = {
    boombox: { type: PropTypes.Entity }, // the entity that has the Boombox script
    courtId: { type: PropTypes.String, default: 'court1' }, // ProximityGate id
    standbyDim: { type: PropTypes.Number, default: STANDBY_DIM }, // 0 = no dim, 1 = black
  };

  panelWidth = px(460);
  panelHeight = px(150);

  private statusText = new Binding<string>('READY');
  private detailText = new Binding<string>('--  NO DISC');
  private volumeText = new Binding<string>('--');
  private playLabel = new Binding<string>('PLAY');
  private playLed = new Binding<string>(COLORS.ledOff);
  // Speaker cone: rest and pushed-out variants, switched with display bindings
  private ringRest = new Binding<'flex' | 'none'>('flex');
  private ringPush = new Binding<'flex' | 'none'>('none');
  private ringTimer: number | null = null;

  // Volume meter: one background-color binding per segment
  private volSegs = Array.from({ length: VOL_SEGMENTS }, () => new Binding<string>(COLORS.lcdGhost));

  // Standby dimming: one overlay color binding, declared after every existing
  // binding so their order is unchanged. Starts fully dimmed.
  private dimShade = new Binding<string>(shade(STANDBY_DIM));
  private standbyDim = STANDBY_DIM; // replaced by the standbyDim property on start
  private dimLevel = DIM_STEPS;
  private dimTarget = DIM_STEPS;
  private dimTimer: number | null = null;

  private beatTimer: number | null = null; // beat clock for the speaker kicks
  private lastStatus = '';

  // Track line marquee
  private lineKey = '';
  private marqueeTimer: number | null = null;

  // Beat clock for the current track
  private bpm = 0;
  private trackKey = '';
  private trackStartMs = 0;     // when the track would have started if never paused
  private pausedElapsedMs = 0;  // how far in we were when paused
  private hasPosition = false;

  initializeUI(): UINode {
    return View({
      style: {
        width: '100%',
        height: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: COLORS.body,
        borderRadius: px(22),
        borderWidth: px(4),
        borderColor: COLORS.trim,
        padding: px(12),
      },
      children: [
        this.speaker(),
        this.centerSection(),
        this.speaker(),
        // Standby shade laid over everything, border included. Last child so it
        // draws on top; transparent while the Court is active.
        View({
          style: {
            position: 'absolute',
            top: -px(4),
            left: -px(4),
            right: -px(4),
            bottom: -px(4),
            borderRadius: px(22),
            backgroundColor: this.dimShade,
          },
        }),
      ],
    });
  }

  // ---- Look ----

  /**
   * Round black-and-grey speaker. The ring is drawn twice: at rest, and pushed
   * out a hair wider and lighter. A bass hit flicks to the pushed ring and
   * straight back, which reads as the cone vibrating.
   */
  private speaker(): UINode {
    const size = px(96);
    const hub = Math.round(size * 0.28);
    const cone = (scale: number, color: string, display: Binding<'flex' | 'none'>) => {
      const ring = Math.round(size * scale);
      return View({
        style: {
          display,
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          borderWidth: px(3),
          borderColor: color,
          justifyContent: 'center',
          alignItems: 'center',
        },
        children: View({
          style: {
            width: hub,
            height: hub,
            borderRadius: hub / 2,
            backgroundColor: COLORS.hub,
            borderWidth: px(2),
            borderColor: COLORS.grilleRing,
            padding: Math.round(hub * 0.18),
          },
          // soft highlight near the top-left of the dust cap
          children: View({
            style: {
              width: Math.round(hub * 0.22),
              height: Math.round(hub * 0.22),
              borderRadius: Math.round(hub * 0.11),
              backgroundColor: COLORS.hubShine,
            },
          }),
        }),
      });
    };
    const inner = size - px(4) * 2;
    return View({
      // brushed-metal bezel
      style: {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: COLORS.grille,
        borderWidth: px(4),
        borderColor: COLORS.bezel,
        justifyContent: 'center',
        alignItems: 'center',
      },
      // grille with a thin inner lip, then the cone
      children: View({
        style: {
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          borderWidth: px(1),
          borderColor: COLORS.trim,
          backgroundColor: COLORS.cone,
          justifyContent: 'center',
          alignItems: 'center',
        },
        children: [
          cone(RING_REST_SCALE, COLORS.grilleRing, this.ringRest),
          cone(RING_PUSH_SCALE, COLORS.ringPush, this.ringPush),
        ],
      }),
    });
  }

  private centerSection(): UINode {
    return View({
      style: {
        width: px(CENTER_WIDTH),
        height: '100%',
        marginHorizontal: px(10),
        justifyContent: 'space-between',
      },
      children: [
        this.lcd(),
        // Brand plate: name on the left, small printed tagline on the right
        View({
          style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: px(2) },
          children: [
            Text({ text: BRAND_NAME, style: { color: COLORS.keyFace, fontSize: px(9), fontWeight: 'bold' } }),
            Text({ text: TAGLINE, style: { color: COLORS.printText, fontSize: px(6) } }),
          ],
        }),
        // Key bank: silver keys sitting in a dark recessed well
        View({
          style: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            backgroundColor: COLORS.keyWell,
            borderRadius: px(6),
            borderWidth: px(1),
            borderColor: COLORS.trim,
            padding: px(3),
          },
          children: [
            this.key('VOL -', 'volDown'),
            this.key(this.playLabel, 'toggle', this.playLed),
            this.key('>>|', 'next'),
            this.key('VOL +', 'volUp'),
          ],
        }),
      ],
    });
  }

  /** Backlit LCD: status + volume meter, track readout. */
  private lcd(): UINode {
    return View({
      style: {
        backgroundColor: COLORS.lcdBg,
        borderRadius: px(6),
        borderWidth: px(3),
        borderColor: COLORS.lcdEdge,
        paddingTop: px(2),
        paddingBottom: px(6),
        paddingHorizontal: px(8),
      },
      children: [
        // Glass sheen
        View({ style: { height: px(2), marginBottom: px(3), borderRadius: px(1), backgroundColor: COLORS.lcdSheen } }),
        // Status + volume
        View({
          style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
          children: [
            Text({ text: this.statusText, style: { color: COLORS.lcdOn, fontSize: px(18), fontWeight: 'bold', ...lcdFont } }),
            this.volumeMeter(),
          ],
        }),
        // Track readout
        Text({ text: this.detailText, style: { color: COLORS.lcdTrack, fontSize: px(11.5), marginTop: px(2), ...lcdFont } }),
      ],
    });
  }

  private volumeMeter(): UINode {
    return View({
      style: { flexDirection: 'row', alignItems: 'flex-end' },
      children: [
        Text({ text: 'VOL', style: { color: COLORS.lcdTrack, fontSize: px(8), marginRight: px(3), ...lcdFont } }),
        ...this.volSegs.map((color, i) =>
          View({
            style: {
              width: px(4),
              height: px(4 + i),   // staircase, like a 90s volume graph
              marginLeft: px(1),
              backgroundColor: color,
            },
          })
        ),
        Text({ text: this.volumeText, style: { color: COLORS.lcdOn, fontSize: px(9), marginLeft: px(3), ...lcdFont } }),
      ],
    });
  }

  /**
   * Classic silver boombox key: a darker base shows below and around the face
   * so it reads as a raised block, with a light top edge catching the light.
   * Pass `led` to give the key a small indicator light above its label.
   */
  private key(label: string | Binding<string>, command: BoomboxCommand, led?: Binding<string>): UINode {
    const children: UINode[] = [];
    if (led) {
      children.push(View({
        style: { width: px(8), height: px(3), borderRadius: px(1), marginBottom: px(2), backgroundColor: led },
      }));
    }
    children.push(Text({
      text: label,
      style: { color: COLORS.keyText, fontSize: px(12), fontWeight: 'bold', textAlign: 'center' },
    }));

    return Pressable({
      onClick: (player: Player) => this.send(command, player),
      style: {
        width: px(48),
        height: px(34),
        borderRadius: px(4),
        backgroundColor: COLORS.keyBase,
        paddingTop: px(1),
        paddingHorizontal: px(1),
        paddingBottom: px(5),
      },
      children: View({
        style: {
          flexGrow: 1,
          borderRadius: px(3),
          backgroundColor: COLORS.keyFace,
          borderTopWidth: px(2),
          borderColor: COLORS.keyHighlight,
          justifyContent: 'center',
          alignItems: 'center',
        },
        children,
      }),
    });
  }

  // ---- Behavior ----

  start() {
    const courtId = this.props.courtId;
    this.standbyDim = Math.min(1, Math.max(0, this.props.standbyDim));
    this.setDimLevel(this.dimLevel); // apply the property's darkness right away
    console.log(`BoomboxPanel v${PANEL_VERSION}: scale ${PANEL_SCALE}, font ${LCD_FONT ?? 'default'}, court '${courtId}', standbyDim ${this.standbyDim}, starting dimmed`);

    // Standby dimming follows the Court gate
    this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, (data) => {
      if (data.courtId !== courtId) return;
      console.log(`BoomboxPanel: court '${courtId}' ${data.active ? 'active, waking panel' : 'idle, dimming panel'}`);
      this.fadeTo(data.active ? 0 : DIM_STEPS);
    });
    this.sendNetworkBroadcastEvent(CourtEvents.requestState, { courtId });

    const boombox = this.props.boombox;
    if (!boombox) {
      console.warn('BoomboxPanel: no boombox assigned, buttons will do nothing.');
      return;
    }

    this.connectLocalEvent(boombox, BoomboxStateEvent, (state) => {
      const labels = { playing: 'PLAY >', paused: 'PAUSE ||', stopped: 'READY', rewinding: 'SKIP >>' };
      this.statusText.set(labels[state.status]);

      let prefix = '--  ';
      let name = state.status === 'rewinding' ? 'SEEKING' : 'PRESS PLAY';
      if (state.trackNumber > 0) {
        prefix = `${pad2(state.trackNumber)}  `;
        name = state.trackName.replace(/\s+/g, ' ').trim().toUpperCase(); // "A  - B" -> "A - B"
      }
      this.setTrackLine(prefix, name);

      this.updateVolume(state.volume);

      const playing = state.status === 'playing';
      this.playLabel.set(playing ? 'STOP' : 'PLAY');
      this.playLed.set(playing ? COLORS.ledPlay : COLORS.ledOff);
      this.updateBeat(state.status, `${state.trackNumber}:${state.trackName}`, state.bpm ?? 0);
    });

    // Ask for the current state in case the boombox started first
    this.send('requestState');
  }

  /**
   * Steps the standby overlay toward `target` (0 = lit, DIM_STEPS = fully
   * dimmed), one level per tick. A new target mid-fade just turns it around.
   */
  private fadeTo(target: number) {
    this.dimTarget = target;
    if (this.dimTimer !== null || this.dimLevel === target) return;
    const stepMs = target < this.dimLevel ? WAKE_STEP_MS : SLEEP_STEP_MS;
    this.dimTimer = this.async.setInterval(() => {
      if (this.dimLevel === this.dimTarget) {
        this.async.clearInterval(this.dimTimer!);
        this.dimTimer = null;
        return;
      }
      this.setDimLevel(this.dimLevel + (this.dimTarget > this.dimLevel ? 1 : -1));
    }, stepMs);
  }

  private setDimLevel(level: number) {
    this.dimLevel = level;
    this.dimShade.set(shade((this.standbyDim * level) / DIM_STEPS));
  }

  /**
   * Shows the track line. If the name doesn't fit, it holds on the start for a
   * moment, then scrolls through and loops. Only restarts when the text changes,
   * so volume presses don't reset the scroll.
   */
  private setTrackLine(prefix: string, name: string) {
    const key = prefix + name;
    if (key === this.lineKey) return;
    this.lineKey = key;
    if (this.marqueeTimer !== null) {
      this.async.clearInterval(this.marqueeTimer);
      this.marqueeTimer = null;
    }

    const room = LCD_LINE_CHARS - prefix.length;
    if (name.length <= room) {
      this.detailText.set(key);
      return;
    }

    const loop = name + MARQUEE_GAP;
    const strip = loop + loop;
    let step = 0;
    const show = () => {
      const offset = Math.max(0, step - MARQUEE_HOLD_STEPS) % loop.length;
      this.detailText.set(prefix + strip.slice(offset, offset + room));
      step = offset === loop.length - 1 ? 0 : step + 1; // back to the hold after a full lap
    };
    show();
    this.marqueeTimer = this.async.setInterval(show, MARQUEE_STEP_MS);
  }

  private updateVolume(volume: number) {
    const pct = Math.round(volume * 100);
    this.volumeText.set(pad2(Math.min(pct, 99)));
    const lit = Math.round(volume * VOL_SEGMENTS);
    this.volSegs.forEach((seg, i) => {
      let color = COLORS.lcdGhost;
      if (i < lit) color = i >= 8 ? COLORS.neonMagenta : i >= 6 ? COLORS.neonYellow : COLORS.lcdOn;
      seg.set(color);
    });
  }

  /**
   * Starts/stops the speaker beat when playback actually changes (status, track
   * or tempo); volume-only updates leave it running. Keeps a clock of how far
   * into the current track we are, so the beat stays in step across pause/resume.
   */
  private updateBeat(status: string, trackKey: string, bpm: number) {
    const key = `${status}|${trackKey}|${bpm}`;
    if (key === this.lastStatus) return;
    this.lastStatus = key;
    this.stopBeat();

    const now = Date.now();
    if (status === 'playing') {
      if (trackKey !== this.trackKey || !this.hasPosition) {
        this.trackKey = trackKey;       // new tape: the beat starts now
        this.trackStartMs = now;
      } else {
        this.trackStartMs = now - this.pausedElapsedMs; // resume where we paused
      }
      this.hasPosition = true;
      this.bpm = bpm;
      if (bpm > 0) {
        this.kickSpeakers();             // land the first beat right away
        this.scheduleBeat();
      }
      // no BPM for this track: speakers stay still rather than guess
      return;
    }

    if (status === 'paused' && this.hasPosition) {
      this.pausedElapsedMs = now - this.trackStartMs;
    } else {
      this.hasPosition = false;          // seeking / stopped: tape is out
    }
    this.setRing(false);
  }

  private stopBeat() {
    if (this.beatTimer !== null) {
      this.async.clearTimeout(this.beatTimer);
      this.beatTimer = null;
    }
  }

  /**
   * Beat clock. Each kick is timed from the track's start (not from the previous
   * kick), so timer delays never pile up as drift.
   */
  private scheduleBeat() {
    const kickMs = (60000 / this.bpm) * Math.max(1, KICK_EVERY_BEATS);
    const elapsed = Date.now() - this.trackStartMs;
    const next = Math.floor(elapsed / kickMs) + 1;
    const delay = Math.max(1, next * kickMs - elapsed);

    this.beatTimer = this.async.setTimeout(() => {
      this.beatTimer = null;
      this.kickSpeakers();
      this.scheduleBeat();
    }, delay);
  }

  /** Push the speaker rings out, then snap them back a moment later. */
  private kickSpeakers() {
    this.setRing(true);
    if (this.ringTimer !== null) this.async.clearTimeout(this.ringTimer);
    this.ringTimer = this.async.setTimeout(() => {
      this.ringTimer = null;
      this.setRing(false);
    }, RING_KICK_MS);
  }

  private ringPushed = false;

  private setRing(pushed: boolean) {
    if (pushed === this.ringPushed) return;
    this.ringPushed = pushed;
    this.ringRest.set(pushed ? 'none' : 'flex');
    this.ringPush.set(pushed ? 'flex' : 'none');
  }

  private send(command: BoomboxCommand, player?: Player) {
    if (!this.props.boombox) return;
    this.sendLocalEvent(this.props.boombox, BoomboxCommandEvent, {
      command,
      playerName: player ? player.name.get() : '',
    });
  }
}
Component.register(BoomboxPanel);