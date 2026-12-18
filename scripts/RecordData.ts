import { Component, PropTypes } from 'horizon/core';

/**
 * A data component to associate a specific audio entity with a record entity.
 * This allows other scripts, like a record player, to know which music to play
 * when this record is used.
 */
export class RecordData extends Component<typeof RecordData> {
  // Defines the properties that can be set on this component in the editor.
  static propsDefinition = {
    // An entity reference, intended to point to an AudioGizmo that will be played.
    musicToPlay: { type: PropTypes.Entity },
  };

  /**
   * The start method is required for all components. Since this component only
   * holds data, no initialization logic is needed here.
   */
  override start() {
    // This component is for data storage, so no logic is needed on start.
  }
}

// Register the component with the Horizon Worlds system.
Component.register(RecordData);