import { Component } from 'horizon/core';

export class RecordPhysicsFixer extends Component<typeof RecordPhysicsFixer> {
  static propsDefinition = {};

  override start() {
    // This component is intentionally left empty to disable its previous functionality.
  }
}

Component.register(RecordPhysicsFixer);