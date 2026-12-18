/**
 * Boombox v3.3.0
 *
 * Controls:
 *   - BoomboxPanel (Custom UI): big PLAY/STOP, NEXT, VOL -, VOL + buttons.
 *     Works by laser-pointing in VR and tapping/clicking on mobile/desktop.
 *   - Optional held controls (if grabBody is set and someone picks it up):
 *       index trigger = play/stop, A/X = next track, B/Y = cycle volume.
 *
 * Changelog
 * 3.3.0  Fix: some tracks never report "audio completed", so the boombox kept
 *        playing (and the panel kept animating) after the song ended. New
 *        track1LengthSec..track3LengthSec props: if a track's completion event
 *        hasn't arrived by then, the boombox ends the track itself and rewinds.
 *        Play time is counted across pauses. 0 = rely on the event only.
 * 3.2.0  Beat sync: optional track1Bpm..track3Bpm props (0 = unknown). The
 *        current track's BPM is sent to the panel in BoomboxStateEvent.bpm so
 *        its analyzer and speakers pulse on the beat.
 * 3.1.0  Court gate. With useCourtGate on, the boombox stays idle at world
 *        start (no track setup, commands ignored) until ProximityGate reports
 *        the court active. Asks for the court state on start. With
 *        pauseWhenEmpty on, music pauses when the court empties and resumes
 *        from the same spot when a player returns. Logs each change.
 * 3.0.0  Removed trigger-zone controls (play/stop on this entity, nextTrackTrigger,
 *        volumeUpTrigger, volumeDownTrigger). The panel replaces them. This script
 *        can now live on any entity, e.g. the boombox model.
 * 2.2.0  No script changes; version kept in step with BoomboxPanel 2.2.0
 *        (panel shows only to players near the boombox).
 * 2.1.0  Added BoomboxPanel support: exported BoomboxCommandEvent / BoomboxStateEvent,
 *        panel commands (toggle, next, volUp, volDown, requestState), and
 *        publishState() so the panel shows play status, track and volume.
 * 2.0.0  Renamed YachtRadio -> Boombox. Added VR held controls (grabBody prop),
 *        volume level cycling, grab/release logging.
 * 1.4.0  Added nextTrackTrigger: click -> stop -> rewind -> next track plays.
 *        Click now plays only on stop (pause) and skip, not on play or volume.
 * 1.3.0  Shuffle playlist: every track plays once before any repeat, and the
 *        same track never plays twice in a row (even across reshuffles).
 * 1.2.0  Tape-deck behavior: pause/resume in place instead of stop.
 *        Added clickSound (every button press) and rewindSound (track finished),
 *        with presses locked out during rewind (rewindMaxSec safety unlock).
 * 1.1.0  Volume control: volumeUp/volumeDown triggers, defaultVolume,
 *        volumeStep, volumeFadeSec, public setVolume(). Per-button cooldowns.
 * 1.0.0  Original: random track on trigger enter, toggle on/off.
 */
import { CodeBlockEvents, Component, Entity, LocalEvent, Player, PropTypes, AudioGizmo } from 'horizon/core';
import { CourtEvents } from 'CourtEvents';

const BOOMBOX_VERSION = '3.3.0';
const VOLUME_LEVELS = [0.25, 0.5, 0.75, 1.0]; // B/Y held button cycles through these

// ---- Events shared with BoomboxPanel ----

export type BoomboxCommand = 'toggle' | 'next' | 'volUp' | 'volDown' | 'requestState';
export type BoomboxStatus = 'playing' | 'paused' | 'stopped' | 'rewinding';

/** Sent TO the boombox entity by a panel (or any other script). */
export const BoomboxCommandEvent = new LocalEvent<{ command: BoomboxCommand; playerName: string }>('BoomboxCommand');

/** Sent FROM the boombox entity whenever its state changes. */
export const BoomboxStateEvent = new LocalEvent<{
  status: BoomboxStatus;
  trackName: string;
  trackNumber: number; // 1-based, 0 when no tape loaded
  trackCount: number;
  volume: number;      // 0..1
  bpm: number;         // tempo of the current track, 0 when unknown or no tape
}>('BoomboxState');

class Boombox extends Component<typeof Boombox> {
  static propsDefinition = {
    track1: { type: PropTypes.Entity },
    track2: { type: PropTypes.Entity },
    track3: { type: PropTypes.Entity },

    // 3.2.0 — Tempo of each track in beats per minute (0 = unknown, panel animates freely)
    track1Bpm: { type: PropTypes.Number, default: 0 },
    track2Bpm: { type: PropTypes.Number, default: 0 },
    track3Bpm: { type: PropTypes.Number, default: 0 },

    // 3.3.0 — Length of each track in seconds. Backstop for when Horizon never sends
    // "audio completed". 0 = rely on the event only.
    track1LengthSec: { type: PropTypes.Number, default: 0 },
    track2LengthSec: { type: PropTypes.Number, default: 0 },
    track3LengthSec: { type: PropTypes.Number, default: 0 },

    // Optional held controls: the grabbable boombox body (Interactable: Grabbable)
    grabBody: { type: PropTypes.Entity },

    // Volume
    defaultVolume: { type: PropTypes.Number, default: 0.7 }, // 0..1
    volumeStep: { type: PropTypes.Number, default: 0.1 },
    volumeFadeSec: { type: PropTypes.Number, default: 0.25 }, // smooth volume changes

    // Sound effects
    clickSound: { type: PropTypes.Entity },  // AudioGizmo played on stop (pause) and next track
    rewindSound: { type: PropTypes.Entity }, // AudioGizmo played when a track finishes or is skipped
    rewindMaxSec: { type: PropTypes.Number, default: 5 }, // safety unlock if rewind never reports completion

    // 3.1.0 — Court gate (same courtId as the ball and ProximityGate)
    useCourtGate: { type: PropTypes.Boolean, default: true },
    courtId: { type: PropTypes.String, default: 'court1' },
    pauseWhenEmpty: { type: PropTypes.Boolean, default: true },
  };

  private tracks: Entity[] = [];
  private trackBpms: number[] = []; // same order as tracks
  private trackLengthsMs: number[] = []; // same order as tracks, 0 = unknown

  // 3.3.0 — Play clock for the current track (backstop for missed completion events)
  private playedMs = 0;              // play time before the current play/resume
  private playStartMs = 0;           // when the current play/resume began
  private endTimerId: number | null = null;

  // The "tape" currently in the deck. Stays loaded while paused.
  private currentEntity: Entity | null = null;
  private currentGizmo: AudioGizmo | null = null;
  private isPlaying = false;
  private isRewinding = false;
  private playAfterRewind = false; // true when a skip should auto-play once rewind ends
  private rewindTimeoutId: number | null = null;

  // Shuffle playlist state
  private playQueue: number[] = [];
  private lastPlayedIndex = -1;

  private volume = 0.7;
  private clickGizmo: AudioGizmo | null = null;
  private rewindGizmo: AudioGizmo | null = null;

  private readonly cooldownMs = 500; // ignore re-fires within this window
  private lastFire = new Map<string, number>();

  // 3.1.0 — Court gate state
  private awake = false;
  private pausedByGate = false;

  preStart() {
    // Commands from BoomboxPanel (or any script that sends to this entity)
    this.connectLocalEvent(this.entity, BoomboxCommandEvent, ({ command, playerName }) => {
      if (!this.ready(`panel '${command}'`)) return;
      console.log(`Boombox: panel command '${command}'${playerName ? ` from ${playerName}` : ''}`);
      switch (command) {
        case 'toggle':
          if (this.passCooldown('toggle')) this.togglePlayPause();
          break;
        case 'next':
          if (this.passCooldown('next')) this.skipToNextTrack();
          break;
        case 'volUp':
          this.changeVolume(this.props.volumeStep);
          break;
        case 'volDown':
          this.changeVolume(-this.props.volumeStep);
          break;
        case 'requestState':
          break;
      }
      this.publishState(); // always answer, so the panel never shows stale info
    });

    if (this.props.grabBody) {
      const body = this.props.grabBody;

      this.connectCodeBlockEvent(body, CodeBlockEvents.OnGrabStart, (isRightHand: boolean, player: Player) => {
        console.log(`Boombox: picked up by ${player.name.get()} (${isRightHand ? 'right' : 'left'} hand)`);
      });
      this.connectCodeBlockEvent(body, CodeBlockEvents.OnGrabEnd, (player: Player) => {
        console.log(`Boombox: put down by ${player.name.get()}`);
      });

      // Index trigger -> play / stop
      this.connectCodeBlockEvent(body, CodeBlockEvents.OnIndexTriggerDown, (player: Player) => {
        if (!this.ready('trigger')) return;
        if (!this.passCooldown('toggle')) return;
        console.log(`Boombox: ${player.name.get()} pressed trigger (play/stop)`);
        this.togglePlayPause();
      });

      // A / X -> next track
      this.connectCodeBlockEvent(body, CodeBlockEvents.OnButton1Down, (player: Player) => {
        if (!this.ready('A/X')) return;
        if (!this.passCooldown('next')) return;
        console.log(`Boombox: ${player.name.get()} pressed A/X (next track)`);
        this.skipToNextTrack();
      });

      // B / Y -> cycle volume
      this.connectCodeBlockEvent(body, CodeBlockEvents.OnButton2Down, (player: Player) => {
        if (!this.ready('B/Y')) return;
        if (!this.passCooldown('volCycle')) return;
        this.cycleVolume(player);
      });
    }
  }

  start() {
    console.log(`Boombox v${BOOMBOX_VERSION} started`);

    if (this.props.useCourtGate) {
      this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, ({ courtId, active }) => {
        if (courtId === this.props.courtId) this.onCourtState(active);
      });
      console.log(`Boombox: idle, waiting for court ${this.props.courtId}`);
      this.sendNetworkBroadcastEvent(CourtEvents.requestState, { courtId: this.props.courtId });
      return;
    }
    this.wake();
  }

  // ---- Court gate (3.1.0) ----

  /** Everything start() used to do immediately. Runs once. */
  private wake() {
    if (this.awake) return;
    this.awake = true;

    this.volume = this.clamp01(this.props.defaultVolume);

    this.clickGizmo = this.props.clickSound?.as(AudioGizmo) ?? null;
    this.rewindGizmo = this.props.rewindSound?.as(AudioGizmo) ?? null;

    if (this.rewindGizmo) {
      this.connectCodeBlockEvent(this.rewindGizmo, CodeBlockEvents.OnAudioCompleted, () => this.finishRewind());
    }

    const slots = [
      { entity: this.props.track1, bpm: this.props.track1Bpm, len: this.props.track1LengthSec },
      { entity: this.props.track2, bpm: this.props.track2Bpm, len: this.props.track2LengthSec },
      { entity: this.props.track3, bpm: this.props.track3Bpm, len: this.props.track3LengthSec },
    ].filter((t) => t.entity !== undefined && t.entity !== null);
    this.tracks = slots.map((t) => t.entity as Entity);
    this.trackBpms = slots.map((t) => (t.bpm > 0 ? t.bpm : 0));
    this.trackLengthsMs = slots.map((t) => (t.len > 0 ? t.len * 1000 : 0));

    console.log(`Boombox: loaded ${this.tracks.length} tracks ->`,
      this.tracks.map((t, i) => `${t.name.get()} (${this.trackBpms[i] || '?'} bpm, ${this.trackLengthsMs[i] / 1000 || '?'} s)`));

    this.tracks.forEach((trackEntity) => {
      const gizmo = trackEntity.as(AudioGizmo);
      if (!gizmo) return;

      gizmo.volume.set(this.volume); // start every track at the default level

      this.connectCodeBlockEvent(gizmo, CodeBlockEvents.OnAudioCompleted, () => {
        if (gizmo === this.currentGizmo) this.onTrackFinished();
      });
    });

    this.publishState();
  }

  private onCourtState(active: boolean) {
    if (active) {
      if (!this.awake) {
        console.log('Boombox: court active, waking');
        this.wake();
      }
      // Resume only what the gate paused, never what a player paused.
      if (this.pausedByGate && this.currentGizmo && !this.isPlaying) {
        console.log(`Boombox: court active again, resuming ${this.currentEntity?.name.get()}`);
        this.currentGizmo.volume.set(this.volume);
        this.currentGizmo.play();
        this.isPlaying = true;
        this.startTrackClock();
        this.publishState();
      }
      this.pausedByGate = false;
      return;
    }

    if (this.awake && this.props.pauseWhenEmpty && this.isPlaying && this.currentGizmo) {
      console.log(`Boombox: court empty, pausing ${this.currentEntity?.name.get()}`);
      this.currentGizmo.pause();
      this.isPlaying = false;
      this.pauseTrackClock();
      this.pausedByGate = true;
      this.publishState();
    }
  }

  /** False (with a log line) while the court gate hasn't woken the boombox. */
  private ready(what: string): boolean {
    if (this.awake) return true;
    console.log(`Boombox: court idle, ignoring ${what}`);
    return false;
  }

  // ---- Volume ----

  /** Public so other scripts can set an exact level (0..1). */
  setVolume(value: number) {
    this.volume = this.clamp01(value);
    if (this.currentGizmo) {
      this.currentGizmo.volume.set(this.volume, { fade: this.props.volumeFadeSec });
    }
    console.log(`Boombox: volume -> ${Math.round(this.volume * 100)}%`);
    this.publishState();
  }

  private changeVolume(delta: number, player?: Player) {
    const who = player ? ` (${player.name.get()})` : '';
    // round to avoid float drift like 0.30000000004
    this.setVolume(Math.round((this.volume + delta) * 100) / 100);
    console.log(`Boombox: volume changed${who}`);
  }

  /** Steps to the next preset level above the current one, wrapping to the lowest. */
  private cycleVolume(player?: Player) {
    const next = VOLUME_LEVELS.find(level => level > this.volume + 0.001) ?? VOLUME_LEVELS[0];
    this.setVolume(next);
    if (player) console.log(`Boombox: volume cycled by ${player.name.get()}`);
  }

  // ---- Playback (tape deck behavior) ----

  private togglePlayPause() {
    if (this.isRewinding) {
      console.log('Boombox: still rewinding, ignoring press');
      return;
    }
    this.pausedByGate = false; // a player took over

    // Playing -> pause in place
    if (this.isPlaying && this.currentGizmo) {
      console.log(`Boombox: pausing ${this.currentEntity?.name.get()}`);
      this.playClick();
      this.currentGizmo.pause();
      this.isPlaying = false;
      this.pauseTrackClock();
      this.publishState();
      return;
    }

    // Paused with a tape loaded -> resume from the same spot
    if (this.currentGizmo) {
      console.log(`Boombox: resuming ${this.currentEntity?.name.get()}`);
      this.currentGizmo.volume.set(this.volume);
      this.currentGizmo.play();
      this.isPlaying = true;
      this.startTrackClock();
      this.publishState();
      return;
    }

    // Nothing loaded -> insert the next tape from the shuffled playlist
    this.loadAndPlayNextTrack();
  }

  /** Returns the next track index from a shuffled queue, never repeating the last one. */
  private nextTrackIndex(): number {
    if (this.playQueue.length === 0) {
      // Refill with every track, Fisher-Yates shuffled
      this.playQueue = this.tracks.map((_, i) => i);
      for (let i = this.playQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.playQueue[i], this.playQueue[j]] = [this.playQueue[j], this.playQueue[i]];
      }
      // Don't let a fresh shuffle start with the song that just played
      if (this.playQueue.length > 1 && this.playQueue[0] === this.lastPlayedIndex) {
        const last = this.playQueue.length - 1;
        [this.playQueue[0], this.playQueue[last]] = [this.playQueue[last], this.playQueue[0]];
      }
      console.log('Boombox: new shuffle order ->', this.playQueue.map(i => this.tracks[i].name.get()));
    }

    const index = this.playQueue.shift()!;
    this.lastPlayedIndex = index;
    return index;
  }

  private loadAndPlayNextTrack() {
    if (this.tracks.length === 0) {
      console.warn('Boombox: no tracks assigned.');
      return;
    }

    const index = this.nextTrackIndex();
    const chosen = this.tracks[index];
    const gizmo = chosen.as(AudioGizmo);
    if (!gizmo) {
      console.warn(`Boombox: ${chosen.name.get()} is not an AudioGizmo.`);
      return;
    }

    console.log(`Boombox: playing track index ${index} (${chosen.name.get()}) at ${Math.round(this.volume * 100)}%`);

    gizmo.volume.set(this.volume); // apply current level before playing
    gizmo.play();
    this.currentGizmo = gizmo;
    this.currentEntity = chosen;
    this.isPlaying = true;
    this.resetTrackClock();
    this.startTrackClock();
    this.publishState();
  }

  /** Next-track button: click, stop the current tape, rewind, then play the next track. */
  private skipToNextTrack() {
    if (this.isRewinding) {
      console.log('Boombox: still rewinding, ignoring skip');
      return;
    }
    this.pausedByGate = false; // a player took over

    this.playClick();

    if (this.currentGizmo) {
      console.log(`Boombox: skipping ${this.currentEntity?.name.get()}`);
      const old = this.currentGizmo;
      // Clear first so the stopped track's completion event is ignored
      this.currentGizmo = null;
      this.currentEntity = null;
      this.isPlaying = false;
      this.resetTrackClock();
      old.stop();
    }

    this.playAfterRewind = true;
    this.startRewind();
  }

  private onTrackFinished() {
    console.log(`Boombox: ${this.currentEntity?.name.get()} finished, rewinding`);
    this.resetTrackClock();
    this.isPlaying = false;
    this.currentGizmo = null; // eject the tape; next press loads a new one
    this.currentEntity = null;
    this.startRewind();
  }

  // ---- Track length backstop (3.3.0) ----

  /** Starts (or resumes) counting play time and arms the end-of-track timer. */
  private startTrackClock() {
    this.clearEndTimer();
    this.playStartMs = Date.now();
    const index = this.currentEntity ? this.tracks.indexOf(this.currentEntity) : -1;
    const lengthMs = index >= 0 ? this.trackLengthsMs[index] : 0;
    if (lengthMs <= 0) return; // no length set: rely on the completion event

    const remainingMs = Math.max(0, lengthMs - this.playedMs);
    this.endTimerId = this.async.setTimeout(() => this.onTrackLengthReached(), remainingMs);
  }

  /** Banks the play time so far and disarms the timer (pause). */
  private pauseTrackClock() {
    this.playedMs += Date.now() - this.playStartMs;
    this.clearEndTimer();
  }

  /** Forgets the current track's play time (new track, skip, finished). */
  private resetTrackClock() {
    this.playedMs = 0;
    this.clearEndTimer();
  }

  private clearEndTimer() {
    if (this.endTimerId !== null) {
      this.async.clearTimeout(this.endTimerId);
      this.endTimerId = null;
    }
  }

  /** The track's length is up but no completion event came: end it ourselves. */
  private onTrackLengthReached() {
    this.endTimerId = null;
    if (!this.isPlaying || !this.currentGizmo) return;
    console.log(`Boombox: ${this.currentEntity?.name.get()} reached its length with no completion event, ending it`);
    const old = this.currentGizmo;
    this.onTrackFinished();   // clears currentGizmo first, so a late completion event is ignored
    old.stop();
  }

  private startRewind() {
    if (!this.rewindGizmo) {
      // No rewind sound assigned: finish immediately
      this.isRewinding = true;
      this.finishRewind();
      return;
    }

    this.isRewinding = true;
    this.rewindGizmo.play();
    this.publishState();

    // Safety net in case the completion event is missed
    this.clearRewindTimeout();
    this.rewindTimeoutId = this.async.setTimeout(() => this.finishRewind(), this.props.rewindMaxSec * 1000);
  }

  private finishRewind() {
    if (!this.isRewinding) return;
    this.isRewinding = false;
    this.clearRewindTimeout();
    console.log('Boombox: rewind done');

    if (this.playAfterRewind) {
      this.playAfterRewind = false;
      this.loadAndPlayNextTrack();
    } else {
      this.publishState();
    }
  }

  private clearRewindTimeout() {
    if (this.rewindTimeoutId !== null) {
      this.async.clearTimeout(this.rewindTimeoutId);
      this.rewindTimeoutId = null;
    }
  }

  // ---- State for panels ----

  private publishState() {
    const status: BoomboxStatus =
      this.isRewinding ? 'rewinding' :
      this.isPlaying ? 'playing' :
      this.currentGizmo ? 'paused' : 'stopped';

    const trackNumber = this.currentEntity ? this.tracks.indexOf(this.currentEntity) + 1 : 0;
    const bpm = trackNumber > 0 ? this.trackBpms[trackNumber - 1] ?? 0 : 0;

    this.sendLocalEvent(this.entity, BoomboxStateEvent, {
      status,
      trackName: this.currentEntity?.name.get() ?? '',
      trackNumber,
      trackCount: this.tracks.length,
      volume: this.volume,
      bpm,
    });
  }

  // ---- Helpers ----

  private playClick() {
    if (!this.clickGizmo) return;
    this.clickGizmo.stop(); // restart so rapid presses each click
    this.clickGizmo.play();
  }

  private passCooldown(key: string): boolean {
    const now = Date.now();
    const last = this.lastFire.get(key) ?? 0;
    if (now - last < this.cooldownMs) return false;
    this.lastFire.set(key, now);
    return true;
  }

  private clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
  }
}
Component.register(Boombox);