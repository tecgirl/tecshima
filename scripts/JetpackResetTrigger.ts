import { Component, Player, CodeBlockEvents, PropTypes, Entity, PlayerDeviceType } from 'horizon/core';

// Reference the global jetpack registry
declare global {
  var GLOBAL_JETPACK_REGISTRY: Map<number, any>;
}

function resolvePlayerFrom(other: Entity): Player | null {
  // Works across common collider setups
  try { const p = (other as any).getOwnerPlayer?.(); if (p) return p as Player; } catch {}
  try { const p = (other as any).as?.(Player); if (p) return p as Player; } catch {}
  return null;
}

export class JetpackResetTrigger extends Component<typeof JetpackResetTrigger> {
  static propsDefinition = {
    // Direct reference to the reset manager entity
    resetManagerEntity: { type: PropTypes.Entity, default: undefined },
  };

  override preStart() {
    // Connect to the trigger event that fires when a player enters.
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterTrigger,
      (player: Player) => this.onPlayerEnter(player),
    );
  }

  override start() {
    console.log('JetpackResetTrigger started - using DUAL approach (registry + direct reference)');
    
    // Initialize the registry if it doesn't exist
    if (typeof globalThis.GLOBAL_JETPACK_REGISTRY === 'undefined') {
      globalThis.GLOBAL_JETPACK_REGISTRY = new Map();
      console.log('JetpackResetTrigger: Initialized global registry');
    }

    // Log if we have a direct reference to reset manager
    if (this.props.resetManagerEntity) {
      console.log('JetpackResetTrigger: Has direct reference to reset manager entity');
    } else {
      console.log('JetpackResetTrigger: No direct reference to reset manager - will try to find it');
    }
  }

  private onPlayerEnter(player: Player) {
    console.log(`\n=== Player ${player.name.get()} (ID: ${player.id}) entered reset trigger ===`);

    // ---------- NEW: VR-only behavior ----------
    let isVR = false;
    try {
      isVR = player.deviceType.get && player.deviceType.get() === PlayerDeviceType.VR;
    } catch { /* noop */ }

    if (isVR) {
      // Only rack if the VR player is wearing a jetpack
      const reg = globalThis.GLOBAL_JETPACK_REGISTRY;
      if (reg && reg.has(player.id)) {
        const jetpack = reg.get(player.id);
        try {
          if (typeof jetpack?.tryResetFromZone === 'function') {
            jetpack.tryResetFromZone(player); // preferred path (checks VR + ownership internally)
          } else if (typeof jetpack?.resetJetpack === 'function') {
            jetpack.resetJetpack(); // fallback if you didn't add tryResetFromZone
          } else if (typeof jetpack?.unequipJetpack === 'function' && jetpack.equippedBy) {
            jetpack.unequipJetpack(jetpack.equippedBy);
          }
          console.log(`✅ VR player wearing jetpack — racked for ${player.name.get()}`);
        } catch (e) {
          console.log(`VR rack error for ${player.name.get()}:`, e);
        }
      } else {
        console.log('VR player not wearing a jetpack — no action.');
      }
      console.log('=== Reset trigger complete (VR path) ===\n');
      return; // IMPORTANT: don’t run non-VR fallbacks for VR players
    }
    // ---------- END NEW VR block ----------

    // ---------- Original non-VR behavior below ----------
    let resetSuccess = false;

    // Method 1: Try global registry first
    if (typeof globalThis.GLOBAL_JETPACK_REGISTRY !== 'undefined' && globalThis.GLOBAL_JETPACK_REGISTRY) {
      console.log(`Global registry exists with ${globalThis.GLOBAL_JETPACK_REGISTRY.size} jetpacks`);
      
      // Log all registered players for debugging
      if (globalThis.GLOBAL_JETPACK_REGISTRY.size > 0) {
        const registeredIds = Array.from(globalThis.GLOBAL_JETPACK_REGISTRY.keys());
        console.log(`Registered player IDs: [${registeredIds.join(', ')}]`);
        console.log(`Looking for player ID: ${player.id}`);
      }
      
      const jetpack = globalThis.GLOBAL_JETPACK_REGISTRY.get(player.id);
      
      if (jetpack) {
        console.log(`Found jetpack for player ${player.name.get()} in global registry`);
        
        try {
          if (typeof jetpack.resetJetpack === 'function') {
            jetpack.resetJetpack();
            console.log(`Successfully reset jetpack via global registry for player ${player.name.get()}`);
            resetSuccess = true;
          } else if (typeof jetpack.unequipJetpack === 'function' && jetpack.equippedBy) {
            // Try alternate reset method
            jetpack.unequipJetpack(jetpack.equippedBy);
            console.log(`Successfully unequipped jetpack for player ${player.name.get()}`);
            resetSuccess = true;
          }
        } catch (error) {
          console.log(`Error resetting jetpack via registry: ${error}`);
        }
      } else {
        console.log(`No jetpack found in global registry for player ${player.name.get()}`);
      }
    } else {
      console.log('Global registry is undefined or empty');
    }

    // Method 2: Force reset ALL jetpacks if specific reset failed
    if (!resetSuccess && globalThis.GLOBAL_JETPACK_REGISTRY && globalThis.GLOBAL_JETPACK_REGISTRY.size > 0) {
      console.log('Player-specific reset failed, trying to reset ALL jetpacks...');
      
      try {
        let forceResetCount = 0;
        const allJetpacks = Array.from(globalThis.GLOBAL_JETPACK_REGISTRY.values());
        
        allJetpacks.forEach((jetpack, index) => {
          if (jetpack) {
            try {
              // Try resetJetpack method first
              if (typeof jetpack.resetJetpack === 'function') {
                jetpack.resetJetpack();
                forceResetCount++;
                console.log(`Force reset jetpack ${index + 1} via resetJetpack()`);
              } 
              // Try unequipJetpack method as fallback
              else if (typeof jetpack.unequipJetpack === 'function' && jetpack.equippedBy) {
                jetpack.unequipJetpack(jetpack.equippedBy);
                forceResetCount++;
                console.log(`Force reset jetpack ${index + 1} via unequipJetpack()`);
              }
              // Try manual cleanup as last resort
              else {
                if (jetpack.equippedBy) {
                  globalThis.GLOBAL_JETPACK_REGISTRY.delete(jetpack.equippedBy.id);
                  jetpack.isEquipped = false;
                  jetpack.equippedBy = null;
                  jetpack.triggerHeld = false;
                  forceResetCount++;
                  console.log(`Force reset jetpack ${index + 1} via manual cleanup`);
                }
              }
            } catch (error) {
              console.log(`Error force resetting jetpack ${index + 1}: ${error}`);
            }
          }
        });
        
        if (forceResetCount > 0) {
          console.log(`Force reset ${forceResetCount} jetpacks from global registry`);
          resetSuccess = true;
        }
      } catch (error) {
        console.log(`Error in force reset: ${error}`);
      }
    }

    // Method 3: Clear the entire registry if nothing worked
    if (!resetSuccess && globalThis.GLOBAL_JETPACK_REGISTRY) {
      console.log('All reset methods failed, clearing entire global registry...');
      try {
        globalThis.GLOBAL_JETPACK_REGISTRY.clear();
        console.log('Global jetpack registry cleared');
        resetSuccess = true;
      } catch (error) {
        console.log(`Error clearing registry: ${error}`);
      }
    }

    // Final result
    if (resetSuccess) {
      console.log(`✅ Successfully reset jetpack(s) for player ${player.name.get()}`);
    } else {
      console.log(`❌ FAILED to reset any jetpacks for player ${player.name.get()}`);
      console.log('Debug: Registry might not be populated or jetpacks not properly registered');
    }

    console.log('=== Reset trigger complete ===\n');
  }
}

Component.register(JetpackResetTrigger);
