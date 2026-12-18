import { Component, PropTypes, Player, Entity, CodeBlockEvents, AIAgentGizmo } from 'horizon/core';

// This interface defines the methods your custom AI component should have.
// Attach a component that implements these methods to your 'aiAgentEntity'.
interface IActivatableAgent extends Component {
  activateForPlayer(player: Player): void;
  deactivateForPlayer(player: Player): void;
}

export class AIAgentActivator extends Component<typeof AIAgentActivator> {
  static propsDefinition = {
    // The entity containing the AIAgentGizmo and your custom AI script.
    aiAgentEntity: { type: PropTypes.Entity },
  };

  override preStart() {
    // Connect to the trigger enter and exit events.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player)
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerExitTrigger,
      (player: Player) => this.onPlayerExit(player)
    );
  }

  override start() {
    // No initialization needed in start.
  }

  private onPlayerEnter(player: Player) {
    if (!this.props.aiAgentEntity) {
      console.warn("AIAgentActivator: 'aiAgentEntity' property is not set.");
      return;
    }

    // Check if the entity is an AIAgentGizmo
    const agentGizmo = this.props.aiAgentEntity.as(AIAgentGizmo);
    if (!agentGizmo) {
        console.warn("AIAgentActivator: The 'aiAgentEntity' is not an AIAgentGizmo.");
        return;
    }

    // Find and activate the custom AI component on the entity
    const components = this.props.aiAgentEntity.getComponents();
    let activated = false;
    for (const component of components) {
      const agentComponent = component as IActivatableAgent;
      if (agentComponent && typeof agentComponent.activateForPlayer === 'function') {
        agentComponent.activateForPlayer(player);
        activated = true;
        break; // Activate the first matching component
      }
    }
    
    if (!activated) {
        console.warn("AIAgentActivator: No component with an 'activateForPlayer(player)' method found on the target entity.");
    }
  }

  private onPlayerExit(player: Player) {
    if (!this.props.aiAgentEntity) {
      console.warn("AIAgentActivator: 'aiAgentEntity' property is not set.");
      return;
    }

    // Find and deactivate the custom AI component on the entity
    const components = this.props.aiAgentEntity.getComponents();
    let deactivated = false;
    for (const component of components) {
      const agentComponent = component as IActivatableAgent;
      if (agentComponent && typeof agentComponent.deactivateForPlayer === 'function') {
        agentComponent.deactivateForPlayer(player);
        deactivated = true;
        break; // Deactivate the first matching component
      }
    }

    if (!deactivated) {
        console.warn("AIAgentActivator: No component with a 'deactivateForPlayer(player)' method found on the target entity.");
    }
  }
}

Component.register(AIAgentActivator);