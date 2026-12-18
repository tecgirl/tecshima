import { Component, Player, AIAgentGizmo } from 'horizon/core';

/**
 * Manages conversation states for an AI Agent.
 * This component should be attached to the same entity as the AIAgentGizmo.
 */
export class ConversationHandler extends Component<typeof ConversationHandler> {
  static propsDefinition = {};

  override start() {
    // This component primarily exposes methods for other scripts to call.
  }

  /**
   * Starts a conversation with the AI Agent for a specific player.
   * This method is intended to be called from other scripts, such as a trigger.
   * @param player The player initiating the conversation.
   */
  public startConversation(player: Player) {
    console.log(`Starting conversation for player: ${player.name.get()}`);
    const agentGizmo = this.entity.as(AIAgentGizmo);

    if (agentGizmo) {
      // The AIAgentGizmo API does not include a 'startConversationForPlayer' method.
      // Custom logic, like making the agent face the player, would be added here.
      console.log(`Conversation logic initiated for AI Agent: ${this.entity.name.get()}`);
    } else {
      console.warn('ConversationHandler: Component is not attached to an entity with an AIAgentGizmo.');
    }
  }

  /**
   * Ends the current conversation with the AI Agent.
   * This method is intended to be called from other scripts.
   */
  public endConversation() {
    console.log('Ending conversation.');
    const agentGizmo = this.entity.as(AIAgentGizmo);

    if (agentGizmo) {
      // The AIAgentGizmo API does not include an 'endConversation' method.
      // Custom logic, like making the agent resume patrolling, would be added here.
      console.log(`Conversation logic terminated for AI Agent: ${this.entity.name.get()}`);
    } else {
      console.warn('ConversationHandler: Component is not attached to an entity with an AIAgentGizmo.');
    }
  }
}

Component.register(ConversationHandler);