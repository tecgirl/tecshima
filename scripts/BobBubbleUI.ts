import { LocalEvent, Player, PlayerVisibilityMode } from 'horizon/core';
import { Binding, Text, UIComponent, UINode, View } from 'horizon/ui';

// Events BobController sends to this bubble.
export const BobBubbleEvents = {
  show: new LocalEvent<{ player: Player; text: string }>('BobBubbleShow'),
  hide: new LocalEvent<{ player: Player }>('BobBubbleHide'),
};

// Look & feel — tweak freely.
const STONE = '#5B5650';      // tablet face
const STONE_EDGE = '#7D766C'; // chiseled rim (lighter, catches the light)
const STONE_SHADOW = '#2B2825'; // carved underside / drop edge
const CARVED = '#EDE3CC';     // text color: pale, like freshly cut stone
const RIM = 4;                // rim thickness (px)
const FONT = 'Optimistic';    // see fontFamily autocomplete for other options
const WEIGHT = '600';         // '100' (thin) to '900' (heavy), or 'normal' / 'bold'

// Uneven corners make the slab look hand-hewn rather than machined.
const HEWN = {
  borderTopLeftRadius: 34,
  borderTopRightRadius: 16,
  borderBottomRightRadius: 40,
  borderBottomLeftRadius: 14,
};

/**
 * Carved stone tablet that floats above the statue. Attach to a Custom UI Gizmo placed above Bob,
 * with Display Mode set to "World" (not Screen Overlay).
 * Text and visibility are per player, so each player sees their own name,
 * and players outside Bob's proximity see nothing at all.
 */
export class BobBubbleUI extends UIComponent<typeof BobBubbleUI> {
  static propsDefinition = {};

  protected panelWidth = 640;
  protected panelHeight = 280;

  private text = new Binding<string>('');
  private isShown = new Binding<boolean>(false); // hidden by default for everyone
  private viewers = new Set<Player>();

  override initializeUI(): UINode {
    return View({
      style: {
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'flex-end',
      },
      children: [
        // The bubble isn't rendered at all unless shown for this player,
        // so no empty outline is left behind.
        UINode.if(this.isShown, this.bubble()),
      ],
    });
  }

  private bubble(): UINode {
    return View({
      style: { alignItems: 'center' },
      children: [
        // Drop edge: a dark slab peeking out below/right gives the tablet depth.
        View({
          style: {
            ...HEWN,
            backgroundColor: STONE_SHADOW,
            paddingRight: 6,
            paddingBottom: 8,
            maxWidth: 600,
          },
          children: [
            // Tablet face
            View({
              style: {
                ...HEWN,
                backgroundColor: STONE,
                borderColor: STONE_EDGE,
                borderWidth: RIM,
                paddingHorizontal: 36,
                paddingVertical: 24,
                alignItems: 'center',
                justifyContent: 'center',
              },
              children: [
                Text({
                  text: this.text,
                  style: {
                    color: CARVED,
                    fontSize: 36,
                    fontFamily: FONT,
                    fontWeight: WEIGHT,
                    textAlign: 'center',
                  },
                }),
              ],
            }),
          ],
        }),
        // Tail: three stone chips trailing down toward the statue.
        this.pebble(26, 6, 10),
        this.pebble(18, -10, 6),
        this.pebble(11, 2, 6),
      ],
    });
  }

  // A small, slightly lopsided stone chip.
  private pebble(size: number, offsetX: number, gap: number): UINode {
    return View({
      style: {
        width: size,
        height: Math.round(size * 0.8),
        marginTop: gap,
        marginLeft: offsetX,
        borderTopLeftRadius: size * 0.5,
        borderTopRightRadius: size * 0.3,
        borderBottomRightRadius: size * 0.5,
        borderBottomLeftRadius: size * 0.25,
        backgroundColor: STONE,
        borderColor: STONE_EDGE,
        borderWidth: 2,
      },
    });
  }

  override start() {
    // Hide the whole gizmo from everyone until a player walks up.
    this.updateGizmoVisibility();

    this.connectLocalEvent(this.entity, BobBubbleEvents.show, ({ player, text }) => {
      this.text.set(text, [player]);
      this.isShown.set(true, [player]);
      this.viewers.add(player);
      this.updateGizmoVisibility();
    });

    this.connectLocalEvent(this.entity, BobBubbleEvents.hide, ({ player }) => {
      this.isShown.set(false, [player]);
      this.viewers.delete(player);
      this.updateGizmoVisibility();
    });
  }

  // Only players currently inside Bob's trigger can see the gizmo.
  // When nobody is inside, the gizmo is switched off entirely.
  private updateGizmoVisibility() {
    if (this.viewers.size === 0) {
      this.entity.visible.set(false);
      return;
    }
    // Restrict to current viewers first, then switch on, so nobody else
    // gets a one-frame flash of the bubble.
    this.entity.setVisibilityForPlayers(
      Array.from(this.viewers),
      PlayerVisibilityMode.VisibleTo,
    );
    this.entity.visible.set(true);
  }
}

UIComponent.register(BobBubbleUI);