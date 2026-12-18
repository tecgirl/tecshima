// ============================================================
// ZoomButton.ts — Binoculars zoom button (Custom UI, Screen Overlay)
// EXECUTION MODE: Local  (changed in 2.0.0 — was Default)
// VERSION: 2.1.0
//
// CHANGELOG
// 2.1.0 — No more entity wiring: removed the `binoculars` prop. Talks to
//         Nocs with same-device local broadcasts.
// 2.0.0 — Runs on the holder's device. BinocularsRespawn hands this gadget
//         to whoever picks up the binoculars, so presses and label changes
//         happen on-device with no server round trip (fixes slow taps and
//         slow label/icon changes). Talks to Nocs with LocalEvents.
//         Refined glyph: eyepiece caps, focus wheel, lens glints
//         (previewed in a browser render).
// 1.5.0 — New glyph in the classic binoculars-icon style: hollow lens rings
//         at the bottom, bodies and eyepieces above, hinge between.
// 1.4.0 — Glyph flipped; label text comes from Nocs.
// 1.3.0 — Shows the zoom level while zoomed.
// 1.2.0 — White silhouette on a dark circle; size/position props.
// 1.1.1 — Added logging.
// 1.1.0 — Icon drawn from UI shapes; removed texture `icon` prop.
// 1.0.0 — Initial: per-player button with texture icon.
// ============================================================
import * as hz from 'horizon/core';
import { UIComponent, UINode, View, Text, Pressable, Binding } from 'horizon/ui';
import { BinocularsLocalEvents } from './Nocs';

const VERSION = '2.1.0';
const TAG = `[ZoomButton v${VERSION}]`;

// ---- colors ----
const GLYPH     = '#FFFFFF';
const GLINT     = 'rgba(255, 255, 255, 0.55)';
const BUTTON_BG = 'rgba(0, 0, 0, 0.35)';
const RING      = 'rgba(255, 255, 255, 0.85)';

class ZoomButton extends UIComponent<typeof ZoomButton> {
  static propsDefinition = {
    buttonSize:   { type: hz.PropTypes.Number, default: 88 },
    buttonRight:  { type: hz.PropTypes.Number, default: 250 },  // distance from right edge
    buttonBottom: { type: hz.PropTypes.Number, default: 150 },  // distance from bottom edge
  };

  private visible = new Binding(false);
  private zoomed = new Binding(false);
  private label = new Binding('');

  start() {
    const owner = this.entity.owner.get();
    const isServer = owner === this.world.getServerPlayer();
    console.log(`${TAG} start() — owner: ${owner.name.get()} (server=${isServer})`);
    if (isServer) return;   // hidden until handed to a holder
    if (owner.deviceType.get() === hz.PlayerDeviceType.VR) return;

    // We were just handed over because this player picked up the binoculars
    this.visible.set(true, [owner]);

    this.connectLocalBroadcastEvent(BinocularsLocalEvents.buttonVisible, ({ show }) => {
      console.log(`${TAG} visible=${show}`);
      this.visible.set(show, [owner]);
      if (!show) {
        this.zoomed.set(false, [owner]);
        this.label.set('', [owner]);
      }
    });

    this.connectLocalBroadcastEvent(BinocularsLocalEvents.levelChanged, ({ level, label }) => {
      this.zoomed.set(level > 0, [owner]);
      this.label.set(label, [owner]);
    });
  }

  initializeUI() {
    const size = this.props.buttonSize;
    const s = size / 88;
    const px = (n: number) => Math.round(n * s);

    return View({
      style: {
        position: 'absolute',
        right: this.props.buttonRight,
        bottom: this.props.buttonBottom,
        display: this.visible.derive(v => (v ? 'flex' : 'none')),
      },
      children: Pressable({
        onPress: (player: hz.Player) => {
          console.log(`${TAG} pressed by ${player.name.get()}`);
          this.sendLocalBroadcastEvent(BinocularsLocalEvents.zoomPressed, {});
        },
        children: View({
          style: {
            width: size, height: size, borderRadius: size / 2,
            backgroundColor: BUTTON_BG, borderWidth: px(3), borderColor: RING,
            alignItems: 'center', justifyContent: 'center',
          },
          children: [
            // glyph when off
            View({
              style: { display: this.zoomed.derive(z => (z ? 'none' : 'flex')) },
              children: this.binocularGlyph(px),
            }),
            // magnification label when zoomed
            Text({
              text: this.label,
              style: {
                display: this.zoomed.derive(z => (z ? 'flex' : 'none')),
                color: GLYPH, fontSize: px(28), fontWeight: 'bold',
              },
            }),
          ],
        }),
      }),
    });
  }

  // ---- binoculars glyph: eyepiece caps, bodies, lens rings with glints, focus wheel ----
  private binocularGlyph(px: (n: number) => number): UINode {
    const half = () => View({
      style: { alignItems: 'center' },
      children: [
        // eyepiece cap
        View({ style: { width: px(13), height: px(6), backgroundColor: GLYPH, borderRadius: px(3) } }),
        // eyepiece neck
        View({ style: { width: px(9), height: px(3), backgroundColor: GLYPH } }),
        // body (tucks into the top of the ring)
        View({ style: {
          width: px(22), height: px(14), backgroundColor: GLYPH,
          borderTopLeftRadius: px(5), borderTopRightRadius: px(5),
          marginBottom: px(-6),
        } }),
        // lens ring with glint
        View({
          style: {
            width: px(30), height: px(30), borderRadius: px(15),
            borderWidth: px(5), borderColor: GLYPH,
            alignItems: 'center', justifyContent: 'center',
          },
          children: [
            View({ style: {
              width: px(8), height: px(8), borderRadius: px(4), backgroundColor: GLINT,
              marginLeft: px(-6), marginTop: px(-6),
            } }),
          ],
        }),
      ],
    });

    // focus wheel + hinge between the bodies
    const center = View({
      style: { alignItems: 'center', marginBottom: px(17), marginLeft: px(-3), marginRight: px(-3) },
      children: [
        View({ style: { width: px(10), height: px(8), backgroundColor: GLYPH, borderRadius: px(2), marginBottom: px(2) } }),
        View({ style: { width: px(10), height: px(6), backgroundColor: GLYPH } }),
      ],
    });

    return View({
      style: { flexDirection: 'row', alignItems: 'flex-end', marginTop: px(2) },
      children: [half(), center, half()],
    });
  }
}
UIComponent.register(ZoomButton);