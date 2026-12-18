import { Component, PropTypes, Entity, Player, CodeBlockEvents, World, EventSubscription, EntityInteractionMode, AudioGizmo, PhysicalEntity, PhysicsForceMode } from 'horizon/core';

// This interface helps ensure the RecordSpinner component has the expected methods.
interface IRecordSpinner extends Component {
  startSpinning(): void;
  stopSpinning(): void;
}

// This script assumes a 'RecordData' component exists on your record entities.
// It should look something like this:
//
// import { Component, PropTypes } from 'horizon/core';
// export class RecordData extends Component<typeof RecordData> {
//   static propsDefinition = {
//     musicToPlay: { type: PropTypes.Entity }, // This should be an AudioGizmo
//   };
//   override start() {}
// }
// Component.register(RecordData);

export class AdvancedRecordPlayer extends Component<typeof AdvancedRecordPlayer> {
  static propsDefinition = {
    recordSnapPoint: { type: PropTypes.Entity },
  };

  private readonly RECORD_TAG = 'record';
  private activeRecord: Entity | null = null;
  private currentAudioGizmo: AudioGizmo | null = null;
  private updateSubscription: EventSubscription | null = null;
  private grabSubscription: EventSubscription | null = null;
  private cooldownActive: boolean = false;
  private recordSpinner: IRecordSpinner | null = null;

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnEntityEnterTrigger,
      (record: Entity) => this.onRecordEnter(record)
    );
  }

  override start() {
    if (!this.props.recordSnapPoint) {
      console.warn("AdvancedRecordPlayer: 'recordSnapPoint' prop is not set. The record player will not function.");
    } else {
      // Find the RecordSpinner component on the snap point entity.
      const spinnerComponent = this.props.recordSnapPoint.getComponents().find(c => c.constructor.name === 'RecordSpinner') as IRecordSpinner;
      if (spinnerComponent) {
        this.recordSpinner = spinnerComponent;
      } else {
        console.warn("AdvancedRecordPlayer: Could not find 'RecordSpinner' component on the 'recordSnapPoint' entity.");
      }
    }
  }

  private onRecordEnter(record: Entity) {
    if (this.cooldownActive || this.activeRecord || !record.tags.contains(this.RECORD_TAG)) {
      return;
    }

    if (!this.props.recordSnapPoint) {
      return;
    }

    const recordDataComponent = record.getComponents().find(c => c.constructor.name === 'RecordData') as any;
    if (!recordDataComponent || !recordDataComponent.props.musicToPlay) {
      console.warn(`AdvancedRecordPlayer: Record '${record.name.get()}' is missing a 'RecordData' component or 'musicToPlay' is not set.`);
      return;
    }

    const musicEntity = recordDataComponent.props.musicToPlay as Entity;
    const audioGizmo = musicEntity.as(AudioGizmo);

    if (!audioGizmo) {
      console.warn(`AdvancedRecordPlayer: The 'musicToPlay' on record '${record.name.get()}' is not an AudioGizmo.`);
      return;
    }

    this.activeRecord = record;
    this.currentAudioGizmo = audioGizmo;

    this.activeRecord.interactionMode.set(EntityInteractionMode.Grabbable);
    this.updateSubscription = this.connectLocalBroadcastEvent(World.onUpdate, () => this.snapRecord());

    this.currentAudioGizmo.play();
    
    this.recordSpinner?.startSpinning();
    
    this.grabSubscription = this.connectCodeBlockEvent(
      this.activeRecord,
      CodeBlockEvents.OnGrabStart,
      (isRightHand: boolean, player: Player) => this.onRecordGrabbed()
    );
  }

  private snapRecord() {
    if (this.activeRecord && this.props.recordSnapPoint) {
      const snapPosition = this.props.recordSnapPoint.position.get();
      const snapRotation = this.props.recordSnapPoint.rotation.get();
      this.activeRecord.position.set(snapPosition);
      this.activeRecord.rotation.set(snapRotation);
    }
  }

  private onRecordGrabbed() {
    if (!this.activeRecord) return;

    this.currentAudioGizmo?.stop();
    this.updateSubscription?.disconnect();
    this.updateSubscription = null;

    this.recordSpinner?.stopSpinning();

    this.activeRecord.interactionMode.set(EntityInteractionMode.Both);

    this.cleanupActiveRecord();
    this.startCooldown();
  }

  private cleanupActiveRecord() {
    this.grabSubscription?.disconnect();
    this.grabSubscription = null;
    this.activeRecord = null;
    this.currentAudioGizmo = null;
  }

  private startCooldown() {
    this.cooldownActive = true;
    this.async.setTimeout(() => {
      this.cooldownActive = false;
    }, 1000); // 1-second cooldown
  }

  override dispose() {
    this.updateSubscription?.disconnect();
    this.grabSubscription?.disconnect();
  }
}

Component.register(AdvancedRecordPlayer);