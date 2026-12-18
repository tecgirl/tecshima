import { Component, PropTypes, Entity, Player, CodeBlockEvents, AudioGizmo, World, EventSubscription, EntityInteractionMode, Vec3, PhysicalEntity, PhysicsForceMode } from 'horizon/core';

// This interface helps ensure the RecordSpinner component has the expected methods.
interface IRecordSpinner extends Component {
  startSpinning(): void;
  stopSpinning(): void;
}

// This script assumes a 'RecordData' component exists on your record entities.
// It should look something like this:
//
// class RecordData extends Component<typeof RecordData> {
//   static propsDefinition = {
//     musicToPlay: { type: PropTypes.Entity }, // This should be an AudioGizmo
//   };
//   override start() {}
// }
// Component.register(RecordData);

export class UnifiedRecordPlayer extends Component<typeof UnifiedRecordPlayer> {
  static propsDefinition = {
    recordSnapPoint: { type: PropTypes.Entity },
  };

  private readonly RECORD_TAG = 'record';
  private activeRecord: Entity | null = null;
  private currentAudioGizmo: AudioGizmo | null = null;
  private updateSubscription: EventSubscription | null = null;
  private grabSubscription: EventSubscription | null = null;
  private cooldownActive: boolean = false;
  private isInitializing: boolean = true;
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
      console.warn("UnifiedRecordPlayer: 'recordSnapPoint' prop is not set. The record player will not function.");
    } else {
      // Find the RecordSpinner component on the snap point entity.
      const spinnerComponent = this.props.recordSnapPoint.getComponents().find(c => c.constructor.name === 'RecordSpinner') as IRecordSpinner;
      if (spinnerComponent) {
        this.recordSpinner = spinnerComponent;
      } else {
        console.warn("UnifiedRecordPlayer: Could not find 'RecordSpinner' component on the 'recordSnapPoint' entity.");
      }
    }

    // Prevent trigger activation for records inside at world start.
    this.isInitializing = true;
    this.async.setTimeout(() => {
      this.isInitializing = false;
    }, 500); // Short delay to let the world settle.
  }

  private onRecordEnter(record: Entity) {
    // Use the gameplay tag for identification, as collisionObjectTag is not available on Entity.
    if (this.isInitializing || this.cooldownActive || this.activeRecord || !record.tags.contains(this.RECORD_TAG)) {
      return;
    }

    if (!this.props.recordSnapPoint) {
      return;
    }

    const recordDataComponent = record.getComponents().find(c => c.constructor.name === 'RecordData') as any;
    if (!recordDataComponent) {
      console.warn(`UnifiedRecordPlayer: Record '${record.name.get()}' is missing a 'RecordData' component.`);
      return;
    }

    const musicEntity = recordDataComponent.props.musicToPlay as Entity | undefined;
    const audioGizmo = musicEntity?.as(AudioGizmo);

    if (!audioGizmo) {
      console.warn(`UnifiedRecordPlayer: Record '${record.name.get()}' does not have a valid AudioGizmo in its RecordData.`);
      return;
    }

    this.activeRecord = record;
    this.currentAudioGizmo = audioGizmo;

    // Make the record kinematic (Grabbable) so it can be moved by script without physics interference.
    this.activeRecord.interactionMode.set(EntityInteractionMode.Grabbable);
    this.updateSubscription = this.connectLocalBroadcastEvent(World.onUpdate, () => this.snapRecord());

    this.currentAudioGizmo.play();
    
    // Start spinning the record.
    if (this.recordSpinner) {
      this.recordSpinner.startSpinning();
    }

    // Listen for when the active record is grabbed.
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

    // Stop spinning the record.
    if (this.recordSpinner) {
      this.recordSpinner.stopSpinning();
    }

    // Make the record a dynamic physics object again.
    this.activeRecord.interactionMode.set(EntityInteractionMode.Both);

    // Apply a small upward velocity to 'pop' the record out of any intersecting geometry.
    const physEntity = this.activeRecord.as(PhysicalEntity);
    if (physEntity) {
      physEntity.applyForce(new Vec3(0, 0.5, 0), PhysicsForceMode.VelocityChange);
    }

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
    // A short cooldown to prevent the record from immediately re-snapping after being grabbed.
    this.async.setTimeout(() => {
      this.cooldownActive = false;
    }, 500);
  }

  override dispose() {
    this.updateSubscription?.disconnect();
    this.grabSubscription?.disconnect();
  }
}

Component.register(UnifiedRecordPlayer);