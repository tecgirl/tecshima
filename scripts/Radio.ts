/**
 * Radio v1.2.2
 *
 * A mid-century table radio, adapted from Boombox 3.3.0. Instead of a tape that
 * rewinds between tracks, the dial is turned to the next station: a burst of
 * between-stations static plays while the needle sweeps, then the station
 * comes in.
 *
 * Controls:
 *   - RadioPanel (Custom UI): tuning knob and volume knob (with power click).
 *     Works by laser-pointing in VR and tapping/clicking on mobile/desktop.
 *
 * Setup:
 *   - station1..station3: AudioGizmos with your songs. The entity name is shown
 *     on the dial as the station name (e.g. "KTEC Jazz").
 *   - station1Freq..station3Freq: where each station sits on the FM dial
 *     (88.0 - 108.0). Spread them out so the needle has somewhere to travel.
 *   - staticSound: your recorded station-switching static. It plays for tuneSec
 *     (or until the recording ends, whichever is first), then the new station
 *     comes in.
 *   - stationNLengthSec: same as Boombox trackNLengthSec, a backstop for songs
 *     that never report "audio completed" (0 = rely on the event).
 *
 * Behavior:
 *   - Power is on the volume knob, like most 1950s radios:
 *       VOL down at the lowest level -> clicks OFF (pauses in place).
 *       VOL up while off             -> clicks ON at the level it was left at
 *                                       (so the lowest level after a click-off).
 *     While on, volume never goes below volumeStep. The 'power' command still
 *     toggles directly (for other scripts).
 *   - Turning on: resumes a paused song from the same spot, otherwise plays the
 *     station the dial is on.
 *   - TUNE: static + needle sweep to the next station (in dial order, wrapping
 *     back to the first), then plays it.
 *   - When a song ends, with autoAdvance on the radio tunes to the next station
 *     by itself (a radio doesn't go silent after one song). Off = power down.
 *   - Area gate (on by default): the radio waits until TreehouseVisibility (or
 *     any ProximityGate) reports gate gateId ('treehouse') occupied, and with
 *     pauseWhenEmpty pauses when it empties, resuming when someone returns.
 *     Turn useGate off to have the radio work anywhere with no gate.
 *   - Track-length backstop works as in Boombox.
 *
 * Changelog
 * 1.2.2  A panel press wakes the radio even if the gate hasn't reported anyone
 *        (the press proves someone is there), so a missed gate message can't
 *        leave the radio stuck ignoring presses.
 * 1.2.1  Each panel command now sends the panel one state update instead of two
 *        (volume and power changes were published, then published again).
 * 1.2.0  Removed held controls (grabBody) and per-station BPM (station1Bpm..
 *        station3Bpm); RadioStateEvent no longer carries bpm.
 * 1.1.0  Power moved onto the volume knob: volDown at the lowest level clicks the
 *        radio off, volUp while off clicks it on (both play clickSound). Volume
 *        no longer goes below volumeStep while on.
 * 1.0.0  First version, based on Boombox 3.3.0. Stations with dial frequencies,
 *        static between stations (replaces rewind), playback in dial order
 *        instead of shuffle, autoAdvance, area gate (useGate, gateId 'treehouse').
 *        Own events (RadioCommand / RadioState)
 *        so a Boombox and a Radio can share a world.
 */
import { CodeBlockEvents, Component, Entity, LocalEvent, PropTypes, AudioGizmo } from 'horizon/core';
import { CourtEvents } from 'CourtEvents';

const RADIO_VERSION = '1.2.2';

/** FM band shown on the dial. */
export const FM_MIN = 88.0;
export const FM_MAX = 108.0;

// ---- Events shared with RadioPanel ----

export type RadioCommand = 'power' | 'tune' | 'volUp' | 'volDown' | 'requestState';
export type RadioStatus = 'playing' | 'paused' | 'off' | 'tuning';

/** Sent TO the radio entity by a panel (or any other script). */
export const RadioCommandEvent = new LocalEvent<{ command: RadioCommand; playerName: string }>('RadioCommand');

/** Sent FROM the radio entity whenever its state changes. */
export const RadioStateEvent = new LocalEvent<{
  status: RadioStatus;
  stationName: string;
  stationNumber: number; // 1-based station the dial is on (target while tuning), 0 = no stations
  stationCount: number;
  frequency: number;     // MHz of that station
  volume: number;        // 0..1
}>('RadioState');

type Station = {
  entity: Entity;
  gizmo: AudioGizmo;
  name: string;
  freq: number;
  lengthMs: number;
};

class Radio extends Component<typeof Radio> {
  static propsDefinition = {
    station1: { type: PropTypes.Entity },
    station2: { type: PropTypes.Entity },
    station3: { type: PropTypes.Entity },

    // Dial position of each station in MHz (88.0 - 108.0)
    station1Freq: { type: PropTypes.Number, default: 89.3 },
    station2Freq: { type: PropTypes.Number, default: 96.5 },
    station3Freq: { type: PropTypes.Number, default: 103.7 },

    // Length of each song in seconds. Backstop for when Horizon never sends
    // "audio completed". 0 = rely on the event only.
    station1LengthSec: { type: PropTypes.Number, default: 0 },
    station2LengthSec: { type: PropTypes.Number, default: 0 },
    station3LengthSec: { type: PropTypes.Number, default: 0 },

    // Volume
    defaultVolume: { type: PropTypes.Number, default: 0.7 }, // 0..1
    volumeStep: { type: PropTypes.Number, default: 0.1 },
    volumeFadeSec: { type: PropTypes.Number, default: 0.25 },

    // Sound effects
    clickSound: { type: PropTypes.Entity },  // AudioGizmo: knob click on power on/off and tune
    staticSound: { type: PropTypes.Entity }, // AudioGizmo: your between-stations static
    staticLevel: { type: PropTypes.Number, default: 0.6 }, // static loudness relative to the volume
    tuneSec: { type: PropTypes.Number, default: 1.5 },     // how long the static plays (max)

    // When a song ends: true = tune to the next station, false = power down
    autoAdvance: { type: PropTypes.Boolean, default: true },

    // Optional area gate: a ProximityGate around the radio's area (e.g. the
    // treehouse). Off = the radio is always ready.
    useGate: { type: PropTypes.Boolean, default: true },
    gateId: { type: PropTypes.String, default: 'treehouse' }, // the ProximityGate's id
    pauseWhenEmpty: { type: PropTypes.Boolean, default: true }, // only with useGate on
  };

  private stations: Station[] = [];
  private dialIndex = 0; // station the dial is on (target while tuning)

  // The station currently "on air". Stays set while paused.
  private currentGizmo: AudioGizmo | null = null;
  private isPlaying = false;
  private isTuning = false;
  private playAfterTune = false;
  private tuneTimerId: number | null = null;

  // Play clock for the current song (backstop for missed completion events)
  private playedMs = 0;
  private playStartMs = 0;
  private endTimerId: number | null = null;

  private volume = 0.7;
  private clickGizmo: AudioGizmo | null = null;
  private staticGizmo: AudioGizmo | null = null;

  private readonly cooldownMs = 500;
  private lastFire = new Map<string, number>();

  // Area gate state
  private awake = false;
  private pausedByGate = false;

  preStart() {
    this.connectLocalEvent(this.entity, RadioCommandEvent, ({ command, playerName }) => {
      // A press means someone is at the radio, so it wakes even if the gate
      // hasn't reported them yet (requestState is just the panel asking).
      if (!this.awake && command !== 'requestState') {
        console.log(`Radio: '${command}' pressed while the gate is idle, waking`);
        this.wake();
      }
      if (!this.ready(`panel '${command}'`)) return;
      console.log(`Radio: panel command '${command}'${playerName ? ` from ${playerName}` : ''}`);
      const before = this.publishCount;
      switch (command) {
        case 'power':
          if (this.passCooldown('power')) this.togglePower();
          break;
        case 'tune':
          if (this.passCooldown('tune')) this.tuneToNextStation(true);
          break;
        case 'volUp':
          // Off: the knob clicks on (at the level it was left at)
          if (!this.isPlaying && !this.isTuning) {
            if (this.passCooldown('power')) this.togglePower();
          } else {
            this.changeVolume(this.props.volumeStep);
          }
          break;
        case 'volDown':
          // Already at the lowest level: the knob clicks off
          if (this.isPlaying && !this.isTuning && this.volume <= this.minVolume() + 0.001) {
            if (this.passCooldown('power')) this.togglePower();
          } else if (this.isPlaying || this.isTuning) {
            this.changeVolume(-this.props.volumeStep);
          }
          break;
        case 'requestState':
          break;
      }
      // Answer once: only if the command didn't already publish (volume and
      // power changes do), so the panel never gets the same state twice.
      if (this.publishCount === before) this.publishState();
    });
  }

  start() {
    console.log(`Radio v${RADIO_VERSION} started`);

    if (this.props.useGate) {
      // ProximityGate broadcasts on the CourtEvents channel; its "courtId" is the gate id
      this.connectNetworkBroadcastEvent(CourtEvents.stateChanged, ({ courtId, active }) => {
        if (courtId === this.props.gateId) this.onGateState(active);
      });
      console.log(`Radio: idle, waiting for gate '${this.props.gateId}'`);
      this.sendNetworkBroadcastEvent(CourtEvents.requestState, { courtId: this.props.gateId });
      return;
    }
    this.wake();
  }

  // ---- Area gate ----

  /** One-time setup. Runs on start, or when the gate first reports a player. */
  private wake() {
    if (this.awake) return;
    this.awake = true;

    this.volume = Math.max(this.minVolume(), this.clamp01(this.props.defaultVolume));
    this.clickGizmo = this.props.clickSound?.as(AudioGizmo) ?? null;
    this.staticGizmo = this.props.staticSound?.as(AudioGizmo) ?? null;

    if (this.staticGizmo) {
      // Static recording ran out before tuneSec: the station comes in now
      this.connectCodeBlockEvent(this.staticGizmo, CodeBlockEvents.OnAudioCompleted, () => this.finishTune());
    } else {
      console.warn('Radio: no staticSound assigned, stations will switch silently.');
    }

    const slots = [
      { entity: this.props.station1, freq: this.props.station1Freq, len: this.props.station1LengthSec },
      { entity: this.props.station2, freq: this.props.station2Freq, len: this.props.station2LengthSec },
      { entity: this.props.station3, freq: this.props.station3Freq, len: this.props.station3LengthSec },
    ];

    for (const s of slots) {
      if (!s.entity) continue;
      const gizmo = s.entity.as(AudioGizmo);
      if (!gizmo) {
        console.warn(`Radio: ${s.entity.name.get()} is not an AudioGizmo, skipped.`);
        continue;
      }
      gizmo.volume.set(this.volume);
      this.connectCodeBlockEvent(gizmo, CodeBlockEvents.OnAudioCompleted, () => {
        if (gizmo === this.currentGizmo) this.onSongFinished();
      });
      this.stations.push({
        entity: s.entity,
        gizmo,
        name: s.entity.name.get(),
        freq: Math.min(FM_MAX, Math.max(FM_MIN, s.freq)),
        lengthMs: s.len > 0 ? s.len * 1000 : 0,
      });
    }

    // The dial reads left to right, so stations play in frequency order
    this.stations.sort((a, b) => a.freq - b.freq);

    console.log(`Radio: ${this.stations.length} stations ->`,
      this.stations.map((s) => `${s.freq.toFixed(1)} ${s.name} (${s.lengthMs / 1000 || '?'} s)`));

    this.publishState();
  }

  private onGateState(active: boolean) {
    if (active) {
      if (!this.awake) {
        console.log('Radio: area active, waking');
        this.wake();
      }
      // Resume only what the gate paused, never what a player paused.
      if (this.pausedByGate && this.currentGizmo && !this.isPlaying) {
        console.log(`Radio: area active again, resuming ${this.station()?.name}`);
        this.currentGizmo.volume.set(this.volume);
        this.currentGizmo.play();
        this.isPlaying = true;
        this.startSongClock();
        this.publishState();
      }
      this.pausedByGate = false;
      return;
    }

    if (this.awake && this.props.pauseWhenEmpty && this.isPlaying && this.currentGizmo) {
      console.log(`Radio: area empty, pausing ${this.station()?.name}`);
      this.currentGizmo.pause();
      this.isPlaying = false;
      this.pauseSongClock();
      this.pausedByGate = true;
      this.publishState();
    }
  }

  private ready(what: string): boolean {
    if (this.awake) return true;
    console.log(`Radio: gate idle, ignoring ${what}`);
    return false;
  }

  // ---- Volume ----

  /** Lowest level while on; one more step down clicks the radio off. */
  private minVolume(): number {
    return Math.max(0.01, this.clamp01(this.props.volumeStep));
  }

  /** Public so other scripts can set an exact level (minVolume..1). */
  setVolume(value: number) {
    this.volume = Math.max(this.minVolume(), this.clamp01(value));
    this.currentGizmo?.volume.set(this.volume, { fade: this.props.volumeFadeSec });
    if (this.isTuning) this.staticGizmo?.volume.set(this.staticVolume());
    console.log(`Radio: volume -> ${Math.round(this.volume * 100)}%`);
    this.publishState();
  }

  private changeVolume(delta: number) {
    this.setVolume(Math.round((this.volume + delta) * 100) / 100);
  }

  private staticVolume(): number {
    return this.clamp01(this.volume * this.clamp01(this.props.staticLevel));
  }

  // ---- Playback ----

  private station(): Station | undefined {
    return this.stations[this.dialIndex];
  }

  private togglePower() {
    if (this.isTuning) {
      console.log('Radio: still tuning, ignoring power');
      return;
    }
    this.pausedByGate = false; // a player took over
    this.playClick();          // the switch clicks both ways

    // Playing -> pause in place
    if (this.isPlaying && this.currentGizmo) {
      console.log(`Radio: off (pausing ${this.station()?.name})`);
      this.currentGizmo.pause();
      this.isPlaying = false;
      this.pauseSongClock();
      this.publishState();
      return;
    }

    // Paused -> resume from the same spot
    if (this.currentGizmo) {
      console.log(`Radio: on (resuming ${this.station()?.name})`);
      this.currentGizmo.volume.set(this.volume);
      this.currentGizmo.play();
      this.isPlaying = true;
      this.startSongClock();
      this.publishState();
      return;
    }

    // Off -> play whatever the dial is on
    this.playDialedStation();
  }

  private playDialedStation() {
    const st = this.station();
    if (!st) {
      console.warn('Radio: no stations assigned.');
      this.publishState();
      return;
    }
    console.log(`Radio: on air ${st.freq.toFixed(1)} ${st.name} at ${Math.round(this.volume * 100)}%`);
    st.gizmo.volume.set(this.volume);
    st.gizmo.play();
    this.currentGizmo = st.gizmo;
    this.isPlaying = true;
    this.resetSongClock();
    this.startSongClock();
    this.publishState();
  }

  /** Turn the dial: static while the needle travels, then the next station plays. */
  private tuneToNextStation(byPlayer: boolean) {
    if (this.isTuning) {
      console.log('Radio: already tuning, ignoring');
      return;
    }
    if (this.stations.length === 0) {
      console.warn('Radio: no stations assigned.');
      return;
    }
    if (byPlayer) {
      this.pausedByGate = false;
      this.playClick();
    }

    if (this.currentGizmo) {
      const old = this.currentGizmo;
      this.currentGizmo = null; // clear first so the stopped song's completion event is ignored
      this.isPlaying = false;
      this.resetSongClock();
      old.stop();
    }

    this.dialIndex = (this.dialIndex + 1) % this.stations.length;
    console.log(`Radio: tuning to ${this.station()!.freq.toFixed(1)} ${this.station()!.name}`);

    this.isTuning = true;
    this.playAfterTune = true;
    if (this.staticGizmo) {
      this.staticGizmo.volume.set(this.staticVolume());
      this.staticGizmo.stop(); // restart from the top
      this.staticGizmo.play();
    }
    this.publishState();

    this.clearTuneTimer();
    this.tuneTimerId = this.async.setTimeout(() => this.finishTune(), Math.max(0.2, this.props.tuneSec) * 1000);
  }

  private finishTune() {
    if (!this.isTuning) return;
    this.isTuning = false;
    this.clearTuneTimer();
    this.staticGizmo?.stop();
    console.log('Radio: tuned in');

    if (this.playAfterTune) {
      this.playAfterTune = false;
      this.playDialedStation();
    } else {
      this.publishState();
    }
  }

  private clearTuneTimer() {
    if (this.tuneTimerId !== null) {
      this.async.clearTimeout(this.tuneTimerId);
      this.tuneTimerId = null;
    }
  }

  private onSongFinished() {
    console.log(`Radio: ${this.station()?.name} finished`);
    this.resetSongClock();
    this.isPlaying = false;
    this.currentGizmo = null;

    if (this.props.autoAdvance && this.stations.length > 0) {
      this.tuneToNextStation(false);
    } else {
      this.publishState(); // powered down; POWER plays this station again from the top
    }
  }

  // ---- Song length backstop ----

  private startSongClock() {
    this.clearEndTimer();
    this.playStartMs = Date.now();
    const lengthMs = this.station()?.lengthMs ?? 0;
    if (lengthMs <= 0) return; // no length set: rely on the completion event
    const remainingMs = Math.max(0, lengthMs - this.playedMs);
    this.endTimerId = this.async.setTimeout(() => this.onSongLengthReached(), remainingMs);
  }

  private pauseSongClock() {
    this.playedMs += Date.now() - this.playStartMs;
    this.clearEndTimer();
  }

  private resetSongClock() {
    this.playedMs = 0;
    this.clearEndTimer();
  }

  private clearEndTimer() {
    if (this.endTimerId !== null) {
      this.async.clearTimeout(this.endTimerId);
      this.endTimerId = null;
    }
  }

  private onSongLengthReached() {
    this.endTimerId = null;
    if (!this.isPlaying || !this.currentGizmo) return;
    console.log(`Radio: ${this.station()?.name} reached its length with no completion event, ending it`);
    const old = this.currentGizmo;
    this.onSongFinished(); // clears currentGizmo first, so a late completion event is ignored
    old.stop();
  }

  // ---- State for panels ----

  private publishCount = 0;

  private publishState() {
    this.publishCount++;
    const status: RadioStatus =
      this.isTuning ? 'tuning' :
      this.isPlaying ? 'playing' :
      this.currentGizmo ? 'paused' : 'off';

    const st = this.station();
    this.sendLocalEvent(this.entity, RadioStateEvent, {
      status,
      stationName: st?.name ?? '',
      stationNumber: st ? this.dialIndex + 1 : 0,
      stationCount: this.stations.length,
      frequency: st?.freq ?? FM_MIN,
      volume: this.volume,
    });
  }

  // ---- Helpers ----

  private playClick() {
    if (!this.clickGizmo) return;
    this.clickGizmo.stop();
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
Component.register(Radio);