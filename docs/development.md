# Development

[Play the game](https://monsoon-rescue-two-skips.amityonline-9548.chatgpt.site/) · [Pilot guide](guide.md) · [Art and audio](assets.md)

The game ships as static files. Serve `dist/` over HTTP to load its JavaScript modules, models, textures and audio. To run with Node.js 20 or newer, start `npm start` at the repository root and open [localhost:4388](http://127.0.0.1:4388/). No package install is needed to play.

Alternatively, run `python -m http.server 4388 --bind 127.0.0.1 --directory dist`. A static host should use `dist` as its document root.

## Code map

| Area | Where to start |
| --- | --- |
| Menu, progression and saves | [app.js](../dist/src/app.js) · [interface.js](../dist/src/interface.js) · [recovery.js](../dist/src/recovery.js) |
| Flight, weather and call objectives | [flight.js](../dist/src/flight.js) · [objectives.js](../dist/src/objectives.js) |
| Terrain, scenery and reflections | [scene.js](../dist/src/scene.js) · [valley.js](../dist/src/valley.js) · [reflection.js](../dist/src/reflection.js) |
| Cameras and cutscenes | [camera.js](../dist/src/camera.js) · [cinema.js](../dist/src/cinema.js) · [recall.js](../dist/src/recall.js) |
| Prologue, driving and photo stops | [prologue.js](../dist/src/prologue.js) · [touring.js](../dist/src/touring.js) |
| Audio and voice timing | [audio.js](../dist/src/audio.js) · [speech.js](../dist/src/speech.js) · [storysound.js](../dist/src/storysound.js) |
| Input and accessibility | [touch.js](../dist/src/touch.js) · [keymap.js](../dist/src/keymap.js) · [settings.js](../dist/src/settings.js) |

## Checks

Run these in a second terminal with the local game server open. The browser checks use an installed copy of Google Chrome.

```sh
npm ci
npm test
npm run test:browser
npm run build:offline
```

- The simulation tests cover all five calls, three weather seeds, bonus scoring, voice triggers, save recovery and car activities.
- The browser tests use fresh profiles and accelerated flight simulation. They check the lobby video, score playback, prologue, map, rescue routes, touch gestures and handoff to the car.
- The offline build bundles the game with esbuild, opens it without network access and verifies walking, boarding, lift and descent. Its output is `build/Monsoon-Rescue.html`.
- Additional scripts in [tests](../tests) cover the camera, weather, rescue winch, settings and performance. The optional featured soundtrack checks require the separate featured edition. The default public build tests the bundled score.

## Production files

The [art-source](../art-source) folder contains the export and scene scripts. They document the production process and are optional for gameplay. Rebuilding a model or soundtrack requires its original source material. Those masters, the voice models and the separate featured tracks are excluded from this repository.

The voice scripts use `KOKORO_HOME` or a `kokoro-tts` directory under the home folder. Their dependencies include kokoro-onnx, NumPy, SciPy, SoundFile, Praat-Parselmouth and FFmpeg. The [cinema scripts](../art-source/cinema) use Playwright, FontTools, Three.js and FFmpeg. The shipped assets are in [dist/assets](../dist/assets).
