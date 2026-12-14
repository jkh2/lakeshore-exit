# Lakeshore Exit

![Lakeshore Exit key art: a skydiver in freefall over the Chicago lakefront at sunset, with the drop plane, a helicopter, a hot-air balloon and an open canopy over the beach target](docs/key-art.jpg)

<sub>Key art by James Keith Harwood. Cabin music (`public/audio/cabin.mp3`) by James Keith Harwood, made with Suno.</sub>

First-person skydiving over the Chicago lakefront. Ride a Twin Otter east of the beach, walk to the door, and exit over Lake Michigan. Pull when you want. If the main fails, cut away and throw the reserve before the hard deck, then fly the canopy back to the sand.

**[▶ Play Lakeshore Exit](https://www.jameskeithharwood.com/games/lakeshore-exit/)** in your browser. On a phone, use "Add to Home Screen" to install it like an app.

## Chicago lakefront edition

![In-game golden hour over Grant Park and the Loop](src/images/approach.webp)

**James Keith Harwood II × ChatGPT 6.3 Astra**

Visual overhaul and game development in collaboration with ChatGPT 6.3 Astra. See [Credits](CREDITS.md) for contributions and scenery sources.

Try **Rooftop → Willis Tower → Golden hour** for a close view of the Loop. For the whole lakefront, start in the plane and look west. Pick your suit and lighting on the title screen. **Jump settings** has altitude and malfunction options. **Controls** explains each phase.

## Photo mode

![The live beach camera looking toward Adler Planetarium at golden hour](docs/approach/living.webp)

Choose **Photo mode** on the title screen. Use the arrows to visit six viewpoints from the water’s edge to above the Loop. Drag to look around and use the wheel or the zoom buttons to frame a shot. The light controls change the time of day for both the photo and your next jump.

**Save photo** downloads a PNG without the controls at the current rendering resolution. Use the curved arrow to reset the view. Press **Esc** or choose **Back** to return to the launch screen.

Try **Lakefront Trail** at golden hour. Watch the pedals on the bikes, the moving leaves above the path and the shadows across the sand. The beach crowd and cyclists are scenery. They don't change your landing score.

## Final approach

Use the monitor button at the top of the title screen to switch between **High** and **Lite**. A desktop starts on High. Small touch devices start on Lite. The game remembers your choice independently of the time of day.

On High, look for tracks across the sand, grass along the dune edge, parked cars, streetlights and light catching the asphalt. Lite reduces the street network, texture detail, shadow resolution and crowd density. Both use the same beach boundaries, physics and scoring.

Try a plane jump over 12th Street Beach to see the cove, a rooftop start for the streets, or select **Dusk** on the menu to see the evening skyline.

### In-game views

![12th Street Beach at golden hour](docs/approach/beach.webp)

[Downtown crossing](docs/approach/crossing.webp) · [Dusk on the title screen](docs/approach/twilight.webp)

## Run

```bash
npm install
npm run dev
```

The dev server listens on port 8080.

## Publish

`npm run build:web` builds a static, installable copy of the game into `dist-web/` (relative paths, so it works under any subpath). The site is published separately by copying `dist-web/` into the `games/lakeshore-exit/` folder of `jkh2/jkh2.github.io`, which serves it at https://www.jameskeithharwood.com/games/lakeshore-exit/. CI builds the same output on every push (`.github/workflows/build-web.yml`). Runtime asset URLs in game code should start with `import.meta.env.BASE_URL`.

## Jump

- Exit altitude 8,000–20,000 ft. Malfunction chance 0–40%.
- Time of day: Midday, Golden hour or Dusk. At golden hour the sun sets behind the skyline; at dusk the windows, streets, Lake Shore Drive, Buckingham Fountain and the Navy Pier wheel light up. The presets live in `src/game/world.ts`.
- Cabin: mouse look, WASD to walk. The bar across the door lifts on the green light; run out the door to jump. The timer to green sits in the middle of the screen.
- Freefall: mouse is body attitude. A/D turn, W arches, S dives.
- Two jumpers leave just ahead of you and build a base with a slot open for you. Fly to the BASE marker and face in to dock. At 5,500 ft everyone breaks off: turn away, track, and get clear before you pull.
- A cumulus deck sits around 6,000 ft. You fall straight through it: the world goes white, then opens up below. Real jumpers keep clear of clouds; here you get to feel one.
- Canopy: A/D turn, W drives, S flares. Face the lake and land into the wind.
- Low under canopy your shadow shows on the ground ahead of you, the way real jumpers judge height on final.
- Every jump is scored out of 100 in the debrief: exit, dock, separation, pull altitude, heading, touchdown and accuracy. Your top score is kept.
- Every jump goes in your logbook: the ride, exit altitude, freefall time, pull, landing and score. Twenty goals earn the A, B, C and D licenses, loosely after the USPA's; nothing is locked behind them. The goals live in `src/game/logbook.ts`.
- Audible altimeter and a full-screen banner at 4,500 ft. Pull-now at 3,000. Hard deck at 2,000.
- A bad main is a streamer or a line twist. Cut away, then deploy the reserve. Too low and you go in.

## Chicago

The view from 12th Street Beach uses three levels of USGS aerial imagery, a curved shoreline, Burnham Harbor and a skyline built from City of Chicago data. The scene mixes custom landmarks with thousands of instanced buildings. The same shoreline guides the visible water and landing checks. The beach is wider for gameplay, the buildings use simplified footprints and some heights are estimates. This is a game representation of Chicago.

Three.js draws the scene with WebGL 2. When available, WebGPU computes a high cloud layer at startup. The game also runs without WebGPU. The renderer adjusts resolution as frame times change. A new profile opens at golden hour and returning players keep their saved lighting preference.

The sky is busy too: airliners passing low and cruising high with contrails, light planes along the shore, a blimp lapping the lakefront, a banner plane over the beach, and now and then an air-show jet team that runs down the shore trailing smoke in the Chicago flag's colors and bursts over the beach. The jump replay gives the team its own shot. See `src/game/airshow.ts` and `src/game/life.ts`.

Best beach landing, the logbook (the last 100 jumps) and the licenses are saved in the browser.

## License

Copyright © 2026 James Keith Harwood II. All rights reserved. Lakeshore Exit is not open source: you may play the published game, but you may not copy, host, modify or distribute it without written permission. See `LICENSE`. Third-party code and assets keep their own licenses; see `CREDITS.md`, and `THIRD-PARTY-NOTICES.txt` in each web build.
