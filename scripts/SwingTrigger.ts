import { Component, PropTypes, CodeBlockEvents, Entity, Player } from 'horizon/core';

// This interface defines the expected shape of the WeaponSwing component.
// It helps with type-checking and makes the code's intent clearer.
interface IWeaponSwing extends Component {
  triggerSwing(): void;
  alignToHand(player: Player, isRightHand: boolean): void;
  detachFromHand(): void;
}

class SwingTrigger extends Component<typeof SwingTrigger> {
  static propsDefinition = {
    // A reference to the entity that has the WeaponSwing script attached.
    weaponEntity: { type: PropTypes.Entity },
  };

  private weaponComponent: IWeaponSwing | null = null;
  private isHeld: boolean = false;

  override preStart() {
    // Connect to the grab and release events to manage the weapon's state.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabStart,
      (isRightHand: boolean, player: Player) => this.onGrabStart(player, isRightHand)
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnGrabEnd,
      () => this.onGrabEnd()
    );

    // Listen for the index trigger press to initiate a swing.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnIndexTriggerDown,
      () => this.onIndexTriggerDown()
    );
  }

  override start() {
    if (!this.props.weaponEntity) {
      console.warn("SwingTrigger: 'weaponEntity' property is not set.");
      return;
    }

    // Find the WeaponSwing component on the target entity.
    // This is a robust way to find the component by checking for its methods.
    const components = this.props.weaponEntity.getComponents();
    for (const component of components) {
      const potentialWeapon = component as any;
      if (
        potentialWeapon &&
        typeof potentialWeapon.triggerSwing === 'function' &&
        typeof potentialWeapon.alignToHand === 'function' &&
        typeof potentialWeapon.detachFromHand === 'function'
      ) {
        this.weaponComponent = potentialWeapon as IWeaponSwing;
        break; // Found the component, no need to check further.
      }
    }

    if (!this.weaponComponent) {
      console.warn("SwingTrigger: Could not find a valid 'WeaponSwing' component on the 'weaponEntity'.");
    }
  }

  private onGrabStart(player: Player, isRightHand: boolean): void {
    this.isHeld = true;
    // Tell the weapon to align itself to the player's hand.
    this.weaponComponent?.alignToHand(player, isRightHand);
  }

  private onGrabEnd(): void {
    this.isHeld = false;
    // Tell the weapon to detach from the player's hand.
    this.weaponComponent?.detachFromHand();
  }

  private onIndexTriggerDown(): void {
    // Only trigger the swing if the handle is being held.
    if (this.isHeld) {
      this.weaponComponent?.triggerSwing();
    }
  }
}

Component.register(SwingTrigger);