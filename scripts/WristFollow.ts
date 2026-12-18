// =====================================================================
// WristFollow.ts   (LOCAL script — on the WristWatch asset root)
// Version: 1.0.0   (2026-11-10)
//
// Keeps a per-player wrist watch on the owner's wrist. Spawned and handed
// to VR players by TimeOfDayClock.ts (v2.2.0+). Does nothing while still
// owned by the server.
//
// Tuning: offset* moves the watch relative to the hand (metres, in hand
// space); rot* turns the face (degrees). Adjust in the asset until the
// face sits on the back of the wrist and faces you when you look at it.
//
// Changelog
//  1.0.0
//   - First version.
// =====================================================================

import * as hz from "horizon/core";

const WRIST_VERSION = "1.0.0";

class WristFollow extends hz.Component<typeof WristFollow>
{
  static propsDefinition = {
    useLeftHand: { type: hz.PropTypes.Boolean, default: true },
    offsetX: { type: hz.PropTypes.Number, default: 0 },
    offsetY: { type: hz.PropTypes.Number, default: 0.03 },
    offsetZ: { type: hz.PropTypes.Number, default: -0.06 },
    rotX: { type: hz.PropTypes.Number, default: -90 },
    rotY: { type: hz.PropTypes.Number, default: 0 },
    rotZ: { type: hz.PropTypes.Number, default: 0 },
  };

  private _active = false;
  private _offset = new hz.Vec3(0, 0, 0);
  private _rotOffset = hz.Quaternion.one;

  preStart()
  {
    this.connectLocalBroadcastEvent(hz.World.onUpdate, () => this.follow());
  }

  start()
  {
    const owner = this.entity.owner.get();
    if (!owner || owner.id === this.world.getServerPlayer().id) return;

    this._offset = new hz.Vec3(Number(this.props.offsetX), Number(this.props.offsetY), Number(this.props.offsetZ));
    this._rotOffset = hz.Quaternion.fromEuler(
      new hz.Vec3(Number(this.props.rotX), Number(this.props.rotY), Number(this.props.rotZ)),
      hz.EulerOrder.YXZ
    );
    this._active = true;
    console.log(`[ToD] WristFollow v${WRIST_VERSION} active for ${owner.name.get()}`);
  }

  private follow()
  {
    if (!this._active) return;
    try {
      const player = this.entity.owner.get();
      const hand = this.props.useLeftHand ? player.leftHand : player.rightHand;
      const hPos = hand.position.get();
      const hRot = hand.rotation.get();

      const worldOffset = hz.Quaternion.mulVec3(hRot, this._offset);
      this.entity.position.set(hPos.add(worldOffset));
      this.entity.rotation.set(hRot.mul(this._rotOffset));
    } catch (err) {
      console.warn("[ToD] WristFollow failed", err);
      this._active = false;
    }
  }
}

hz.Component.register(WristFollow);