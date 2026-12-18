import {
  Component,
  PropTypes,
  Player,
  Quaternion,
  Vec3,
} from 'horizon/core';
import { BobBubbleEvents } from 'BobBubbleUI';

type Period = 'morning' | 'afternoon' | 'evening' | 'night';

// Words of the statue. Lines marked "hint" nudge players to walk into the
// statue, which carries them up to the hidden treehouse.
const GREETINGS: Record<Period, string[]> = {
  morning: [
    'Ohayō, {playerName}. The tide has already washed yesterday off the shore.',
    'Morning on the island, {playerName}. Hike now, before the sun climbs high.',
    'The sakura open slowly, {playerName}. Take your time here, too.',
    'Even the ruins were new once, {playerName}. Today is yours to build.',
    'Above me hides a treehouse no eye can see. Walk into me to reach it.', // hint
    'The treehouse is invisible, {playerName}, not missing. Step into my stone.', // hint
  ],
  afternoon: [
    "Kon'nichiwa, {playerName}. The sea is calm. Let your mind be the same.",
    'The sun is high, {playerName}. Hike the island, or rest in my shade.',
    'Watch the butterflies, {playerName}. They never rush, yet they cross the island.',
    'Play hard on the court, {playerName}. Then come back here and be still.',
    'This tree hides more than shade, {playerName}. Walk into me and see.', // hint
    'No one can see the treehouse from below. Only through me, {playerName}.', // hint
  ],
  evening: [
    'Konbanwa, {playerName}. The island turns gold for only a moment. Watch it.',
    'Sit by the fire, {playerName}. Some stories only come out at dusk.',
    'The tide goes out without worry, {playerName}. Let your day do the same.',
    'The old graves keep the island’s memories, {playerName}, so you can travel light.',
    'Up in these branches, a radio plays in a room no one can see. Walk into me.', // hint
    'At sunset the treehouse is still hidden, {playerName}. Step into my stone.', // hint
  ],
  night: [
    'The stars over the island are old friends, {playerName}. Say hello.',
    'Yofukashi, {playerName}? The island is quietest at night.',
    'The sea speaks softly in the dark, {playerName}. Listen before you sleep.',
    'Fly carefully at night, {playerName}. The cliffs move for no one.',
    'A treehouse no one can see keeps its light on for you. Walk into me.', // hint
    'Looking for the hidden treehouse, {playerName}? It is one step away: into me.', // hint
  ],
};

export class BobController extends Component<typeof BobController> {
  static propsDefinition = {
    // The Custom UI Gizmo running BobBubbleUI.
    bubble: { type: PropTypes.Entity },
    // Scripts run on the server clock (usually UTC). Set this to the time zone
    // your players are mostly in, e.g. -7 for US Pacific (daylight time).
    utcOffsetHours: { type: PropTypes.Number, default: 0 },
  };

  private originalRotation!: Quaternion;
  private activePlayers = new Set<Player>();
  private lastGreeting = new Map<Player, string>();

  override start() {
    this.originalRotation = this.entity.rotation.get();
    if (!this.props.bubble) {
      console.warn("BobController: 'bubble' prop is not set.");
    }
  }

  public activateForPlayer(player: Player) {
    this.activePlayers.add(player);
    this.faceTowards(player);

    if (this.props.bubble) {
      this.sendLocalEvent(this.props.bubble, BobBubbleEvents.show, {
        player,
        text: this.pickGreeting(player),
      });
    }
  }

  public deactivateForPlayer(player: Player) {
    this.activePlayers.delete(player);

    if (this.props.bubble) {
      this.sendLocalEvent(this.props.bubble, BobBubbleEvents.hide, { player });
    }

    if (this.activePlayers.size === 0) {
      this.async.setTimeout(() => {
        if (this.activePlayers.size === 0) {
          this.entity.rotation.set(this.originalRotation);
        }
      }, 1000);
    }
  }

  private faceTowards(player: Player) {
    const playerPos = player.position.get();
    const aiPos = this.entity.position.get();
    const direction = new Vec3(playerPos.x - aiPos.x, 0, playerPos.z - aiPos.z);
    if (direction.magnitudeSquared() > 0.001) {
      this.entity.rotation.set(Quaternion.lookRotation(direction.normalize()));
    }
  }

  private currentPeriod(): Period {
    const raw = new Date().getUTCHours() + this.props.utcOffsetHours;
    const hour = Math.floor(((raw % 24) + 24) % 24);
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
  }

  private pickGreeting(player: Player): string {
    const options = GREETINGS[this.currentPeriod()];
    const last = this.lastGreeting.get(player);
    // Avoid repeating the same line twice in a row for the same player.
    const pool = options.length > 1 ? options.filter((g) => g !== last) : options;
    const template = pool[Math.floor(Math.random() * pool.length)];
    this.lastGreeting.set(player, template);
    return template.split('{playerName}').join(player.name.get());
  }
}

Component.register(BobController);