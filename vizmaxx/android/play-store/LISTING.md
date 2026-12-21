# VizMaxx: Google Play listing

Everything to paste into Play Console for VizMaxx, plus the store graphics in this folder. Character limits are Play's; each part here is within them.

## App name (30 characters max)

```
VizMaxx: Music Visualizer
```

## Short description (80 characters max)

```
Trippy visuals that dance to music from any app, your mic or your camera.
```

## Full description (4,000 characters max)

```
VizMaxx turns sound into a trippy light show. Play music in any app, sing into the mic, point the camera at something colourful or load a picture, and watch tunnels, kaleidoscopes, fractals and liquid colour move with it.

It looks like a classic desktop media player, with a glowing LCD, a live spectrum, a BPM counter, a transport deck, a playlist and skins. Then it goes much further.

WHAT DRIVES THE VISUALS
• Phone audio: visualize music playing in any other app on your phone
• Microphone: react to any sound in the room
• Camera: colours and movement from what the camera sees
• Your own music and video files, with a playlist
• Pictures: turn a photo into moving, sound-reactive art
• A built-in synth demo track

13 SCENES
Plasma flow, Hyper tunnel, Kaleido bloom, Julia trip, Vortex spiral, Star warp, Liquid dream, Sonic rings, Hex pulse, Camera prism, Neon scope, Mandala and Fractal fold, all drawn live by your phone's graphics chip.

COLOUR EQUALIZER
Ten bands, from deep bass to sparkling treble, each with its own colour. Each colour glows as loudly as its part of the music plays, and it can paint the whole picture.

10-BAND AUDIO EQUALIZER
A real graphic equalizer with a preamp, a response curve and 11 presets. It shapes what you hear from your files and what the visuals react to.

CUSTOMIZE EVERYTHING
• 16 colour palettes and a gradient editor, or colours taken live from your camera or picture
• Colours that jump on the beat, follow the bass or track the pitch
• Feedback trails that zoom, twist and melt
• Glow, chromatic split, mirrors, pixelate, posterize, scanlines, film grain and more
• Classic visualizers on top: LED spectrum bars with falling peaks, oscilloscope, circle spectrum, waterfall and beat particles
• 17 presets, Chaos mode to randomize everything, and Autopilot to change the look on the beat
• Save your own looks and share them as codes
• 6 player skins

CAPTURE IT
Save snapshots to your gallery and record videos of your visuals.

PRIVATE BY DESIGN
Everything runs on your phone. There are no ads, no accounts and no tracking, and nothing you play, film or load leaves your device. Phone audio, the mic and the camera are used only while you have them switched on.

GOOD TO KNOW
• Phone audio works best on Android 10 and newer. Android asks for permission each time you start it and shows a notification with a Stop button while it listens. Only the sound is used, never the picture.
• A few apps don't let other apps hear their sound. For those, use the microphone.

PHOTOSENSITIVITY WARNING
VizMaxx shows flashing lights and fast-moving patterns. If you have photosensitive epilepsy or are sensitive to flashing lights, don't use it. If flashes bother you, turn Beat flash down to zero in the Effects tab.
```

## Release notes for the first release (500 characters max)

```
First release of VizMaxx: 13 sound-reactive scenes, a colour equalizer, a 10-band audio equalizer, phone audio, mic, camera and file sources, presets, snapshots and video recording.
```

## Store settings

| Setting | Suggested answer |
| --- | --- |
| App or game | App |
| Category | Music & Audio |
| Tags | Music visualizer, Music & audio, Art |
| Free or paid | Free |
| Contains ads | No |
| Target audience | 13 and over. Choosing a younger age brings in the Families policy. |
| Contact email | Your own email, which Play shows publicly |
| Privacy policy | A public web address for `vizmaxx/privacy.html` (see below) |

## Graphics

| File | Play Console field |
| --- | --- |
| `icon-512.png` | App icon (512 × 512) |
| `feature-graphic.png` | Feature graphic (1024 × 500) |
| `screenshots/*.jpg` | Phone screenshots (1080 × 1920; Play needs 2 to 8) |

The screenshots and feature graphic are captures of the app itself. In the screenshots the frame-rate readout is hidden, because they were captured on a computer with no graphics card, where it read a frame rate far below a phone's.

## App content answers

**Privacy policy.** Play requires one because the app can use the camera and microphone. `vizmaxx/privacy.html` is ready to use. Before you put it online, replace "[your contact email]" with the email you want to use. It needs a public address: one way is to turn on GitHub Pages for this repository, which then serves it at a `github.io` address.

**Ads:** No ads.

**App access:** All functionality is available without special access.

**Content rating:** Fill in the questionnaire as a non-game app with no violence, sexual content, profanity, drugs, gambling, user-to-user communication or location sharing. The rating should come out as suitable for everyone.

**Data safety.** VizMaxx collects and shares no data. Sound, camera images, files and settings are processed on the phone and never sent anywhere, and Play doesn't count processing that stays on the device as collection. Answer:
- Does your app collect or share any of the required user data types? **No**

**Foreground service permissions.** Play asks why the app uses `FOREGROUND_SERVICE_MEDIA_PROJECTION`. Choose the **Media projection** type and use this description:

```
VizMaxx is a music visualizer. Its optional Phone audio feature makes the visuals react to music playing in other apps. After the user taps Phone audio and accepts Android's screen-capture consent, a mediaProjection foreground service runs audio playback capture. The sound is analysed on the device in real time and is never recorded, stored or sent. The screen image is not used. A notification with a Stop button shows while it runs.
```

Play also asks for a short video of the feature. Record your phone's screen while you tap Phone audio, accept Android's prompt, play music in another app, come back to VizMaxx and tap Stop in the notification. Upload it to YouTube as unlisted and paste the link.

## Before your first upload

- **Upload `VizMaxx-1.1-play.aab`.** It is signed with your private upload key. Choose **Play App Signing** when Play offers it. Google then signs the copies people install, and your upload key only proves that new uploads come from you.
- **Keep the upload key safe.** You need `upload.jks` and its password for every future update. If you lose them, you can ask Google to reset your upload key in Play Console, but that takes time.
- **New personal developer accounts** may have to run a closed test with at least 12 testers for 14 days before Play lets them publish to production. Play Console tells you if this applies.
- **The sideloaded APK and the Play version can't update each other**, because Play signs its copies with Google's key. To switch to the Play version, uninstall the sideloaded app first. Saved presets don't carry over.
- **For each update,** raise `versionCode` in `android/app/build.gradle.kts`.
