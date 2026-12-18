// JetpackResetManager — v1.1
//
// Keeps every jetpack tagged 'jetpack' on its rack when nobody is using it.
// Runs on the server.
//
// SETUP: put the 'jetpack' tag on the entity that has the EXO_JETPACK script
// (the one players grab). Its owner switches to the player on grab, which is
// how this manager knows the pack is in use. If `jetpackModel` is a separate
// object, EXO_JETPACK v1.13+ detaches and re-racks it itself.
//
// Changelog:
//   v1.0  Original.
//   v1.1  Fixes for jetpacks that never came back until a server restart:
//           - "Is it being worn?" is now decided by the entity's OWNER
//             (a player vs. the server), not by reading EXO_JETPACK's fields.
//             The jetpack script runs on the wearer's device, so the
//             server's copy always saw equippedBy = null and the global
//             registry was always empty on the server - every check was
//             reading the wrong copy.
//           - Reset now detaches first, hands ownership back to the server,
//             waits, then moves the pack. Moving a still-attached or
//             player-owned pack from the server was silently ignored.
//           - Player leaving: their jetpack (owned by them) is returned,
//             with a second pass shortly after in case the ownership handoff
//             was still in progress.
//           - Player joining no longer resets EVERY jetpack (it used to
//             yank packs off people already wearing them). It now only
//             tidies packs nobody owns.
//           - Orphan check skips packs a present player owns, and returns
//             packs owned by someone who is no longer in the world.
//           - Tracks jetpacks by entity id (entity wrapper objects aren't
//             guaranteed to be the same object between lookups) and keeps
//             looking for new ones every 5 s instead of stopping at the
//             first find.

import {
  Component,
  Entity,
  Vec3,
  Quaternion,
  PhysicalEntity,
  AttachableEntity,
  EntityTagMatchOperation,
  CodeBlockEvents,
  Player,
} from 'horizon/core';

const JETPACK_RESET_MANAGER_VERSION = '1.1';

interface TrackedJetpack {
  entity: Entity;
  position: Vec3;
  rotation: Quaternion;
  resetting: boolean;
}

export class JetpackResetManager extends Component<typeof JetpackResetManager> {
  static propsDefinition = {};

  private jetpacks = new Map<string, TrackedJetpack>(); // key: entity id

  override preStart() {
    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerEnterWorld,
      (_player: Player) => this.tidyUnownedJetpacks()
    );

    this.connectCodeBlockEvent(
      this.entity,
      CodeBlockEvents.OnPlayerExitWorld,
      (player: Player) => this.onPlayerLeave(player)
    );
  }

  override start() {
    console.log(`JetpackResetManager started (v${JETPACK_RESET_MANAGER_VERSION})`);
    this.findJetpacks();
    this.async.setInterval(() => this.findJetpacks(), 5000);
    this.async.setInterval(() => this.checkForOrphanedJetpacks(), 2000);
  }

  // ---------- Discovery ----------

  private findJetpacks() {
    const found = this.world.getEntitiesWithTags(['jetpack'], EntityTagMatchOperation.HasAnyExact);
    let added = 0;
    for (const e of found) {
      const key = e.id.toString();
      if (this.jetpacks.has(key)) continue;
      this.jetpacks.set(key, {
        entity: e,
        position: e.position.get(),
        rotation: e.rotation.get(),
        resetting: false,
      });
      added++;
      console.log(`JetpackResetManager: tracking "${e.name.get()}"`);
    }
    if (added > 0) {
      console.log(`JetpackResetManager: ${this.jetpacks.size} jetpack(s) tracked`);
    }
  }

  // ---------- Ownership helpers ----------

  private ownerOf(e: Entity): Player {
    return e.owner.get();
  }

  private isServer(p: Player): boolean {
    return p.id === this.world.getServerPlayer().id;
  }

  private isInWorld(p: Player): boolean {
    return this.world.getPlayers().some(x => x.id === p.id);
  }

  // ---------- Events ----------

  private onPlayerLeave(player: Player) {
    console.log(`JetpackResetManager: ${player.name.get()} (${player.id}) left - checking their jetpacks`);
    const check = () => {
      this.jetpacks.forEach(j => {
        if (!j.entity.exists()) return;
        const owner = this.ownerOf(j.entity);
        // Theirs, or already handed back to the server but off the rack.
        if (owner.id === player.id || (this.isServer(owner) && this.isOffRack(j))) {
          this.returnToRack(j, `left with ${player.name.get()}`);
        }
      });
    };
    check();
    // Ownership may still be mid-handoff when the exit event fires.
    this.async.setTimeout(check, 1500);
  }

  // Someone joined: only tidy packs nobody is using. Never touch worn ones.
  private tidyUnownedJetpacks() {
    this.jetpacks.forEach(j => {
      if (!j.entity.exists()) return;
      if (this.isServer(this.ownerOf(j.entity)) && this.isOffRack(j)) {
        this.returnToRack(j, 'unowned and off rack (player joined)');
      }
    });
  }

  private checkForOrphanedJetpacks() {
    this.jetpacks.forEach(j => {
      if (!j.entity.exists() || !this.isOffRack(j)) return;
      const owner = this.ownerOf(j.entity);

      if (this.isServer(owner)) {
        this.returnToRack(j, 'nobody owns it');
      } else if (!this.isInWorld(owner)) {
        this.returnToRack(j, 'owner is no longer in the world');
      }
      // Owned by a present player = in use. Leave it alone.
    });
  }

  private isOffRack(j: TrackedJetpack): boolean {
    return j.entity.position.get().distance(j.position) > 1;
  }

  // ---------- Reset ----------

  // Public: e.g. a "return jetpacks" trigger can call this for one player.
  public resetPlayerJetpack(player: Player): boolean {
    let any = false;
    this.jetpacks.forEach(j => {
      if (j.entity.exists() && this.ownerOf(j.entity).id === player.id) {
        this.returnToRack(j, `requested for ${player.name.get()}`);
        any = true;
      }
    });
    if (!any) console.log(`JetpackResetManager: no jetpack owned by ${player.name.get()}`);
    return any;
  }

  // Public: force every jetpack home, worn or not (admin / round reset).
  public resetAllJetpacks() {
    console.log('JetpackResetManager: resetting ALL jetpacks');
    this.jetpacks.forEach(j => {
      if (j.entity.exists()) this.returnToRack(j, 'reset all');
    });
  }

  private returnToRack(j: TrackedJetpack, reason: string) {
    if (j.resetting) return;
    j.resetting = true;
    console.log(`JetpackResetManager: returning "${j.entity.name.get()}" to rack (${reason})`);

    // 1) Detach (no-op if it isn't attached).
    try { j.entity.as(AttachableEntity)?.detach(); } catch (err) {
      console.log(`JetpackResetManager: detach failed: ${err}`);
    }

    // 2) Make sure the server owns it, so the move below isn't overwritten
    //    by a client that still thinks it has the pack.
    try {
      if (!this.isServer(this.ownerOf(j.entity))) {
        j.entity.owner.set(this.world.getServerPlayer());
      }
    } catch (err) {
      console.log(`JetpackResetManager: ownership handback failed: ${err}`);
    }

    // 3) After the handoff settles, move it home.
    this.async.setTimeout(() => {
      try {
        j.entity.as(AttachableEntity)?.detach();
        j.entity.position.set(j.position);
        j.entity.rotation.set(j.rotation);
        j.entity.as(PhysicalEntity)?.zeroVelocity();
      } catch (err) {
        console.log(`JetpackResetManager: move to rack failed: ${err}`);
      }
      j.resetting = false;
    }, 500);
  }
}

Component.register(JetpackResetManager);