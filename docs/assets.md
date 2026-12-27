# Art and audio

**Monsoon Rescue** is a solo project by [@arafanh1](https://github.com/arafanh1), made with GPT-6.3 Astra. The sources below describe the tools and media used by the game.

## Valley and aircraft

- **Tripo Studio** supplied the helicopter, pilot, Mira, 4×4, trees, mountain lodge, Himalayan massif, satellite phone and riverbank models. The helicopter uses a 4K colour map and separate animated rotor, tail fan and door. The pilot and rescue parties share a rig.
- **Blender** was used to prepare the characters. The browser draws the valley, roads, bridge, procedural foliage, atmosphere, moving water and light in Three.js.
- Grass and cliff surfaces use derivatives of the CC0 Poly Haven scans [Leafy Grass](https://polyhaven.com/a/leafy_grass) and [Cliff Side](https://polyhaven.com/a/cliff_side). The valley artwork, rock surface, tree atlas and skyline also use generated imagery.
- The repository includes browser-ready assets and the scripts used to prepare them. The unprocessed model masters and editable Blender projects stay outside the public repository.

## Sound and film

Local **Kokoro TTS** renders voice the 29 flight cues and 21 prologue lines. The emergency scene uses Praat pitch editing. **OpenAI Sound** supplied the original scores *Beyond the Ridge* and *Signal in the Rain*, plus rotor, rain, thunder and dispatch sounds. The Web Audio API mixes cues, radio effects and dialogue.

The [hosted game](https://monsoon-rescue-two-skips.amityonline-9548.chatgpt.site/) also features [Lumière](https://youtu.be/LpNVf8sczqU) and [Alicia](https://youtu.be/p00EF6_b5pI) from *Clair Obscur: Expedition 33*, music by Lorien Testard featuring Alice Duport-Percier. The [official trailer](../media/trailer.mp4) uses an excerpt from the supplied recording of *Alicia*. The standalone song files are excluded from the source and offline editions. Those editions start with the original adaptive score and allow local music in Settings.

The seven-shot trailer uses the game renderer, a beveled Three.js title and FFmpeg. The silent lobby reel is separate, so the player's music settings stay in control.

## Software notices

[Three.js r180](../dist/assets/three.txt) is distributed under the MIT license. [Barlow](../dist/assets/barlow.txt), [Barlow Condensed](../dist/assets/barlow-condensed.txt) and [IBM Plex Mono](../dist/assets/ibm-plex-mono.txt) are distributed under the SIL Open Font License. Third-party assets and music remain subject to their respective rights.
