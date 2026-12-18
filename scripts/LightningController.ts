import { Component, PropTypes, Color, DynamicLightGizmo, AudioGizmo } from 'horizon/core';

export class LightningController extends Component<typeof LightningController> {
  static propsDefinition = {
    // The Dynamic Light gizmo to control for the lightning effect.
    light: { type: PropTypes.Entity },
    // The color of the lightning flash.
    flashColor: { type: PropTypes.Color, default: new Color(0.9, 0.95, 1.0) },
    // The brightness of the lightning flash (0-10).
    intensity: { type: PropTypes.Number, default: 10 },
    // The number of times the light will flash.
    flashCount: { type: PropTypes.Number, default: 3 },
    // The minimum time in seconds to wait before the next lightning strike.
    minWaitTime: { type: PropTypes.Number, default: 15 },
    // The maximum time in seconds to wait before the next lightning strike.
    maxWaitTime: { type: PropTypes.Number, default: 45 },
    // The AudioGizmo to play for the thunder sound.
    thunderSound: { type: PropTypes.Entity },
  };

  override start() {
    // Ensure the light is off when the world starts.
    if (this.props.light) {
      this.props.light.as(DynamicLightGizmo)?.enabled.set(false);
    }
    // Start the lightning loop.
    this.scheduleNextStrike();
  }

  /**
   * Public function to manually trigger a lightning strike from another script.
   */
  public triggerLightning() {
    this.performLightningStrike();
  }

  private scheduleNextStrike() {
    // Calculate a random delay within the specified min/max range.
    const delay =
      (Math.random() * (this.props.maxWaitTime - this.props.minWaitTime) +
        this.props.minWaitTime) *
      1000;

    // Set a timer to trigger the next lightning strike.
    this.async.setTimeout(() => {
      this.performLightningStrike();
      // After the strike is performed, schedule the next one to create a loop.
      this.scheduleNextStrike();
    }, delay);
  }

  private performLightningStrike() {
    const light = this.props.light?.as(DynamicLightGizmo);
    if (!light) {
      console.warn('LightningController: No light entity assigned in props.');
      return;
    }

    console.log('Lightning triggered!');

    // Set the light's properties for the flash effect.
    light.color.set(this.props.flashColor);
    light.intensity.set(this.props.intensity);

    // Play the thunder sound if it's assigned.
    if (this.props.thunderSound) {
      this.props.thunderSound.as(AudioGizmo)?.play();
    }

    let totalDelay = 0;
    for (let i = 0; i < this.props.flashCount; i++) {
      // Schedule the light to turn on.
      this.async.setTimeout(() => {
        light.enabled.set(true);
      }, totalDelay);
      totalDelay += 50 + Math.random() * 80; // Short on-duration

      // Schedule the light to turn off.
      this.async.setTimeout(() => {
        light.enabled.set(false);
      }, totalDelay);
      totalDelay += 60 + Math.random() * 100; // Short off-duration
    }
  }
}

Component.register(LightningController);