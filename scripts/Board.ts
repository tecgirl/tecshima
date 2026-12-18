import {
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

// Departure-board style ticker with 3 tappable destinations.
// Attach this to a Custom UI gizmo. Pressable buttons respond to
// VR laser pointer, mobile touch, and desktop click automatically —
// no per-platform branching needed.

type Destination = {
  name: string;
  spawnPoint: Entity | undefined;
};

class TickerBoard extends UIComponent<typeof TickerBoard> {
  static propsDefinition = {
    destination1: { type: PropTypes.Entity },
    destination1Name: { type: PropTypes.String, default: 'Sky Arena' },
    destination2: { type: PropTypes.Entity },
    destination2Name: { type: PropTypes.String, default: 'Market Plaza' },
    destination3: { type: PropTypes.Entity },
    destination3Name: { type: PropTypes.String, default: 'Neon District' },
    scrollSpeedMs: { type: PropTypes.Number, default: 120 },
  };

  // Scrolling headline text
  private tickerText = new Binding<string>('');
  // Status line shown after a tap ("Now boarding: ...")
  private statusText = new Binding<string>('Tap a destination to travel');
  // Per-button highlight color (flashes on press)
  private highlight1 = new Binding<string>('#1c1c1c');
  private highlight2 = new Binding<string>('#1c1c1c');
  private highlight3 = new Binding<string>('#1c1c1c');

  private rawHeadline = '';
  private scrollIndex = 0;
  private timerId: number | null = null;

  private destinations(): Destination[] {
    return [
      { name: this.props.destination1Name, spawnPoint: this.props.destination1 },
      { name: this.props.destination2Name, spawnPoint: this.props.destination2 },
      { name: this.props.destination3Name, spawnPoint: this.props.destination3 },
    ];
  }

  start() {
    const dests = this.destinations();
    this.rawHeadline =
      '   \u2726 ' + dests.map(d => d.name.toUpperCase()).join('   \u2726   ') + '   \u2726   ';
    this.tickerText.set(this.rawHeadline);

    this.timerId = this.async.setInterval(() => {
      this.scrollIndex = (this.scrollIndex + 1) % this.rawHeadline.length;
      const scrolled =
        this.rawHeadline.slice(this.scrollIndex) +
        this.rawHeadline.slice(0, this.scrollIndex);
      this.tickerText.set(scrolled);
    }, this.props.scrollSpeedMs);
  }

  dispose() {
    if (this.timerId !== null) {
      this.async.clearInterval(this.timerId);
    }
  }

  private travelTo(player: Player, dest: Destination, highlight: Binding<string>) {
    if (!dest.spawnPoint || !dest.spawnPoint.exists()) {
      this.statusText.set(`${dest.name} is not connected yet`);
      return;
    }
    const pos = dest.spawnPoint.position.get();
    player.position.set(pos);
    this.statusText.set(`Now boarding: ${dest.name}`);

    // brief flash feedback on the pressed button
    highlight.set('#3a6df0');
    this.async.setTimeout(() => highlight.set('#1c1c1c'), 400);
  }

  private destinationButton(dest: Destination, highlight: Binding<string>) {
    return Pressable({
      onClick: (player: Player) => this.travelTo(player, dest, highlight),
      style: {
        flex: 1,
        marginHorizontal: 6,
        paddingVertical: 14,
        borderRadius: 8,
        backgroundColor: highlight,
        borderWidth: 1,
        borderColor: '#444444',
      },
      children: [
        Text({
          text: dest.name,
          style: {
            color: 'white',
            fontSize: 20,
            fontWeight: 'bold',
            textAlign: 'center',
          },
        }),
        Text({
          text: 'TAP TO TRAVEL',
          style: {
            color: '#9fb3ff',
            fontSize: 11,
            textAlign: 'center',
            marginTop: 4,
          },
        }),
      ],
    });
  }

  initializeUI(): UINode {
    const dests = this.destinations();

    return View({
      style: {
        width: 900,
        height: 260,
        backgroundColor: '#0b0b0b',
        borderRadius: 12,
        padding: 16,
        borderWidth: 2,
        borderColor: '#f5c542',
      },
      children: [
        // Marquee headline
        View({
          style: {
            height: 44,
            backgroundColor: '#161616',
            borderRadius: 6,
            justifyContent: 'center',
            paddingHorizontal: 10,
            marginBottom: 12,
            overflow: 'hidden',
          },
          children: [
            Text({
              text: this.tickerText,
              style: {
                color: '#f5c542',
                fontSize: 22,
                fontWeight: 'bold',
              },
            }),
          ],
        }),
        // Three tappable destinations
        View({
          style: { flexDirection: 'row', flex: 1 },
          children: [
            this.destinationButton(dests[0], this.highlight1),
            this.destinationButton(dests[1], this.highlight2),
            this.destinationButton(dests[2], this.highlight3),
          ],
        }),
        // Status line
        View({
          style: { marginTop: 10 },
          children: [
            Text({
              text: this.statusText,
              style: { color: '#aaaaaa', fontSize: 14, textAlign: 'center' },
            }),
          ],
        }),
      ],
    });
  }
}

Component.register(TickerBoard);
