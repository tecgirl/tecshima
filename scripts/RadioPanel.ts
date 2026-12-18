/**
 * RadioPanel v1.6.0
 *
 * A mid-century table radio faceplate, built on the Custom UI Gizmo. Walnut
 * cabinet, woven gold grille cloth, a backlit cream FM dial with a red needle,
 * a green "magic eye" tuning tube and two brass knobs (power is on the volume
 * knob, as on most radios of the time).
 *
 *   [ grille cloth ]  [  88  92  96  100  104  108   ]
 *   [              ]  [  |....|....|..▌.|....|....|   ]
 *   [  TECSHIMA    ]  [  96.5  KTEC JAZZ           (o)]
 *   [              ]   MODEL 58 FM
 *   [              ]       .·'''·.         .·'''·.
 *   [              ]       ( o )       OFF ( o )
 *   [              ]       TUNING        - VOLUME +
 *
 * VR: point the controller laser at a control and pull the trigger.
 * Mobile / desktop: tap or click it.
 *   - Tuning knob: press to tune to the next station. Its pointer turns with
 *     the dial needle.
 *   - Volume knob: left half turns down, right half turns up. Turning down past
 *     the lowest level clicks the radio OFF (pointer on the OFF mark, ring
 *     dark); turning up from OFF clicks it back ON. The pointer and the ring of
 *     lights show the level. (The click logic lives in Radio 1.1.0.)
 *
 * Setup: put this script on a Custom UI Gizmo and set `radio` to the entity
 * that has the Radio script. Keep the gizmo's scale at 1,1,1 (scaling the gizmo
 * misaligns the press areas) and resize with PANEL_SCALE below instead.
 * Standby (useGate, on by default): the panel sits dark until TreehouseVisibility
 * reports gate `gateId` ('treehouse') occupied, and goes dark again when the
 * treehouse empties (`standbyDim` sets how dark). Off = always lit.
 *
 * If a press gets no answer from the radio within a second, the console
 * says so and lists what to check.
 *
 * What moves (all with the methods BoomboxPanel proved safe: background-color,
 * text and display bindings only, no animated bindings):
 *   - Needle: one background-color binding per dial slot (0.5 MHz apart); only
 *     the needle's slot is red. While tuning it sweeps to the new station and
 *     hunts back and forth around it until the static stops.
 *   - Magic eye: glows green while playing, flickers while tuning, dark when off.
 *   - Lighting: only the dial window is backlit. The cabinet, grille and knobs
 *     sit at bodyLight (default 0.6) of the dial's brightness, so the panel
 *     reads as a wooden set with a lit dial rather than one glowing slab. When
 *     the radio is off the dial drops to the same level as the body.
 *   - Dial lamp: the dial is warmly lit while on and goes dull when off.
 *   - Station names too long for the dial scroll through, as in BoomboxPanel.
 *
 * Changelog
 * 1.6.0  Shows itself only to players inside the treehouse (hideOutside, on by
 *        default, needs useGate and TreehouseVisibility with the matching
 *        gateId). Horizon ignores entity visibility on Custom UI, so the
 *        treehouseOnly tag couldn't hide the panel; it now hides its own
 *        contents per player from TreehouseVisibility's list of who is inside.
 *        A press also wakes the panel from standby.
 * 1.5.1  Performance: the panel only updates what actually changed (the volume
 *        knob used to rewrite all 22 of its lights and pointer dots on every
 *        update), the dial scale and needle are drawn with 82 fewer views, the
 *        grille weave with 12 fewer, and the tuning sweep steps every 90 ms
 *        instead of 60 ms. No more "no answer" warning for the start-up state
 *        request (the radio stays quiet until the treehouse gate wakes it).
 *        Minus and plus are now printed in the VOLUME caption itself, so they
 *        share its line and spacing. Experiment: a hidden first press area
 *        (FOCUS_DECOY) to find out what the underline under the first control is.
 * 1.5.0  Only the dial lights up: the dial is drawn above the body shade with its
 *        own shade, and the rest of the panel sits at the new bodyLight property
 *        (0..1, default 0.6). Plus and minus beside VOLUME are pixel-aligned and
 *        centered on the caption. Removed the beat flare on the magic eye (and
 *        its beat clock) and the labelTune property. Pairs with Radio 1.2.0.
 * 1.4.1  The dial is blank while the radio is off: no needle and no frequency /
 *        station readout (the printed scale stays, unlit). Both come back when
 *        it's switched on; the next tuning sweep still starts from the station
 *        it was on.
 * 1.4.0  Power moved onto the volume knob (needs Radio 1.1.0): the knob has an
 *        OFF mark at the start of its arc, the pointer rests there and the ring
 *        goes dark while off. Rocker, pilot jewel and their bindings removed;
 *        the bottom row is just the tuning and volume knobs.
 * 1.3.3  Rocker state is unmistakable: the selected side's label prints strong
 *        (ON in red, OFF in dark brown) and the other side's label fades. Before,
 *        the raised ON half looked brighter, so OFF read as ON.
 * 1.3.2  Tuning knob turns smoothly: no tick ring, and its pointer has one
 *        position per needle position (41) instead of 21. Power rocker cleaned
 *        up: both halves are the same shape with labels on the same line; the
 *        pressed side is shown by shading only, not by shifting.
 * 1.3.1  Power is now a wide, flat ON | OFF rocker bar (cream halves, the active
 *        side pressed in) with the pilot light above it, instead of the bat
 *        toggle. Press areas are fully transparent (0.01 black showed as faint
 *        boxes around the controls).
 * 1.3.0  Power is a metal bat-handle toggle switch (up = ON with the amber pilot
 *        light, down = OFF); tuning is a brass knob whose pointer follows the
 *        dial needle, sweeping with it while the static plays. Push-keys removed,
 *        along with the labelPower property (labelTune now names the tuning knob).
 * 1.2.0  Push-keys and one volume knob. POWER and TUNING are cream push-keys
 *        that stay pushed in while active (POWER while playing, TUNING while
 *        the static plays). VOL down/up are now one large brass knob: left half
 *        turns down, right half turns up; its pointer and an 11-light ring show
 *        the level (replaces the volume dots). All press areas are invisible
 *        layers above the shade, drawn over the visuals, so the whole panel
 *        dims with one shade again. labelVolDown/labelVolUp properties removed.
 *        Removed the STEREO / PAUSE status word from the dial; the readout line
 *        has room for a few more characters (READOUT_CHARS 27).
 * 1.1.1  Fix: knobs didn't respond. The dimming shade was drawn over them and
 *        caught the presses. The knobs now sit above the shade (each with its
 *        own shade inside its press area), and the shade is removed entirely
 *        at full brightness. The POWER pilot light moved from beside the label
 *        into the knob's cap (it showed as a stray mark after the first label).
 * 1.1.0  Customizing: brightness, brandName, modelText, showVersion and the four
 *        knob labels are now properties. Knob labels default to SOFTER / POWER /
 *        TUNING / LOUDER (the "VOL -" label drew a stray underscore).
 * 1.0.0  First version, based on BoomboxPanel 3.9.1 and paired with Radio 1.0.0.
 *        Standby follows the treehouse gate (useGate, gateId 'treehouse').
 */
import { Component, Player, PropTypes } from 'horizon/core';
import { UIComponent, UINode, View, Text, Pressable, Binding } from 'horizon/ui';
import { RadioCommand, RadioCommandEvent, RadioStateEvent, RadioStatus, FM_MIN, FM_MAX } from 'Radio';
import { CourtEvents } from 'CourtEvents';
import { TreehouseEvents } from 'TreehouseVisibility';

const PANEL_VERSION = '1.6.0';

/** Defaults for the text properties (change them in the Properties panel). */
const BRAND_NAME = 'TECSHIMA';
const MODEL_TEXT = 'MODEL 58  FM';
const TUNE_LABEL = 'TUNING';
const VOLUME_CAPTION = '-    VOLUME    +';

/** Render resolution (1 = 460 x 150 px). 2 is the value confirmed to render. */
const PANEL_SCALE = 2;

/** Monospace font for the dial readout. Set to null if the panel fails to draw. */
const DIAL_FONT: string | null = 'Roboto-Mono';

/** Standby dimming (same as BoomboxPanel 3.9.1). */
const STANDBY_DIM = 0.9; // nearly black: reads as switched off
const shade = (alpha: number) => `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
const DIM_STEPS = 6;
const WAKE_STEP_MS = 60;
const SLEEP_STEP_MS = 200;

/** Needle sweep while tuning. */
const TUNE_STEP_MS = 90;      // one needle move per step
const TUNE_SWEEP_STEPS = 10;  // a sweep of any length arrives in about this many steps (~0.9 s)
const STATIC_TEXT = '~ ~ ~ ~ ~';

/** Characters that fit on the dial readout line, frequency included. */
const READOUT_CHARS = 27;
const MARQUEE_STEP_MS = 300;
const MARQUEE_HOLD_STEPS = 6;
const MARQUEE_GAP = '    ';

/** Knob pointers sweep from -KNOB_ARC_DEG (min) to +KNOB_ARC_DEG (max). */
const KNOB_ARC_DEG = 135;
const VOL_STEPS = 11;   // volume knob positions: 0 = OFF, 1..10 = 10%..100%
const TUNE_STEPS = Math.round((FM_MAX - FM_MIN) * 2) + 1; // one pointer position per needle position (41)

// ---- Geometry (base units, before PANEL_SCALE) ----
const PANEL_W = 460;
const PANEL_H = 150;
const CAB_BORDER = 4;
const CAB_PAD = 10;
const GRILLE_W = 150;
const GAP = 12;
const FACE_W = PANEL_W - 2 * CAB_BORDER - 2 * CAB_PAD - GRILLE_W - GAP; // 270
const DIAL_BORDER = 2;
const DIAL_PAD = 7;
const SCALE_W = FACE_W - 2 * DIAL_BORDER - 2 * DIAL_PAD; // 252
const DIAL_SLOTS = Math.round((FM_MAX - FM_MIN) * 2) + 1;  // 41 slots, 0.5 MHz apart
const SLOT_W = SCALE_W / DIAL_SLOTS;
const DIAL_LABELS = [88, 92, 96, 100, 104, 108];
const LABEL_W = 16;
const DIAL_H = 54;         // dial window height (it's drawn in its own layer)
// Bottom row: toggle switch, tuning knob, volume knob
const BOTTOM_H = 48;
const BOTTOM_PAD = 30;     // side padding of the row
const KNOB_AREA_W = 72;    // each knob area
const KA_CX = KNOB_AREA_W / 2; // knob center inside its area
const KA_CY = 21;
const RING_R = 19;         // ring of lights / ticks around a knob
const RING_DOT = 3;
const KNOB_D = 28;
const POINTER_R = 8.5;     // pointer dot distance from the knob center
const POINTER_D = 4;
const CAPTION_Y = 39;      // TUNING / VOLUME captions under the knobs
const HIT = 'rgba(0, 0, 0, 0)'; // invisible press areas

/**
 * Experiment for the small underline under the first control. If it's the
 * marker Horizon draws under the first focusable item, this hidden press area
 * (tucked under the grille, does nothing) becomes the first item and the line
 * goes with it. Set to false to remove the experiment.
 */
const FOCUS_DECOY = true;

const px = (n: number) => Math.round(n * PANEL_SCALE);
const dialFont = DIAL_FONT ? ({ fontFamily: DIAL_FONT } as any) : {};

const COLORS = {
  walnut: '#6B4226',       // cabinet veneer
  walnutDark: '#3E2414',   // cabinet edge / grille frame
  walnutLight: '#8A5A36',  // bevel catching the light
  cloth: '#B49B6B',        // woven gold grille cloth
  clothWeave: '#9C8457',   // darker threads
  clothWeaveLight: '#C4AD7E',
  brass: '#C9A25A',
  brassDark: '#8A6A32',
  brassLight: '#E8C987',
  dialLit: '#F4E6C2',      // backlit dial glass
  dialDim: '#BFB290',      // dial with the lamp off
  dialInk: '#4A3423',      // printed numbers and ticks
  needle: '#D2421E',       // red needle
  none: 'rgba(0, 0, 0, 0)',
  eyeRim: '#141110',
  eyeOff: '#10241A',
  eyeDim: '#1F6E3F',
  eyeGlow: '#33B866',
  eyeFlash: '#9CFFBE',
  print: '#E9DCC0',        // cream lettering on the walnut
  volOff: '#4E3320',
  volOn: '#E8C987',
};

/** Point on a knob's arc for position i of `steps`, as offsets from center. */
const arcPoint = (i: number, steps: number, r: number) => {
  const deg = -KNOB_ARC_DEG + (2 * KNOB_ARC_DEG * i) / (steps - 1);
  const rad = (deg * Math.PI) / 180;
  return { x: r * Math.sin(rad), y: -r * Math.cos(rad) };
};

const fmtFreq = (f: number) => {
  const s = f.toFixed(1);
  return s.length < 5 ? ` ${s}` : s; // " 96.5" / "103.7" keep the name column steady
};
const freqToSlot = (f: number) => Math.max(0, Math.min(DIAL_SLOTS - 1, Math.round((f - FM_MIN) * 2)));
const slotToFreq = (i: number) => FM_MIN + i * 0.5;

class RadioPanel extends UIComponent<typeof RadioPanel> {
  static propsDefinition = {
    radio: { type: PropTypes.Entity }, // the entity that has the Radio script
    useGate: { type: PropTypes.Boolean, default: true },     // dim while nobody is near
    gateId: { type: PropTypes.String, default: 'treehouse' }, // the ProximityGate's id
    hideOutside: { type: PropTypes.Boolean, default: true },  // with useGate: only players inside see the panel
    standbyDim: { type: PropTypes.Number, default: STANDBY_DIM }, // 0 = no dim, 1 = black

    // Customizing
    brightness: { type: PropTypes.Number, default: 1 },             // overall brightness: 1 = full, 0.5 = half
    bodyLight: { type: PropTypes.Number, default: 0.6 },            // wood/grille/knobs vs. the lit dial: 1 = same, 0.4 = much darker
    brandName: { type: PropTypes.String, default: BRAND_NAME },     // brass badge on the grille ('' hides the text)
    modelText: { type: PropTypes.String, default: MODEL_TEXT },     // small print under the dial ('' to hide)
    showVersion: { type: PropTypes.Boolean, default: true },        // adds "v1.x.x" to the small print
  };

  panelWidth = px(PANEL_W);
  panelHeight = px(PANEL_H);

  private readout = new Binding<string>(' ');
  private dialLamp = new Binding<string>(COLORS.dialDim);
  private eyeColor = new Binding<string>(COLORS.eyeOff);
  private needleSlots = Array.from({ length: DIAL_SLOTS }, () => new Binding<string>(COLORS.none));
  // Volume knob: ring lights and pointer positions
  private volRing = Array.from({ length: VOL_STEPS }, () => new Binding<string>(COLORS.volOff));
  private volPointer = Array.from({ length: VOL_STEPS }, (_, i) => new Binding<string>(i === 0 ? COLORS.walnutDark : COLORS.none));
  // Tuning knob pointer positions (follow the needle)
  private tunePointer = Array.from({ length: TUNE_STEPS }, (_, i) => new Binding<string>(i === 0 ? COLORS.walnutDark : COLORS.none));
  // Customizable text (set from the properties on start)
  private brandText = new Binding<string>(BRAND_NAME);
  private modelLine = new Binding<string>(MODEL_TEXT);
  // Standby/brightness shade: declared last. Removed (display none) when fully
  // clear, so it can never sit over anything while the panel is at full brightness.
  private dimShade = new Binding<string>(shade(STANDBY_DIM));
  private shadeDisplay = new Binding<'flex' | 'none'>('flex');
  private shadeShown = true;
  // The dial's own shade (the dial is drawn above the body shade)
  private dialShade = new Binding<string>(shade(STANDBY_DIM));
  private dialShadeDisplay = new Binding<'flex' | 'none'>('flex');
  private dialShadeShown = true;
  // Per-player show/hide of the whole panel (declared last of the bindings)
  private panelShown = new Binding<'flex' | 'none'>('flex');
  private radioOn = false;
  private volLevel = 0;   // matches the bindings' starting state (OFF)
  private lampLit = false;

  private standbyDim = STANDBY_DIM;
  private brightness = 1;
  private bodyLight = 0.6;
  private dimLevel = DIM_STEPS;
  private dimTarget = DIM_STEPS;
  private dimTimer: number | null = null;

  private status: RadioStatus = 'off';
  private tunePointerIdx = 0;
  private ackTimer: number | null = null; // warns if the radio never answers a press

  // Needle
  private needleSlot = -1;   // slot currently drawn red
  private needleBase = -1;   // where the sweep has got to (the hunt wobbles around it)
  private tuneTarget = 0;
  private tuneStride = 1;
  private tuneTimer: number | null = null;
  private tuneTick = 0;

  // Magic eye
  private eyeNow: string = COLORS.eyeOff;

  // Readout marquee
  private lineKey = '';
  private marqueeTimer: number | null = null;



  initializeUI(): UINode {
    return View({
      style: {
        display: this.panelShown,
        width: '100%',
        height: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.walnut,
        borderRadius: px(16),
        borderWidth: px(CAB_BORDER),
        borderColor: COLORS.walnutDark,
        padding: px(CAB_PAD),
      },
      children: [
        ...(FOCUS_DECOY
          ? [Pressable({
              onClick: () => {},
              style: {
                position: 'absolute',
                left: px(CAB_PAD + 20),
                top: px(CAB_PAD + 20),
                width: px(20),
                height: px(20),
                backgroundColor: HIT,
              },
            })]
          : []),
        this.grille(),
        this.faceplate(),
        // Body shade: over the whole panel, border included.
        View({
          style: {
            display: this.shadeDisplay,
            position: 'absolute',
            top: -px(CAB_BORDER),
            left: -px(CAB_BORDER),
            right: -px(CAB_BORDER),
            bottom: -px(CAB_BORDER),
            borderRadius: px(16),
            backgroundColor: this.dimShade,
          },
        }),
        // The dial, drawn above the body shade so it can be lit on its own. Sits
        // exactly over the spacer at the top of the faceplate.
        View({
          style: {
            position: 'absolute',
            left: px(CAB_PAD + GRILLE_W + GAP),
            top: px(CAB_PAD),
            width: px(FACE_W),
            height: px(DIAL_H),
          },
          children: this.dial(),
        }),
        // Invisible press areas, drawn after (above) the shade so presses always
        // reach them. They line up exactly with the keys and knob drawn in the
        // faceplate's bottom row, which dims with the rest of the panel.
        View({
          style: {
            position: 'absolute',
            left: px(CAB_PAD + GRILLE_W + GAP),
            bottom: px(CAB_PAD),
            width: px(FACE_W),
            height: px(BOTTOM_H),
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: px(BOTTOM_PAD),
          },
          children: [
            this.hitArea('tune', px(KNOB_AREA_W)),
            View({
              style: { width: px(KNOB_AREA_W), height: px(BOTTOM_H), flexDirection: 'row' },
              children: [this.hitArea('volDown'), this.hitArea('volUp')],
            }),
          ],
        }),
      ],
    });
  }

  // ---- Look ----

  /** Woven gold grille cloth in a walnut frame, with a brass maker's badge. */
  private grille(): UINode {
    const inset = px(3);
    const horizontal = View({
      style: { position: 'absolute', top: inset, left: inset, right: inset, bottom: inset, justifyContent: 'space-evenly' },
      children: Array.from({ length: 16 }, () =>
        View({ style: { height: px(1), backgroundColor: COLORS.clothWeave } })),
    });
    const vertical = View({
      style: { position: 'absolute', top: inset, left: inset, right: inset, bottom: inset, flexDirection: 'row', justifyContent: 'space-evenly' },
      children: Array.from({ length: 20 }, () =>
        View({ style: { width: px(1), backgroundColor: COLORS.clothWeaveLight } })),
    });
    return View({
      style: {
        width: px(GRILLE_W),
        height: '100%',
        borderRadius: px(10),
        borderWidth: px(3),
        borderColor: COLORS.walnutDark,
        backgroundColor: COLORS.cloth,
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: px(12),
      },
      children: [
        vertical,
        horizontal,
        // Brass badge
        View({
          style: {
            backgroundColor: COLORS.brass,
            borderRadius: px(3),
            borderWidth: px(1),
            borderColor: COLORS.brassDark,
            paddingHorizontal: px(7),
            paddingVertical: px(1),
          },
          children: Text({ text: this.brandText, style: { color: COLORS.walnutDark, fontSize: px(8), fontWeight: 'bold' } }),
        }),
      ],
    });
  }

  private faceplate(): UINode {
    return View({
      style: {
        width: px(FACE_W),
        height: '100%',
        marginLeft: px(GAP),
        justifyContent: 'space-between',
      },
      children: [
        // Space for the dial (drawn in its own layer in initializeUI)
        View({ style: { height: px(DIAL_H) } }),
        // Small print
        View({
          style: { flexDirection: 'row', paddingHorizontal: px(3) },
          children: Text({ text: this.modelLine, style: { color: COLORS.print, fontSize: px(6) } }),
        }),
        // Switch + knobs (press areas laid over them in initializeUI)
        View({
          style: {
            height: px(BOTTOM_H),
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: px(BOTTOM_PAD),
          },
          children: [this.tuningKnob(), this.volumeKnob()],
        }),
      ],
    });
  }

  /** Backlit FM dial: frequency numbers, tick scale with needle, readout. */
  private dial(): UINode {
    const labels = DIAL_LABELS.map((mhz) => {
      const center = (freqToSlot(mhz) + 0.5) * SLOT_W;
      return View({
        style: { position: 'absolute', top: 0, left: px(center - LABEL_W / 2), width: px(LABEL_W) },
        children: Text({ text: `${mhz}`, style: { color: COLORS.dialInk, fontSize: px(7), textAlign: 'center', ...dialFont } }),
      });
    });

    // Ticks and needle positions are computed once, so each is a single view
    const slotX = (i: number, w: number) => px((i + 0.5) * SLOT_W) - Math.floor(w / 2);
    const ticks = Array.from({ length: DIAL_SLOTS }, (_, i) => {
      const h = i % 8 === 0 ? px(8) : i % 2 === 0 ? px(5) : px(2);
      return View({
        style: { position: 'absolute', left: slotX(i, px(1)), bottom: 0, width: px(1), height: h, backgroundColor: COLORS.dialInk },
      });
    });

    const baseline = View({
      style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: px(1), backgroundColor: COLORS.dialInk },
    });

    const needle = this.needleSlots.map((color, i) =>
      View({
        style: { position: 'absolute', left: slotX(i, px(2)), top: 0, bottom: -px(2), width: px(2), backgroundColor: color },
      }));

    return View({
      style: {
        height: '100%',
        backgroundColor: this.dialLamp,
        borderRadius: px(5),
        borderWidth: px(DIAL_BORDER),
        borderColor: COLORS.brass,
        paddingTop: px(3),
        paddingBottom: px(3),
        paddingHorizontal: px(DIAL_PAD),
      },
      children: [
        View({ style: { height: px(10) }, children: labels }),
        View({ style: { height: px(15) }, children: [...ticks, baseline, ...needle] }),
        // Readout: frequency + station, magic eye
        View({
          style: { flexDirection: 'row', alignItems: 'center', marginTop: px(4) },
          children: [
            View({
              style: { flexGrow: 1, marginRight: px(4) },
              children: Text({ text: this.readout, style: { color: COLORS.dialInk, fontSize: px(9.5), fontWeight: 'bold', ...dialFont } }),
            }),
            this.magicEye(),
          ],
        }),
        // The dial's own shade, over the glass and its brass rim
        View({
          style: {
            display: this.dialShadeDisplay,
            position: 'absolute',
            top: -px(DIAL_BORDER),
            left: -px(DIAL_BORDER),
            right: -px(DIAL_BORDER),
            bottom: -px(DIAL_BORDER),
            borderRadius: px(5),
            backgroundColor: this.dialShade,
          },
        }),
      ],
    });
  }

  /** 1950s tuning-indicator tube: a green glow in a dark rim. */
  private magicEye(): UINode {
    const size = px(13);
    return View({
      style: {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: COLORS.eyeRim,
        borderWidth: px(1),
        borderColor: COLORS.brassDark,
        padding: px(2),
      },
      children: View({ style: { flexGrow: 1, borderRadius: size / 2, backgroundColor: this.eyeColor } }),
    });
  }

  /**
   * Brass knob centered in a KNOB_AREA_W x BOTTOM_H area: shadow, knurled rim,
   * polished cap, and one pointer dot per position (only the active one is drawn).
   */
  private brassKnob(pointer: Binding<string>[]): UINode[] {
    const r = KNOB_D / 2;
    const dots = pointer.map((color, i) => {
      const pt = arcPoint(i, pointer.length, POINTER_R);
      return View({
        style: {
          position: 'absolute',
          left: px(r + pt.x - POINTER_D / 2),
          top: px(r + pt.y - POINTER_D / 2),
          width: px(POINTER_D),
          height: px(POINTER_D),
          borderRadius: px(POINTER_D / 2),
          backgroundColor: color,
        },
      });
    });
    const inset = (n: number, color: string) =>
      View({
        style: {
          position: 'absolute', top: px(n), left: px(n), right: px(n), bottom: px(n),
          borderRadius: px(r - n), backgroundColor: color,
        },
      });
    const disc = (dy: number, color: string, children: UINode[] = []) =>
      View({
        style: {
          position: 'absolute',
          left: px(KA_CX - r),
          top: px(KA_CY - r + dy),
          width: px(KNOB_D),
          height: px(KNOB_D),
          borderRadius: px(r),
          backgroundColor: color,
        },
        children,
      });
    return [
      disc(2, COLORS.walnutDark), // shadow
      disc(0, COLORS.brassDark, [
        inset(1, COLORS.brass),
        inset(2.5, COLORS.brassDark),
        inset(3.5, COLORS.brassLight),
        ...dots,
      ]),
    ];
  }

  /** Ring of small dots around a knob: bound colors (volume) or a fixed color (tuning). */
  private knobRing(count: number, color: (i: number) => string | Binding<string>): UINode[] {
    return Array.from({ length: count }, (_, i) => {
      const pt = arcPoint(i, count, RING_R);
      return View({
        style: {
          position: 'absolute',
          left: px(KA_CX + pt.x - RING_DOT / 2),
          top: px(KA_CY + pt.y - RING_DOT / 2),
          width: px(RING_DOT),
          height: px(RING_DOT),
          borderRadius: px(RING_DOT / 2),
          backgroundColor: color(i),
        },
      });
    });
  }

  private knobCaption(text: string | Binding<string>): UINode {
    return View({
      style: { position: 'absolute', left: 0, right: 0, top: px(CAPTION_Y) },
      children: Text({ text, style: { color: COLORS.print, fontSize: px(5.5), textAlign: 'center' } }),
    });
  }

  /** Tuning knob: no markings (a real tuning knob turns freely); the pointer follows the needle. */
  private tuningKnob(): UINode {
    return View({
      style: { width: px(KNOB_AREA_W), height: px(BOTTOM_H) },
      children: [
        ...this.brassKnob(this.tunePointer),
        this.knobCaption(TUNE_LABEL),
      ],
    });
  }

  /** Volume knob: OFF mark + 10-light level ring; minus and plus printed in the caption. */
  private volumeKnob(): UINode {
    return View({
      style: { width: px(KNOB_AREA_W), height: px(BOTTOM_H) },
      children: [
        ...this.knobRing(VOL_STEPS, (i) => this.volRing[i]).slice(1), // position 0 is the OFF mark
        View({
          style: { position: 'absolute', left: 0, width: px(19), top: px(30) },
          children: Text({ text: 'OFF', style: { color: COLORS.print, fontSize: px(5), fontWeight: 'bold', textAlign: 'right' } }),
        }),
        ...this.brassKnob(this.volPointer),
        this.knobCaption(VOLUME_CAPTION),
      ],
    });
  }

  /** Invisible press area. Fixed width if given, otherwise shares the row. */
  private hitArea(command: RadioCommand, width?: number): UINode {
    return Pressable({
      onClick: (player: Player) => this.send(command, player),
      style: width !== undefined
        ? { width, height: '100%', backgroundColor: HIT }
        : { flexGrow: 1, height: '100%', backgroundColor: HIT },
    });
  }

  // ---- Behavior ----

  start() {
    const gateId = this.props.gateId;
    this.standbyDim = Math.min(1, Math.max(0, this.props.standbyDim));
    this.brightness = Math.min(1, Math.max(0.1, this.props.brightness));
    this.bodyLight = Math.min(1, Math.max(0.1, this.props.bodyLight));
    this.applyText();
    this.dimLevel = this.dimTarget = this.props.useGate ? DIM_STEPS : 0; // no gate: start lit
    this.setDimLevel(this.dimLevel);
    console.log(`RadioPanel v${PANEL_VERSION}: scale ${PANEL_SCALE}, font ${DIAL_FONT ?? 'default'}, ${this.props.useGate ? `gate '${gateId}', standbyDim ${this.standbyDim}` : 'no gate (always lit)'}, ${DIAL_SLOTS} dial slots`);

    if (this.props.useGate) {
      // ProximityGate broadcasts on the CourtEvents channel; its "courtId" is the gate id
      this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, (data) => {
        if (data.courtId !== gateId) return;
        console.log(`RadioPanel: gate '${gateId}' ${data.active ? 'active, waking panel' : 'idle, dimming panel'}`);
        this.fadeTo(data.active ? 0 : DIM_STEPS);
      });
      if (this.props.hideOutside) {
        // Hidden for everyone until TreehouseVisibility says who is inside
        this.panelShown.set('none');
        this.connectNetworkBroadcastEvent(TreehouseEvents.occupants, ({ gateId: id, playerIds }) => {
          if (id !== gateId) return;
          const inside = new Set(playerIds);
          const players = this.world.getPlayers();
          const shown = players.filter((pl: Player) => inside.has(pl.id));
          const hidden = players.filter((pl: Player) => !inside.has(pl.id));
          if (shown.length) this.panelShown.set('flex', shown);
          if (hidden.length) this.panelShown.set('none', hidden);
        });
      }

      // Ask after every listener is connected
      this.sendNetworkBroadcastEvent(CourtEvents.requestState, { courtId: gateId });
    }

    const radio = this.props.radio;
    if (!radio) {
      console.warn('RadioPanel: no radio assigned, knobs will do nothing.');
      return;
    }

    this.connectLocalEvent(radio, RadioStateEvent, (s) => {
      if (this.ackTimer !== null) {
        this.async.clearTimeout(this.ackTimer);
        this.ackTimer = null;
      }
      this.status = s.status;
      const on = s.status === 'playing' || s.status === 'tuning';
      if (on !== this.lampLit) {
        this.lampLit = on;
        this.dialLamp.set(on ? COLORS.dialLit : COLORS.dialDim);
      }
      this.updateVolume(s.volume, on);

      const target = freqToSlot(s.frequency);
      if (s.status === 'tuning') {
        this.startTuning(target);
      } else {
        this.stopTuning();
        this.needleBase = target; // remembered, so the next sweep starts from here
        if (on) {
          this.setNeedle(target);
          const name = s.stationNumber > 0
            ? s.stationName.replace(/\s+/g, ' ').trim().toUpperCase()
            : 'NO STATIONS';
          this.setReadout(`${fmtFreq(s.frequency)}  `, name);
        } else {
          // Off: the dial goes blank (no needle, no readout)
          this.hideNeedle();
          this.clearReadout();
        }
      }

      this.updateEye(s.status);
      if (on !== this.radioOn) {
        this.radioOn = on;
        this.applyShades(); // the dial lights up / goes dark with the radio
      }
    });

    this.send('requestState');
  }

  /** Copies the text properties onto the panel. Empty text shows as blank. */
  private applyText() {
    const t = (s: string) => (s && s.trim() ? s.trim() : ' ');
    const model = [this.props.modelText?.trim(), this.props.showVersion ? `v${PANEL_VERSION}` : '']
      .filter((s) => s).join('  ');
    this.brandText.set(t(this.props.brandName));
    this.modelLine.set(t(model));
  }

  // ---- Brightness + standby dimming ----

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
    this.applyShades();
  }

  /**
   * Two shades: the body (cabinet, grille, knobs) and the dial. Lit, the body sits
   * at brightness x bodyLight and the dial at brightness (dial at body level while
   * the radio is off). In standby both fade to standbyDim (never brighter than lit).
   */
  private applyShades() {
    const t = this.dimLevel / DIM_STEPS;
    const mix = (lit: number) => lit + (Math.max(this.standbyDim, lit) - lit) * t;
    const bodyLit = 1 - this.brightness * this.bodyLight;
    const dialLit = this.radioOn ? 1 - this.brightness : bodyLit;

    const body = mix(bodyLit);
    this.dimShade.set(shade(body));
    const showBody = body > 0.001;
    if (showBody !== this.shadeShown) {
      this.shadeShown = showBody;
      this.shadeDisplay.set(showBody ? 'flex' : 'none');
    }

    const dial = mix(dialLit);
    this.dialShade.set(shade(dial));
    const showDial = dial > 0.001;
    if (showDial !== this.dialShadeShown) {
      this.dialShadeShown = showDial;
      this.dialShadeDisplay.set(showDial ? 'flex' : 'none');
    }
  }

  // ---- Needle ----

  /** Removes the needle from the dial (radio off). */
  private hideNeedle() {
    if (this.needleSlot >= 0) this.needleSlots[this.needleSlot].set(COLORS.none);
    this.needleSlot = -1;
  }

  /** Blanks the readout line and stops any scrolling name. */
  private clearReadout() {
    if (this.marqueeTimer !== null) {
      this.async.clearInterval(this.marqueeTimer);
      this.marqueeTimer = null;
    }
    this.lineKey = '';
    this.readout.set(' ');
  }

  /** Draws the needle in one slot (only two bindings change per move). */
  private setNeedle(slot: number) {
    if (slot === this.needleSlot) return;
    if (this.needleSlot >= 0) this.needleSlots[this.needleSlot].set(COLORS.none);
    this.needleSlot = slot;
    this.needleSlots[slot].set(COLORS.needle);

    // Tuning knob pointer turns with the needle
    const idx = Math.min(TUNE_STEPS - 1, slot); // same 41 positions as the needle
    if (idx !== this.tunePointerIdx) {
      this.tunePointer[this.tunePointerIdx].set(COLORS.none);
      this.tunePointerIdx = idx;
      this.tunePointer[idx].set(COLORS.walnutDark);
    }
  }

  /**
   * Sweeps the needle to the new station while the static plays, then hunts
   * a slot either side of it, like a hand settling on the signal. The readout
   * shows the frequency under the needle.
   */
  private startTuning(target: number) {
    this.tuneTarget = target;
    if (this.needleBase < 0) this.needleBase = target;
    this.tuneStride = Math.max(1, Math.ceil(Math.abs(target - this.needleBase) / TUNE_SWEEP_STEPS));
    if (this.tuneTimer !== null) return; // already running: just retarget

    if (this.marqueeTimer !== null) {
      this.async.clearInterval(this.marqueeTimer);
      this.marqueeTimer = null;
    }
    this.lineKey = ''; // so the station name is redrawn when tuning ends
    this.tuneTick = 0;

    const step = () => {
      const dist = this.tuneTarget - this.needleBase;
      let shown: number;
      if (dist !== 0) {
        const move = Math.min(this.tuneStride, Math.abs(dist));
        this.needleBase += dist > 0 ? move : -move;
        shown = this.needleBase;
      } else {
        const wobble = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
        shown = Math.max(0, Math.min(DIAL_SLOTS - 1, this.needleBase + wobble));
      }
      if (shown !== this.needleSlot) {
        this.setNeedle(shown);
        this.readout.set(`${fmtFreq(slotToFreq(shown))}  ${STATIC_TEXT}`);
      }

      // Eye flickers every other step
      if (this.tuneTick++ % 2 === 0) {
        const r = Math.random();
        this.setEye(r < 0.4 ? COLORS.eyeDim : r < 0.8 ? COLORS.eyeGlow : COLORS.eyeFlash);
      }
    };
    step();
    this.tuneTimer = this.async.setInterval(step, TUNE_STEP_MS);
  }

  private stopTuning() {
    if (this.tuneTimer !== null) {
      this.async.clearInterval(this.tuneTimer);
      this.tuneTimer = null;
    }
  }

  // ---- Readout ----

  /** Station line; long names hold, then scroll and loop (as BoomboxPanel). */
  private setReadout(prefix: string, name: string) {
    const key = prefix + name;
    if (key === this.lineKey) return;
    this.lineKey = key;
    if (this.marqueeTimer !== null) {
      this.async.clearInterval(this.marqueeTimer);
      this.marqueeTimer = null;
    }

    const room = READOUT_CHARS - prefix.length;
    if (name.length <= room) {
      this.readout.set(key);
      return;
    }

    const loop = name + MARQUEE_GAP;
    const strip = loop + loop;
    let step = 0;
    const show = () => {
      const offset = Math.max(0, step - MARQUEE_HOLD_STEPS) % loop.length;
      this.readout.set(prefix + strip.slice(offset, offset + room));
      step = offset === loop.length - 1 ? 0 : step + 1;
    };
    show();
    this.marqueeTimer = this.async.setInterval(show, MARQUEE_STEP_MS);
  }

  /** Off: pointer on the OFF mark, ring dark. On: pointer and ring at the level. */
  private updateVolume(volume: number, on: boolean) {
    const level = on ? Math.max(1, Math.min(VOL_STEPS - 1, Math.round(volume * (VOL_STEPS - 1)))) : 0;
    if (level === this.volLevel) return;
    const old = this.volLevel;
    this.volLevel = level;
    // Only the lights between the old and new level change, plus two pointer dots
    for (let i = Math.max(1, Math.min(old, level)); i <= Math.max(old, level); i++) {
      this.volRing[i].set(i <= level ? COLORS.volOn : COLORS.volOff);
    }
    this.volPointer[old].set(COLORS.none);
    this.volPointer[level].set(COLORS.walnutDark);
  }


  // ---- Magic eye ----

  private setEye(color: string) {
    if (color === this.eyeNow) return;
    this.eyeNow = color;
    this.eyeColor.set(color);
  }

  /** Steady glow while playing, dark when off; while tuning the sweep flickers it. */
  private updateEye(status: RadioStatus) {
    if (status === 'playing') this.setEye(COLORS.eyeGlow);
    else if (status !== 'tuning') this.setEye(COLORS.eyeOff);
  }

  private send(command: RadioCommand, player?: Player) {
    if (!this.props.radio) {
      console.warn(`RadioPanel: '${command}' pressed but the radio property is empty.`);
      return;
    }
    // Someone is clearly at the panel: wake it from standby
    if (command !== 'requestState' && this.props.useGate && this.dimTarget !== 0) this.fadeTo(0);
    if (command !== 'requestState' && this.ackTimer === null) {
      this.ackTimer = this.async.setTimeout(() => {
        this.ackTimer = null;
        console.warn(`RadioPanel: no answer from the radio to '${command}'. Check: (1) the panel's radio property ` +
          `is the entity with the Radio script, (2) the console shows "Radio v… started", (3) if useGate is on, ` +
          `"Radio: gate idle" means no gate '${this.props.gateId}' has reported a player (TreehouseVisibility gateId must match).`);
      }, 1500);
    }
    this.sendLocalEvent(this.props.radio, RadioCommandEvent, {
      command,
      playerName: player ? player.name.get() : '',
    });
  }
}
Component.register(RadioPanel);