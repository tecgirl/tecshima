import * as hz from 'horizon/core';

/**
 * TesseractVisibility
 *
 * Same pattern as TreehouseVisibility, for the tesseract area:
 * - The tesseract (and anything tagged `tesseractOnly`) is visible ONLY to
 *   players currently inside the tesseract trigger area. Hidden from everyone
 *   else, and hidden again the moment a player leaves.
 * - A player counts as inside when they enter the area trigger, or when they
 *   join the world at the tesseract spawn point (checked by distance, since a
 *   trigger doesn't always fire for a player who appears inside it).
 *
 * Setup:
 * - Attach to any empty object. Keep the script in Default (server) mode.
 * - Keep "Visible" checked in the editor on the tesseract and every tagged
 *   object; per-player visibility only works on entities visible overall.
 * - Set the trigger to trigger on Players, and size it to cover the whole
 *   tesseract area (including any spawn/teleport arrival point).
 *
 * Changelog
 * 1.0.0 - Initial version, based on TreehouseVisibility: trigger + spawn-point
 *         check, tesseract root prop, `tesseractOnly` Gameplay Tag for extra
 *         objects, console logging.
 */
const SCRIPT_VERSION = '1.0.0';

class TesseractVisibility extends hz.Component<typeof TesseractVisibility> {
  static propsDefinition = {
    tesseract: { type: hz.PropTypes.Entity },        // the tesseract area (group or single object)
    areaTrigger: { type: hz.PropTypes.Entity },      // trigger zone around the tesseract area
    tesseractSpawn: { type: hz.PropTypes.Entity },   // optional spawn point inside the area
    // Any object with this Gameplay Tag follows the tesseract's visibility, wherever
    // it sits in the hierarchy. Groups work too (children are included).
    hiddenTag: { type: hz.PropTypes.String, default: 'tesseractOnly' },
    spawnCheckRadius: { type: hz.PropTypes.Number, default: 4 },
    spawnCheckDelayMs: { type: hz.PropTypes.Number, default: 500 },
  };

  // Players currently inside the tesseract area (keyed by player id).
  private inside = new Map<number, hz.Player>();
  // Every entity that should only be visible to players inside.
  private parts: hz.Entity[] = [];

  start() {
    console.log(`[TesseractVisibility] v${SCRIPT_VERSION} starting.`);

    this.collectParts();

    // Start hidden from everyone.
    this.applyVisibility();

    const trigger = this.props.areaTrigger;
    if (trigger) {
      this.connectCodeBlockEvent(trigger, hz.CodeBlockEvents.OnPlayerEnterTrigger, (player: hz.Player) => {
        this.setInside(player, true);
      });
      this.connectCodeBlockEvent(trigger, hz.CodeBlockEvents.OnPlayerExitTrigger, (player: hz.Player) => {
        this.setInside(player, false);
      });
    } else {
      console.warn('[TesseractVisibility] No areaTrigger connected; the tesseract will stay hidden.');
    }

    // Covers joining the world at the tesseract spawn point.
    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerEnterWorld, (player: hz.Player) => {
      this.async.setTimeout(() => this.checkSpawnedHere(player), this.props.spawnCheckDelayMs);
    });

    this.connectCodeBlockEvent(this.entity, hz.CodeBlockEvents.OnPlayerExitWorld, (player: hz.Player) => {
      if (this.inside.delete(player.id)) {
        this.applyVisibility();
      }
    });
  }

  private collectParts() {
    const roots: (hz.Entity | undefined | null)[] = [this.props.tesseract];
    if (this.props.hiddenTag) {
      const tagged = this.world.getEntitiesWithTags([this.props.hiddenTag]);
      roots.push(...tagged);
      console.log(`[TesseractVisibility] Found ${tagged.length} object(s) tagged "${this.props.hiddenTag}".`);
    }

    // Collect everything once, skipping duplicates (e.g. a tagged child of a tagged group).
    const seen = new Set<string>();
    for (const root of roots) {
      if (!root) continue;
      for (const part of this.collectWithDescendants(root)) {
        const key = part.id.toString();
        if (!seen.has(key)) {
          seen.add(key);
          this.parts.push(part);
        }
      }
    }
    console.log(`[TesseractVisibility] Managing ${this.parts.length} entit${this.parts.length === 1 ? 'y' : 'ies'}.`);
  }

  private checkSpawnedHere(player: hz.Player) {
    const spawn = this.props.tesseractSpawn;
    if (!spawn) return;
    // The player might have left during the delay.
    if (!this.world.getPlayers().some(p => p.id === player.id)) return;

    const dist = player.position.get().distance(spawn.position.get());
    if (dist <= this.props.spawnCheckRadius) {
      this.setInside(player, true);
    }
  }

  private setInside(player: hz.Player, isInside: boolean) {
    const wasInside = this.inside.has(player.id);
    if (wasInside === isInside) return;

    if (isInside) {
      this.inside.set(player.id, player);
    } else {
      this.inside.delete(player.id);
    }
    console.log(`[TesseractVisibility] ${player.name.get()} ${isInside ? 'entered' : 'left'} (inside: ${this.inside.size}).`);
    this.applyVisibility();
  }

  private applyVisibility() {
    const viewers = Array.from(this.inside.values());
    // VisibleTo with an empty list = hidden from everyone.
    for (const part of this.parts) {
      part.setVisibilityForPlayers(viewers, hz.PlayerVisibilityMode.VisibleTo);
    }
  }

  private collectWithDescendants(root: hz.Entity): hz.Entity[] {
    const result: hz.Entity[] = [root];
    for (const child of root.children.get()) {
      result.push(...this.collectWithDescendants(child));
    }
    return result;
  }
}

hz.Component.register(TesseractVisibility);