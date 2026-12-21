# MICRO MELTDOWN!

A Game Boy Advance game made of **microgames**: tiny games that last about four seconds each.
A one-word command flashes up ("SWAT!", "BLOW!", "LAND!"), you work out what to do and do it,
and the next one is already coming. Keep going and everything speeds up. Lose four times and
it's over.

This is an original game in the microgame genre. It has its own characters, art, music and
games, and it isn't affiliated with or endorsed by Nintendo.

![Title screen](docs/title.png)

## The story

**Blorpo**, a one-eyed purple alien with a propeller beanie, crash-landed his flying saucer
into a laundromat. To pay for the repairs he started making the world's shortest video games,
and he roped in his strange new friends to make some too. Each friend has a TV channel. Clear
a channel's boss game to tune in the next one.

| Channel | Host | Theme |
|---|---|---|
| 1 | **Blorpo**: alien, one googly eye, noodle arms | weird stuff |
| 2 | **Granny Kicks**: 900 marathons and counting, whistle, gold tooth | sports |
| 3 | **Toastbot 3000**: a chrome toaster with an LED face | gadgets |
| 4 | **Madame Noodle**: fortune teller with a meatball crystal ball | kitchen |
| 5 | **DJ Socks**: a striped sock puppet with headphones | rhythm |
| 6 | **MELTDOWN!**: all 20 microgames mixed, endless, a random boss every 15 (unlocks after all five channels) | |
| 7 | **Practice room**: any game you have seen, at level 1, 2 or 3 | |

## The 25 games

![Nine of the games](docs/games.png)

| Command | Game | Controls | What to do |
|---|---|---|---|
| **SWAT!** | Fly Swatter | D-pad + A | Swat the fly before the sleeping cyclops wakes up |
| **BLOW!** | Bubblegum Sheep | mash A | Blow the bubble until it pops all over the sheep |
| **FEED!** | Sandworm Snack | A | Drop the sandwich from the crane into the worm's mouth |
| **SNEAK!** | Cookie Heist | hold Right | Creep to the cookie jar, freeze when the portrait looks |
| **KICK!** | Penguin Penalty | A | Shoot when the swinging arrow points away from the penguin |
| **SHOOT!** | Sunset Hoops | A | Stop the power meter in the green |
| **HURDLE!** | Ostrich Dash | A | Jump the hurdles. Just survive! |
| **LIFT!** | Mighty Ant | Left/Right | Alternate Left and Right to lift the barbell |
| **TOAST!** | Golden Toast | hold A | Release when the toast is golden, not burnt |
| **LAND!** | Toaster Lander | hold A | Thrust to land softly on the pad |
| **SPOT!** | Odd Bot Out | D-pad + A | Pick the robot that's different |
| **PLUG!** | Plug It In | D-pad | Steer the plug into the socket (mind the sparks) |
| **CATCH!** | Egg Rain | Left/Right | Catch the eggs in the frying pan |
| **CHOP!** | Veggie Conveyor | A | Chop the veggies, not the glove |
| **FISH!** | Patient Angler | A | Wait for the bite, then reel. Too early and it swims off |
| **BLOOM!** | Sprout Shower | Left/Right + hold A | Water every sprout until it blooms |
| **CROAK!** | Frog Choir | A | Croak on the beat after the other frogs |
| **COPY!** | Sock Shuffle | D-pad + A | Repeat DJ Socks' dance moves |
| **SPIN!** | Star Scratch | A | Stop the record when the star reaches the needle |
| **GROOVE!** | Arrow Party | D-pad | Hit the arrows as they reach the top |
| **ABDUCT!** *(boss)* | Cow-Napper 3000 | Left/Right + A | Beam up the cows, dodge the farmer's tomatoes |
| **RACE!** *(boss)* | Granny Derby | Left/Right + A | Alternate to skate, A to jump cones and banana peels |
| **BLAST!** *(boss)* | Microwave Menace | D-pad + A | A toast-ship shooter: forks, then a microwave boss |
| **ESCAPE!** *(boss)* | Meatball Maze | D-pad | Grab 3 parmesan, reach the bowl, flee the fork |
| **DANCE!** *(boss)* | Sock Hop | A + B | A full song: hit A and B on the beat |

Every game has three levels. Level 2 and 3 add new twists, such as a fly that doubles back,
a moving socket, a hidden glove on the conveyor, or a subtler odd robot.

## How a stage works

- Each win is a point. Each loss costs one of your 4 lives (the little green eyeballs).
- After 3 games: **SPEED UP!** After 6: **LEVEL UP!** After 9: **BOSS GAME!**
- Beat the boss to clear the channel and unlock the next one. Cleared channels become
  endless, with harder loops for high scores.
- The popsicle at the bottom of the screen is your timer. It melts as time runs out.
- START pauses (A resumes, B quits to the menu). Progress and best scores are saved.

## Playing it

Download [`micro-meltdown.gba`](micro-meltdown.gba) and open it in any GBA emulator:
[mGBA](https://mgba.io) (desktop, and in RetroArch), Delta on iPhone, Pizza Boy or
My Boy! on Android, and so on.

**On real hardware** (flash cart): the ROM leaves the Nintendo logo area of the header
empty, so run `gbafix micro-meltdown.gba` (from devkitPro's gba-tools) once before copying
it to the cart. Use SRAM saving if your cart asks.

**In a browser**: open [`web/index.html`](web/index.html) (straight from disk works too). It
runs the same game in a purple saucer-shaped handheld with touch buttons. Keys: arrows to
move, X or Space for A, Z for B, Enter for Start, Shift for Select, A and S for L and R.
Gamepads also work. Best scores are saved in the browser.

## Building

It builds with the stock Ubuntu/Debian ARM toolchain; devkitPro isn't needed.

```sh
sudo apt install gcc-arm-none-eabi libnewlib-arm-none-eabi python3
make            # -> micro-meltdown.gba
make debug      # -> build/debug.gba: all channels unlocked, lag meter, hold SELECT to win
make web        # -> web/game.js for web/index.html (needs clang and Node.js)
```

### How it's made

- **Graphics** are drawn entirely in code. There are no image files. The game uses mode 4
  (240×160, 256 colours, double-buffered). The hot routines (spans, ellipses, triangles,
  thick lines, text) are ARM code in fast IWRAM. Scenes with big unchanging backgrounds
  draw them once into a cache in EWRAM and copy it back each frame.
- **Frame timing**: game logic runs at a fixed 60 steps a second whatever the frame rate.
  Busy scenes drop to a steady 30 fps instead of stuttering. Speed-ups add extra steps,
  and the music speeds up with them.
- **Music and sound** use the GBA's four classic sound channels (two square waves, wave and
  noise). Songs are written in a small MML-style text format in
  [`tools/gen_assets.py`](tools/gen_assets.py), which also generates the palette, the
  5×7 pixel font and the lookup tables.
- **Browser version**: `make web` compiles the same C sources with clang for WebAssembly,
  with `-DWEB` swapping the hardware registers, VRAM, palette and SRAM for plain arrays
  (see [`src/gba.h`](src/gba.h)). binaryen's `wasm2js` then turns that into ordinary
  JavaScript. [`web/index.html`](web/index.html) calls the game once per 1/60 s, draws
  the shown VRAM page through the palette, and runs a small model of the four sound
  channels from the sound registers.
- **Testing**: [`tools/harness.c`](tools/harness.c) runs the ROM headless on libmgba
  (`sudo apt install libmgba-dev libpng-dev`). It reads a script of key presses and waits,
  saves screenshots, measures audio, and peeks memory, which is how every game was checked
  for winnability and frame cost. Set `HARNESS_WAV=out.raw` to also record the sound
  (16-bit mono, 32768 Hz).
- **Boss balance**: [`tools/boss_sim/`](tools/boss_sim) builds the game natively around
  bots that play the Cow-Napper and Granny Derby bosses thousands of times
  (`tools/boss_sim/run.sh abduct 20`, `tools/boss_sim/run.sh race 6 15`) and reports the
  win rate at each level for a given reaction time or tapping speed.

```
src/main.c        title, TV-channel menu, story/meltdown/practice runner, overlays, saving
src/hosts.c       the five hosts
src/m_*.c         the microgames, one file per host
src/gfx*.c        software renderer (gfx_iwram.c runs from IWRAM as ARM code)
src/snd.c         music sequencer and sound effects
src/crt0.s        ROM header, startup, interrupt handler
tools/            asset generator, header fixer, test harness
web/              browser version: index.html (page, controls, sound) + game.js (generated)
```
