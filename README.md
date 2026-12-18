# tecshima

**tecshima** is a Japanese-themed island built as a world in Meta Horizon Worlds, made with the Worlds Desktop Editor and scripted in TypeScript. It is designed to work in VR, on mobile, and on desktop. The island has a basketball court with a working scoreboard, a surf-and-swim ocean and pool, a jetpack, a zero-gravity zone, a trolley, a talking statue, a radio and boombox, and a day/night sky with a wrist watch.

This project is not affiliated with or endorsed by Meta.

## Features

### Basketball court
- **Basketball** (`scripts/Basketball.ts`): the ball can be picked up, dribbled, and shot. Every feature is optional and is switched off by leaving its property empty.
- **Shot assist and timing** (`scripts/Ballshooter.ts`): the shot runs on the shooter's own device. Release timing decides how close the shot lands, and the script aims at a hoop when the player is roughly facing one.
- **Shot power meter** (`scripts/ShotHUD.ts`): a power bar that shows the shot strength, and the shot uses the power the bar showed at release.
- **Scoreboard** (`scripts/Scoreboard.ts`, `scripts/ScoreboardUI.ts`): an LED arena scoreboard with seven-segment digits, team labels, a score flash, and a border pulse when the horn sounds. It runs two game types, regulation and streetball, and players switch between them with the board's buttons.
- **Court activation** (`scripts/ProximityGate.ts`, `scripts/CourtEvents.ts`): the court, its scoreboard, and its panels only wake up while players are on the court. A short exit grace period stops things flickering on and off.
- **Ball respawn** (`scripts/Ballrespawn.ts`): the ball returns to the court when it falls below a set height, such as into the ocean.
- **Court sway** (`scripts/FloatingSway.ts`): the court, hoops, scoreboard, and balloons gently bob and sway as if held up by balloons. The sway eases to a stop while someone holds a ball.
- **Balloons** (`scripts/Balloon.ts`): drifting balloons that anchor the court and respawn at their spawn point.

### Ocean and pool
- **Layered ocean waves** (`scripts/OWaterMovement.ts`): five rings of surf layers that bob, surge toward the island, and tilt. Each layer has its own settings.
- **Ocean and pool water** (`scripts/OceanWater.ts`, `scripts/PoolWater.ts`): these hand a buoyancy helper to each swimmer, play splash effects, and handle fog volumes.
- **Buoyancy** (`scripts/OceanBuoyancyLocal.ts`, `scripts/PoolBuoyancyLocal.ts`): swimmers float and bob at the surface, and can jump out of the water.
- **Safety net and respawns** (`scripts/SafetyNetController.ts`, `scripts/RespawnController.ts`, `scripts/WaterRespawnController.ts`): players who fall off the island or into water are sent to a spawn point.

### Jetpack
- **EXO jetpack** (`scripts/EXO_JETPACK.ts`): left and right thrusters with ramped thrust, look-direction steering, horizontal drag and speed caps, and tunable settings.
- **Mobile jetpack buttons** (`scripts/EXO_JETPACK_UI.ts`, `scripts/EXO_JETPACK_EVENTS.ts`): on-screen left and right thruster buttons for mobile players, with desktop key labels.
- **Jetpack return** (`scripts/JetpackResetManager.ts`, `scripts/JetpackResetTrigger.ts`): jetpacks that nobody is wearing return to their rack.

### Zero-gravity zone
- **Float zone** (`scripts/FloatZone.ts`, `scripts/FloatThruster.ts`, `scripts/FloatThrusterOwner.ts`): entering the zone sets gravity to zero and gives the player a thruster. Random ambient sounds play while they are inside. The thruster stands down while a jetpack is equipped.

### Binoculars
- **Binoculars** (`scripts/Nocs.ts`, `scripts/BinocularsRespawn.ts`, `scripts/ZoomButton.ts`): zoom through the binoculars with an on-screen zoom button. The binoculars return to their spot after a set delay once they are dropped.

### Music and sound
- **Boombox** (`scripts/Boombox.ts`, `scripts/BoomboxPanel.ts`): a 90s boombox with play/stop, next, and volume controls. It also has an optional beat sync that drives the panel's animation and a fallback that ends a track on time.
- **Radio** (`scripts/Radio.ts`, `scripts/RadioPanel.ts`): a mid-century table radio. Turning the dial plays static between stations, then brings in the next station.
- **Record player** (`scripts/UnifiedRecordPlayer.ts`, `scripts/AdvancedRecordPlayer.ts`, `scripts/RecordSpinner.ts`, `scripts/RecordData.ts`, `scripts/GrabbableRecordHandler.ts`): records are grabbed and placed on the turntable, which spins and plays the record's music.
- **Sound triggers** (`scripts/PlaySoundOnTouch.ts`, `scripts/ProximitySoundPlayer.ts`, `scripts/CollisionSound.ts`, `scripts/RandomSoundPlayer.ts`, `scripts/ChickenController.ts`): sounds that play on touch, on proximity, on collision, or at random intervals.
- **Lightning** (`scripts/LightningController.ts`, `scripts/LightningTrigger.ts`): a stormy flash with a random wait between strikes.

### Trolley and temple island
- **Trolley** (`scripts/TrolleyController.ts`): a trolley that runs between two stations. Step into a trigger to start or stop it. It eases in and out of each move and sways with its speed.
- **Temple island** (`scripts/TempleIslandDrop.ts`): the island stays raised until the trolley passes through the torii gate heading toward it with at least one player aboard. Then it slowly lowers into place.

### Characters and hidden areas
- **Talking statue** (`scripts/BobController.ts`, `scripts/BobBubbleUI.ts`): a statue that greets players with lines that change with the time of day, and hints at a hidden treehouse.
- **Hidden treehouse and tesseract** (`scripts/TreehouseVisibility.ts`, `scripts/tesseractVisibility.ts`): these areas and the objects in them are visible only to players inside them.
- **Interactive text and AI agent** (`scripts/AllInOneInteraction.ts`, `scripts/AITextInteraction.ts`, `scripts/NetworkedTextInteraction.ts`, `scripts/AIAgentActivator.ts`, `scripts/ConversationHandler.ts`): text that rotates toward players and an AI agent that a player can activate or talk to.
- **Instructions panel** (`scripts/HowTo.ts`): a multilingual how-to panel (French, English, Spanish, German).

### Time of day, sky, and watches
- **Shared time of day** (`scripts/TimeOfDayClock.ts`, `scripts/TimeOfDaySky.ts`): one world clock drives a sky dome for each player, so each player sees the sky from their own camera.
- **Clocks and watches** (`scripts/WatchHUD.ts`, `scripts/WristWatchFace.ts`, `scripts/WristFollow.ts`, `scripts/WatchKey.ts`): an 80s-style 24-hour LCD watch. On screen it appears as a HUD, and in VR it sits on the wrist. On desktop a key shortcut toggles it.
- **Environments** (`scripts/EnvironmentManager.ts`): cycles through a list of environment assets, one at a time.
- **Moon orbit** (`scripts/OrbitController.ts`): moves the moon light around the island.
- **Departure-board ticker** (`scripts/Board.ts`, `scripts/TickerBoard.ts`): a flip-style departure board with tappable destinations.
- **Lighthouse** (`scripts/LighthouseBeam.ts`): a rotating lighthouse beam.

### Plants, props, and effects
- **Palm and coconuts** (`scripts/PalmShakeController.ts`): shaking a palm drops the coconuts tagged to it.
- **Swaying and floating props** (`scripts/FloatingEffect.ts`, `scripts/FloatingSway.ts`, `scripts/PathFollower.ts`): props that bob up and down or travel between waypoints.
- **Grave effect** (`scripts/GraveTriggerController.ts`): a particle effect and sounds that play while a player is inside the area.
- **Rainbow hue loop** (`scripts/RainbowHueLoop_Entity.ts`): cycles an object's colour through the hue spectrum.
- **Particle test** (`scripts/ParticleFXTest_Entity.ts`): a test for particle effects.

### Camera
- **Camera system** (`scripts/PlayerCamera.ts`, `scripts/PlayerCameraManager.ts`, `scripts/Server.ts`): each player gets a camera that other scripts can switch between modes.
- **Camera triggers** (`scripts/CameraTrigger.ts`, `scripts/FixedCameraTrigger.ts`, `scripts/FollowCameraTrigger.ts`, `scripts/PanCameraTrigger.ts`, `scripts/AttachCameraTrigger.ts`): entering a trigger changes the camera to a fixed position, a follow view, a pan, or an attached view, and exiting can restore the default.
- **First and third person** (`scripts/FL_CameraToggle.ts`): a button that toggles between first- and third-person views.

### Other
- **Jump height** (`scripts/JumpHeightModifier.ts`): sets every player's jump height when they join.
- **Asset loading** (`scripts/AssetLoadManager.ts`): waits for world assets to load before other scripts use them.
- **Input spy** (`scripts/ButtonLogger.ts`): logs which controller inputs are pressed. It is a debugging tool.
- **Physics logging** (`scripts/PhysicsStateLogger.ts`, `scripts/OneTimeRecordInitializer.ts`): logs and setup helpers for the record objects.

## Project layout

| Folder | Contents |
| --- | --- |
| `scripts/` | The TypeScript scripts for the world, with a `package.json` and `tsconfig.json`. |
| `editor_scripts/` | Project setup for editor-side scripts. |
| `models/` | FBX models exported from the Worlds Desktop Editor and from the source files. |
| `sound/` | Music tracks and sound effects. |

## Requirements

- Meta Horizon Worlds and the Worlds Desktop Editor
- Node.js and npm, to install the TypeScript dev dependency (`typescript` 4.7.4)

## Getting started

1. Clone this repository.
2. In `scripts/`, run `npm install`.
3. Import the models and sound into your world from the `models/` and `sound/` folders.
4. Attach each script to the matching object in the Desktop Editor. Each script's header comment lists its setup steps and the scripts it depends on.
5. Some features depend on others. For example, `Basketball.ts` needs `CourtEvents.ts`, `Scoreboard.ts`, and `ShotHUD.ts` in the world.

## Credits

- `FL_CameraToggle.ts` by free.light (https://github.com/iamfreelight)
- `RainbowHueLoop_Entity.ts` adapted from Tellous's original script
- `HowTo.ts` by Raidouc

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
