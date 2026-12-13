# Credits

Lakeshore Exit is copyright © 2026 James Keith Harwood II. All rights reserved; see `LICENSE`.

## Collaboration

**James Keith Harwood II × ChatGPT 6.3 Astra**

James led the project and set the creative direction. ChatGPT 6.3 Astra developed the Chicago scenery, lighting, cloud rendering, skydiver details, interface and gameplay fixes for the lakefront visual overhaul.

## James Keith Harwood

| Content                                       | Notes                                                         |
| --------------------------------------------- | ------------------------------------------------------------- |
| Key art (`docs/key-art.jpg`, `public/og.jpg`) | James Keith Harwood.                                          |
| Cabin music (`public/audio/cabin.mp3`)        | James Keith Harwood, made with Suno; used under Suno's terms. |

## Third-party assets and code

| Asset                                                                   | Source                                                                              | License   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| `public/textures/waternormals.jpg`                                      | [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/textures) | MIT       |
| Sky model (`three/examples/jsm/objects/Sky.js`)                         | [three.js](https://github.com/mrdoob/three.js)                                      | MIT       |
| Libraries in the game bundle (three.js, React, lucide-react and others) | npm                                                                                 | MIT / ISC |

`npm run build:web` writes `THIRD-PARTY-NOTICES.txt` into `dist-web/` with the name, version and full license text of every package in the game bundle (`scripts/third-party-notices.mjs`). The game's menu links to it.

## Chicago scenery and typography

- Aerial imagery courtesy of the U.S. Geological Survey, [The National Map, USGS Imagery Only](https://www.usgs.gov/faqs/what-are-urls-imagery-services-national-map-and-are-they-cached-or-dynamic). The game ships local WebP mosaics. The table gives the upper-left XYZ tile and the size in tiles, east by south.
- [Building Footprints from the City of Chicago](https://data.cityofchicago.org/Buildings/Building-Footprints/syp8-uezg) supplied the source data for `src/game/chicago.json`. Each entry records center X and Z, width, depth and story count. Coordinates use a local projection centered at 41.8638° N, 87.608° W. Simplified, axis-aligned building bounds and estimated heights fill in the city around the hand-built landmarks. The renderer filters out conflicting lots.
- Barlow and Barlow Condensed by the Barlow Project Authors, distributed via Fontsource under the [SIL Open Font License 1.1](public/Barlow-OFL.txt).

| Texture | Zoom | X | Y | Size |
| --- | --- | --- | --- | --- |
| chicagoland.webp | 12 | 1044 | 1516 | 10 × 12 |
| loop.webp | 15 | 8405 | 12174 | 6 × 10 |
| campus.webp | 16 | 16815 | 24358 | 6 × 6 |

This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one’s own risk.
