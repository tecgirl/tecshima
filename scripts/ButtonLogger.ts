import { Component, PlayerControls, PlayerInputAction, ButtonIcon, World, Player, PlayerInput } from 'horizon/core';

export class ButtonLogger extends Component<typeof ButtonLogger> {
  private connectedInputs: { action: string; input: PlayerInput; icon: ButtonIcon }[] = [];
  private lastInputTime = 0;
  private frameCount = 0;

  override start() {
    console.log("[ButtonLogger] Input Spy Initialized");
    this.registerAllInputs();
    this.connectLocalBroadcastEvent(World.onUpdate, () => {
      this.monitorActiveInputs();
    });
  }

  private registerAllInputs() {
    console.log("[ButtonLogger] Registering all available input actions...");

    const actions = [
      PlayerInputAction.Jump,
      PlayerInputAction.RightPrimary,
      PlayerInputAction.RightSecondary,
      PlayerInputAction.RightTertiary,
      PlayerInputAction.RightGrip,
      PlayerInputAction.RightTrigger,
      PlayerInputAction.LeftPrimary,
      PlayerInputAction.LeftSecondary,
      PlayerInputAction.LeftTertiary,
      PlayerInputAction.LeftGrip,
      PlayerInputAction.LeftTrigger,
    ];

    let successCount = 0;
    let failCount = 0;

    actions.forEach(action => {
      const actionName = this.getActionName(action);
      try {
        const input = PlayerControls.connectLocalInput(action, ButtonIcon.None, this);
        
        input.registerCallback((inputAction: PlayerInputAction, pressed: boolean) => {
          const currentTime = Date.now();
          if (pressed && (currentTime - this.lastInputTime) > 100) { // Debounce
            this.lastInputTime = currentTime;
            console.log(`[ButtonLogger] 🎮 ${this.getActionName(inputAction)} PRESSED`);
          }
        });
        
        this.connectedInputs.push({
          action: actionName,
          input: input,
          icon: ButtonIcon.None
        });
        successCount++;
        
      } catch (err) {
        console.warn(`[ButtonLogger] ❌ Failed to register: ${actionName}`, err);
        failCount++;
      }
    });

    console.log(`[ButtonLogger] Registration complete: ${successCount} success, ${failCount} failed`);
  }

  private getActionName(action: PlayerInputAction): string {
    // This provides a string representation for the enum value.
    return PlayerInputAction[action as any];
  }

  private monitorActiveInputs() {
    this.frameCount++;
    
    if (this.frameCount % 300 === 0) { // Every ~5 seconds at 60fps
      console.log(`[ButtonLogger] 📈 Frame ${this.frameCount}: Monitoring active inputs...`);
      console.log(`[ButtonLogger] Total connected inputs: ${this.connectedInputs.length}`);
    }
  }

  override dispose() {
    console.log(`[ButtonLogger] Disposing - disconnecting ${this.connectedInputs.length} inputs`);
    this.connectedInputs.forEach(inputInfo => {
      try {
        inputInfo.input.disconnect();
      } catch (error) {
        console.warn(`[ButtonLogger] Error disconnecting input ${inputInfo.action}:`, error);
      }
    });
    this.connectedInputs = [];
    super.dispose();
  }
}

Component.register(ButtonLogger);