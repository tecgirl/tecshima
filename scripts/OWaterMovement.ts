/**
 * OWaterMovement
 * VERSION: 1.5.0
 *
 * UNITS (all match what the Horizon editor shows)
 *   Distances / heights ... meters
 *   Times / periods ....... seconds
 *   Speeds ................ meters per second
 *   Angles ................ degrees
 *   Layer scaling ......... percent (100 = full strength)
 *
 * CHANGELOG
 * 1.5.0 - Added a fifth surf layer (surf5) for an extra ring, e.g. water
 *         around outlying islands. Same per-layer properties as surf1–4.
 * 1.4.0 - Surge: layers now shrink toward the center and relax back out, so
 *         water visibly pushes in toward the island instead of rocking. Surge
 *         is delayed by each layer's radius, so outer layers move first.
 *         Surge skew gives a quick push in and a slow draw back. Bob can follow
 *         the surge (water rises as it pushes in). Tilt on layers centered on
 *         the island is off by default (centeredTiltPct), which removes the
 *         side-to-side "rolling around the center" motion. Warns in the console
 *         when a centered layer has no radius set.
 * 1.3.0 - Radial mode: distance-based delay and inward tilt per layer. World-space
 *         tilt. Per-layer radius override. flipTiltSide debug toggle.
 * 1.2.0 - Editor-friendly units (meters, seconds, degrees, percent). Tilt
 *         calculated from each layer's width.
 * 1.1.0 - All variables exposed as properties. Drives up to 4 surf layers.
 * 1.0.0 - Original single-entity version with hard-coded waves and bob.
 */
import * as hz from 'horizon/core';

const VERSION = '1.5.0';
const DEG = Math.PI / 180;
const CENTER_DEADZONE_M = 1; // layers closer than this to center count as "centered"

type Wave = { heightM: number; periodS: number; phaseDeg: number; dirDeg: number };

type Layer = {
  name: string;
  entity: hz.Entity;
  originPos: hz.Vec3;
  originScale: hz.Vec3;
  baseRot: hz.Quaternion;
  halfWidthM: number;
  surgeRefM: number;          // distance at which surgeDistanceM is measured
  timeOffsetS: number;
  headingDeg: number | null;  // null = centered layer (no inward direction)
  radiusM: number;
  tiltPct: number;
  bobPct: number;
  surgePct: number;
};

class OWaterMovement extends hz.Component<typeof OWaterMovement> {
  static propsDefinition = {
    // ---------- Radial (island) mode ----------
    radialMode: { type: hz.PropTypes.Boolean, default: true },
    centerXM: { type: hz.PropTypes.Number, default: 0 },
    centerZM: { type: hz.PropTypes.Number, default: 0 },
    wavesTravelInward: { type: hz.PropTypes.Boolean, default: true },
    waveSpeedMps: { type: hz.PropTypes.Number, default: 8 },

    // ---------- Surge (push in toward the island, draw back out) ----------
    surgeDistanceM: { type: hz.PropTypes.Number, default: 0.6 }, // how far the layer's edge moves inward
    surgePeriodS: { type: hz.PropTypes.Number, default: 9 },
    surgeSkew: { type: hz.PropTypes.Number, default: 0.5 },      // 0 = even, 0.5–0.8 = quick in, slow out
    bobFollowsSurge: { type: hz.PropTypes.Boolean, default: true },

    // ---------- Surf layers (leave any empty to skip it) ----------
    // RadiusM: -1 = measure from the entity's position. For layers centered on the
    // island (rings / big planes), enter the distance from the island to the
    // layer's visible edge, e.g. 120, 90, 60, 40.
    surf1: { type: hz.PropTypes.Entity },
    surf1WidthM: { type: hz.PropTypes.Number, default: 50 },
    surf1RadiusM: { type: hz.PropTypes.Number, default: -1 },
    surf1TimeOffsetS: { type: hz.PropTypes.Number, default: 0 },
    surf1TiltPct: { type: hz.PropTypes.Number, default: 100 },
    surf1BobPct: { type: hz.PropTypes.Number, default: 100 },
    surf1SurgePct: { type: hz.PropTypes.Number, default: 100 },

    surf2: { type: hz.PropTypes.Entity },
    surf2WidthM: { type: hz.PropTypes.Number, default: 50 },
    surf2RadiusM: { type: hz.PropTypes.Number, default: -1 },
    surf2TimeOffsetS: { type: hz.PropTypes.Number, default: 0 },
    surf2TiltPct: { type: hz.PropTypes.Number, default: 85 },
    surf2BobPct: { type: hz.PropTypes.Number, default: 90 },
    surf2SurgePct: { type: hz.PropTypes.Number, default: 100 },

    surf3: { type: hz.PropTypes.Entity },
    surf3WidthM: { type: hz.PropTypes.Number, default: 50 },
    surf3RadiusM: { type: hz.PropTypes.Number, default: -1 },
    surf3TimeOffsetS: { type: hz.PropTypes.Number, default: 0 },
    surf3TiltPct: { type: hz.PropTypes.Number, default: 70 },
    surf3BobPct: { type: hz.PropTypes.Number, default: 80 },
    surf3SurgePct: { type: hz.PropTypes.Number, default: 100 },

    surf4: { type: hz.PropTypes.Entity },
    surf4WidthM: { type: hz.PropTypes.Number, default: 50 },
    surf4RadiusM: { type: hz.PropTypes.Number, default: -1 },
    surf4TimeOffsetS: { type: hz.PropTypes.Number, default: 0 },
    surf4TiltPct: { type: hz.PropTypes.Number, default: 55 },
    surf4BobPct: { type: hz.PropTypes.Number, default: 70 },
    surf4SurgePct: { type: hz.PropTypes.Number, default: 100 },

    surf5: { type: hz.PropTypes.Entity },
    surf5WidthM: { type: hz.PropTypes.Number, default: 50 },
    surf5RadiusM: { type: hz.PropTypes.Number, default: -1 },
    surf5TimeOffsetS: { type: hz.PropTypes.Number, default: 0 },
    surf5TiltPct: { type: hz.PropTypes.Number, default: 50 },
    surf5BobPct: { type: hz.PropTypes.Number, default: 60 },
    surf5SurgePct: { type: hz.PropTypes.Number, default: 100 },

    // ---------- Global ----------
    speedPct: { type: hz.PropTypes.Number, default: 100 },
    randomStart: { type: hz.PropTypes.Boolean, default: true },
    centeredTiltPct: { type: hz.PropTypes.Number, default: 0 }, // tilt on island-centered layers (causes rocking)
    flipTiltSide: { type: hz.PropTypes.Boolean, default: false },

    // ---------- Swell 1 (main swell) ----------
    wave1HeightM: { type: hz.PropTypes.Number, default: 0.25 },
    wave1PeriodS: { type: hz.PropTypes.Number, default: 16.7 },
    wave1PhaseDeg: { type: hz.PropTypes.Number, default: 0 },
    wave1DirDeg: { type: hz.PropTypes.Number, default: 0 },

    // ---------- Swell 2 ----------
    wave2HeightM: { type: hz.PropTypes.Number, default: 0.12 },
    wave2PeriodS: { type: hz.PropTypes.Number, default: 9.1 },
    wave2PhaseDeg: { type: hz.PropTypes.Number, default: 97 },
    wave2DirDeg: { type: hz.PropTypes.Number, default: 20 },

    // ---------- Swell 3 ----------
    wave3HeightM: { type: hz.PropTypes.Number, default: 0.06 },
    wave3PeriodS: { type: hz.PropTypes.Number, default: 5.9 },
    wave3PhaseDeg: { type: hz.PropTypes.Number, default: 180 },
    wave3DirDeg: { type: hz.PropTypes.Number, default: -35 },

    // ---------- Vertical bob ----------
    bobHeightM: { type: hz.PropTypes.Number, default: 0.05 },
    bobPeriodS: { type: hz.PropTypes.Number, default: 14.3 },  // ignored when bobFollowsSurge is on
    bobPhaseDeg: { type: hz.PropTypes.Number, default: 23 },   // ignored when bobFollowsSurge is on
  };

  private t = 0;
  private waves: Wave[] = [];
  private layers: Layer[] = [];

  start() {
    const p = this.props;

    this.waves = [
      { heightM: p.wave1HeightM, periodS: p.wave1PeriodS, phaseDeg: p.wave1PhaseDeg, dirDeg: p.wave1DirDeg },
      { heightM: p.wave2HeightM, periodS: p.wave2PeriodS, phaseDeg: p.wave2PhaseDeg, dirDeg: p.wave2DirDeg },
      { heightM: p.wave3HeightM, periodS: p.wave3PeriodS, phaseDeg: p.wave3PhaseDeg, dirDeg: p.wave3DirDeg },
    ].filter((w) => w.heightM !== 0 && w.periodS > 0);

    type Def = [string, hz.Entity | undefined | null, number, number, number, number, number, number];
    const defs: Def[] = [
      ['surf1', p.surf1, p.surf1WidthM, p.surf1RadiusM, p.surf1TimeOffsetS, p.surf1TiltPct, p.surf1BobPct, p.surf1SurgePct],
      ['surf2', p.surf2, p.surf2WidthM, p.surf2RadiusM, p.surf2TimeOffsetS, p.surf2TiltPct, p.surf2BobPct, p.surf2SurgePct],
      ['surf3', p.surf3, p.surf3WidthM, p.surf3RadiusM, p.surf3TimeOffsetS, p.surf3TiltPct, p.surf3BobPct, p.surf3SurgePct],
      ['surf4', p.surf4, p.surf4WidthM, p.surf4RadiusM, p.surf4TimeOffsetS, p.surf4TiltPct, p.surf4BobPct, p.surf4SurgePct],
      ['surf5', p.surf5, p.surf5WidthM, p.surf5RadiusM, p.surf5TimeOffsetS, p.surf5TiltPct, p.surf5BobPct, p.surf5SurgePct],
    ];

    for (const [name, entity, widthM, radiusM, offsetS, tiltPct, bobPct, surgePct] of defs) {
      if (entity) this.layers.push(this.makeLayer(name, entity, widthM, radiusM, offsetS, tiltPct, bobPct, surgePct));
    }
    if (this.layers.length === 0) {
      this.layers.push(this.makeLayer('self', this.entity, p.surf1WidthM, p.surf1RadiusM, 0, 100, 100, 100));
    }

    this.t = p.randomStart ? Math.random() * 60 : 0;

    console.log(`[OWaterMovement v${VERSION}] ${this.layers.length} layer(s), radialMode=${p.radialMode}`);
    for (const l of this.layers) {
      const heading = l.headingDeg === null ? 'centered' : `${l.headingDeg.toFixed(0)}°`;
      console.log(`  ${l.name}: radius ${l.radiusM.toFixed(1)} m, delay ${l.timeOffsetS.toFixed(2)} s, heading ${heading}`);
      if (p.radialMode && l.headingDeg === null && l.radiusM < CENTER_DEADZONE_M) {
        console.warn(`  ${l.name}: centered on the island with no radius set. Set ${l.name}RadiusM so the surge is delayed per layer.`);
      }
    }

    this.connectLocalBroadcastEvent(hz.World.onUpdate, (payload) => this.update(payload.deltaTime));
  }

  private makeLayer(
    name: string, entity: hz.Entity, widthM: number, radiusOverrideM: number,
    manualOffsetS: number, tiltPct: number, bobPct: number, surgePct: number
  ): Layer {
    const p = this.props;
    const pos = entity.position.get();
    const toCenterX = p.centerXM - pos.x;
    const toCenterZ = p.centerZM - pos.z;
    const autoRadius = Math.sqrt(toCenterX * toCenterX + toCenterZ * toCenterZ);
    const radiusM = radiusOverrideM >= 0 ? radiusOverrideM : autoRadius;
    const halfWidthM = Math.max(widthM, 0.1) / 2;

    let timeOffsetS = manualOffsetS;
    let headingDeg: number | null = null;

    if (p.radialMode) {
      const speed = Math.max(p.waveSpeedMps, 0.01);
      timeOffsetS += (p.wavesTravelInward ? 1 : -1) * (radiusM / speed);
      if (autoRadius >= CENTER_DEADZONE_M) {
        const inwardYaw = Math.atan2(toCenterX, toCenterZ) / DEG;
        headingDeg = p.wavesTravelInward ? inwardYaw : inwardYaw + 180;
      }
    }

    // Surge distance is measured at the layer's visible edge: its radius if
    // centered with a radius set, otherwise its half width.
    const surgeRefM = headingDeg === null && radiusM >= CENTER_DEADZONE_M ? radiusM : halfWidthM;

    return {
      name, entity,
      originPos: pos,
      originScale: entity.scale.get(),
      baseRot: entity.rotation.get() ?? hz.Quaternion.fromEuler(new hz.Vec3(0, 0, 0)),
      halfWidthM, surgeRefM, timeOffsetS, headingDeg, radiusM, tiltPct, bobPct, surgePct,
    };
  }

  /** Skewed sine: +1 = pushed in, -1 = drawn back. Skew makes the push quick and the retreat slow. */
  private surgeSignal(lt: number): number {
    const p = this.props;
    if (p.surgePeriodS <= 0) return 0;
    const x = (2 * Math.PI * lt) / p.surgePeriodS;
    const k = Math.min(Math.max(p.surgeSkew, -0.9), 0.9);
    return Math.sin(x + k * Math.sin(x));
  }

  private update(dt: number) {
    const p = this.props;
    this.t += dt * (p.speedPct / 100);
    const side = p.flipTiltSide ? 1 : -1;

    for (const layer of this.layers) {
      const lt = this.t + layer.timeOffsetS;
      const surge = this.surgeSignal(lt);

      // ----- Tilt (inward lean for off-center layers; mostly off for centered ones) -----
      const centeredMul = layer.headingDeg === null ? p.centeredTiltPct / 100 : 1;
      const tiltMul = (layer.tiltPct / 100) * centeredMul;
      let pitchDeg = 0;
      let rollDeg = 0;
      if (tiltMul !== 0) {
        for (const w of this.waves) {
          const edgeRiseM = w.heightM * tiltMul * Math.sin((2 * Math.PI * lt) / w.periodS + w.phaseDeg * DEG);
          const tiltDeg = Math.atan(edgeRiseM / layer.halfWidthM) / DEG;
          const yaw = (layer.headingDeg !== null ? layer.headingDeg + w.dirDeg : w.dirDeg) * DEG;
          pitchDeg += tiltDeg * Math.cos(yaw);
          rollDeg += side * tiltDeg * Math.sin(yaw);
        }
      }
      const delta = hz.Quaternion.fromEuler(new hz.Vec3(pitchDeg, 0, rollDeg));
      layer.entity.rotation.set(hz.Quaternion.mul(delta, layer.baseRot));

      // ----- Surge: shrink toward center (push in), relax back out -----
      const surgeM = p.surgeDistanceM * (layer.surgePct / 100) * surge;
      const scaleMul = Math.max(1 - surgeM / layer.surgeRefM, 0.01);
      const s = layer.originScale;
      layer.entity.scale.set(new hz.Vec3(s.x * scaleMul, s.y * scaleMul, s.z * scaleMul));

      // ----- Bob: rises as water pushes in (or independent) -----
      const bobWave = p.bobFollowsSurge
        ? surge
        : p.bobPeriodS > 0
          ? Math.sin((2 * Math.PI * lt) / p.bobPeriodS + p.bobPhaseDeg * DEG)
          : 0;
      const bob = p.bobHeightM * (layer.bobPct / 100) * bobWave;

      // Off-center layers also slide toward the island during surge.
      let ox = layer.originPos.x;
      let oz = layer.originPos.z;
      if (layer.headingDeg !== null) {
        const h = layer.headingDeg * DEG;
        ox += Math.sin(h) * surgeM;
        oz += Math.cos(h) * surgeM;
      }
      layer.entity.position.set(new hz.Vec3(ox, layer.originPos.y + bob, oz));
    }
  }
}

hz.Component.register(OWaterMovement);