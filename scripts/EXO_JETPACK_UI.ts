// EXO_JETPACK_MOBILE_UI — v1.4
//
// On-screen LEFT / RIGHT thruster buttons for mobile players wearing the
// EXO_JETPACK. Replaces Horizon's built-in secondary buttons on mobile,
// because the phone ignores preferredButtonPlacement and drew one of them
// over the movement joystick (see EXO_JETPACK v1.9 / v1.10).
//
// SETUP (Desktop Editor):
//   1. Add a Custom UI gizmo to the world.
//   2. Set its Display mode to "Screen Overlay".
//   3. Set its Input mode to "Interactive, non-blocking" so the joystick,
//      camera drag and other buttons keep working around it.
//   4. Attach this script to that gizmo (default/server execution is fine).
//   5. Drag the gizmo into EXO_JETPACK's `thrusterUI` prop.
//   6. Import EXO_THRUSTER_LEFT_ICON.png / EXO_THRUSTER_RIGHT_ICON.png as
//      texture assets and drag them into `leftIcon` / `rightIcon`.
//      If a slot is empty that button falls back to a text label.
//   One UI gizmo can serve any number of jetpacks.
//
// LAYOUT: tune with the props below, no code edits needed. Each button is
// placed by its CENTER: leftButtonX / rightButtonX are % of screen width from
// the left edge; bottomPercent is the gap under both buttons, % of height.
//
// Changelog:
//   v1.0  Initial: two hold-to-thrust buttons (L / R), shown per player only
//         while that player wears a jetpack on a mobile device. Press state
//         lights the button. Hiding the panel always releases both thrusters.
//   v1.1  Thruster icons: `leftIcon` / `rightIcon` texture props, drawn as
//         white images that tint cyan while held. Text label is now only a
//         fallback when no texture is assigned.
//   v1.2  Panel was not appearing. Show/hide now uses per-player entity
//         visibility (setVisibilityForPlayers) instead of a style binding,
//         and the panel is hidden from everyone at start. Removed the icon
//         tint binding (icon stays white; the button fill shows press).
//         Added logs for start, show/hide, presses and icon textures.
//         Tip: one texture can go in both icon slots.
//   v1.3  Smaller buttons (about the size of the jump button) placed
//         separately along the bottom of the screen: L just right of the
//         joystick, R just left of the grab button. Replaced
//         buttonGap / rightPercent / topPercent with leftButtonX,
//         rightButtonX and bottomPercent.
//   v1.4  Also shown on DESKTOP / WEB so every non-VR player sees the same
//         thruster icons. On desktop the buttons are labeled F / G and
//         light up when those keys are held (JetpackThrusterState).
//         Needs EXO_JETPACK_EVENTS v1.1.

import { Component, Player, Entity, PropTypes, TextureAsset, PlayerVisibilityMode } from 'horizon/core';
import { UIComponent, UINode, View, Text, Pressable, Binding, Image, ImageSource } from 'horizon/ui';
import { JetpackThrusterInput, JetpackMobileUIShow, JetpackThrusterState } from 'EXO_JETPACK_EVENTS';

const EXO_JETPACK_MOBILE_UI_VERSION = '1.4';

const IDLE_COLOR = '#28373C';
const PRESSED_COLOR = '#00C8E0';

export class EXO_JETPACK_MOBILE_UI extends UIComponent<typeof EXO_JETPACK_MOBILE_UI> {
  static propsDefinition = {
    // Thruster images (import the PNGs as texture assets).
    leftIcon: { type: PropTypes.Asset },
    rightIcon: { type: PropTypes.Asset },
    // Button diameter in UI pixels.
    // (150 drew ~1.6x the jump button on an iPhone; 95 ~ matches it.)
    buttonSize: { type: PropTypes.Number, default: 95 },
    // Center of the LEFT thruster button, % of screen width from the left.
    leftButtonX: { type: PropTypes.Number, default: 30 },
    // Center of the RIGHT thruster button, % of screen width from the left.
    rightButtonX: { type: PropTypes.Number, default: 57 },
    // Gap below both buttons, % of screen height from the bottom edge.
    bottomPercent: { type: PropTypes.Number, default: 4 },
    // 0..1 overall opacity of the buttons.
    buttonOpacity: { type: PropTypes.Number, default: 0.85 },
  };

  // Full-screen overlay canvas.
  panelWidth = 1920;
  panelHeight = 1080;

  // Per-player state (bindings are set per player, so each phone only sees
  // its own panel and its own press highlights).
  private leftColor = new Binding<string>(IDLE_COLOR);
  private rightColor = new Binding<string>(IDLE_COLOR);
  // Key hints under the buttons ('F' / 'G' on desktop, '' on mobile).
  private leftKey = new Binding<string>('');
  private rightKey = new Binding<string>('');

  // player.id -> jetpack entity that should receive that player's input
  private jetpackFor = new Map<number, Entity>();
  // Players who can currently see the panel.
  private shownTo = new Map<number, Player>();

  override preStart() {
    this.connectNetworkEvent(this.entity, JetpackMobileUIShow, (data) => {
      console.log(`EXO_JETPACK_MOBILE_UI: ${data.show ? 'SHOW' : 'HIDE'} for player ${data.player.id}`);
      if (data.show) {
        this.jetpackFor.set(data.player.id, data.jetpack);
        this.shownTo.set(data.player.id, data.player);
        this.leftKey.set(data.showKeys ? 'F' : '', [data.player]);
        this.rightKey.set(data.showKeys ? 'G' : '', [data.player]);
      } else {
        // Release both sides before hiding so nobody is left thrusting.
        this.sendThruster(data.player, 'left', false);
        this.sendThruster(data.player, 'right', false);
        this.jetpackFor.delete(data.player.id);
        this.shownTo.delete(data.player.id);
      }
      this.applyVisibility();
    });

    // Keyboard presses on desktop light the matching button.
    this.connectNetworkEvent(this.entity, JetpackThrusterState, (data) => {
      const color = data.side === 'left' ? this.leftColor : this.rightColor;
      color.set(data.active ? PRESSED_COLOR : IDLE_COLOR, [data.player]);
    });
  }

  override start() {
    console.log(`EXO_JETPACK_MOBILE_UI started (v${EXO_JETPACK_MOBILE_UI_VERSION}), ` +
      `leftIcon=${this.props.leftIcon ? 'set' : 'EMPTY'}, rightIcon=${this.props.rightIcon ? 'set' : 'EMPTY'}`);
    this.applyVisibility(); // hidden from everyone until a jetpack asks
  }

  private applyVisibility() {
    const players = Array.from(this.shownTo.values());
    this.entity.visible.set(true);
    this.entity.setVisibilityForPlayers(players, PlayerVisibilityMode.VisibleTo);
  }

  initializeUI(): UINode {
    const size = this.props.buttonSize;

    return View({
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
      },
      children: [
        this.placed(this.props.leftButtonX, size, this.leftKey,
          this.thrusterButton('left', 'L', this.leftColor, this.props.leftIcon, size)),
        this.placed(this.props.rightButtonX, size, this.rightKey,
          this.thrusterButton('right', 'R', this.rightColor, this.props.rightIcon, size)),
      ],
    });
  }

  // Positions one button by its horizontal center along the bottom edge,
  // with its key hint (desktop only) just below it.
  private placed(centerXPercent: number, size: number, keyLabel: Binding<string>, child: UINode): UINode {
    const labelH = Math.round(size * 0.3);
    return View({
      style: {
        position: 'absolute',
        left: `${centerXPercent}%`,
        bottom: `${this.props.bottomPercent}%`,
        marginLeft: -size / 2,
        width: size,
        height: size + labelH,
        flexDirection: 'column',
        alignItems: 'center',
      },
      children: [
        child,
        Text({
          text: keyLabel,
          style: {
            height: labelH,
            fontSize: Math.round(size * 0.22),
            fontWeight: 'bold',
            color: '#FFFFFF',
            textAlign: 'center',
          },
        }),
      ],
    });
  }

  private thrusterButton(
    side: 'left' | 'right',
    label: string,
    color: Binding<string>,
    icon: any,
    size: number
  ): UINode {
    const texture = icon ? (icon as any).as?.(TextureAsset) ?? icon : null;

    const content: UINode[] = texture
      ? [
          Image({
            source: ImageSource.fromTextureAsset(texture),
            style: {
              width: size * 0.78,
              height: size * 0.78,
            },
          }),
        ]
      : [
          Text({
            text: label,
            style: { fontSize: Math.round(size * 0.42), fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center' },
          }),
          Text({
            text: 'THRUST',
            style: { fontSize: Math.round(size * 0.13), fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center' },
          }),
        ];

    return Pressable({
      onPress: (player: Player) => {
        color.set(PRESSED_COLOR, [player]);
        this.sendThruster(player, side, true);
      },
      onRelease: (player: Player) => {
        this.sendThruster(player, side, false);
      },
      style: {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        borderWidth: 4,
        borderColor: '#FFFFFF',
        opacity: this.props.buttonOpacity,
        justifyContent: 'center',
        alignItems: 'center',
      },
      children: content,
    });
  }

  private sendThruster(player: Player, side: string, pressed: boolean) {
    if (!pressed) {
      // Keep the highlight in sync even when released by a hide.
      (side === 'left' ? this.leftColor : this.rightColor).set(IDLE_COLOR, [player]);
    }
    const jetpack = this.jetpackFor.get(player.id);
    if (!jetpack) return;
    if (pressed) console.log(`EXO_JETPACK_MOBILE_UI: ${side} pressed`);
    this.sendNetworkEvent(jetpack, JetpackThrusterInput, { player, side, pressed });
  }
}

Component.register(EXO_JETPACK_MOBILE_UI);