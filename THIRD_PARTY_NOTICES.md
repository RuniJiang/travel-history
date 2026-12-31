# Credits and licensing

## Travel Map

Travel History is an independent adaptation of [Travel Map by lan1177](https://github.com/lan1177/travel-map/tree/a3f0398365029a3c3af2d494031db9664f0ad865), based on commit `a3f0398365029a3c3af2d494031db9664f0ad865`.

**Copyright (c) Travel Map contributors.** The [original MIT license](https://github.com/lan1177/travel-map/blob/a3f0398365029a3c3af2d494031db9664f0ad865/LICENSE) is preserved verbatim in [LICENSE](LICENSE). The [upstream README](https://github.com/lan1177/travel-map/blob/a3f0398365029a3c3af2d494031db9664f0ad865/README.md#许可) identifies the code, bundled place stickers and UFO illustration as MIT-licensed.

| Material | Use here |
| --- | --- |
| Hand-drawn globe, map styling and destination catalog | Adapted for animation and video. The original settings and catalog are in `data/globe-style.json` and `data/destinations.json`. |
| 82 place stickers from `public/wishes/` | Unmodified in `src/art/wishes/`. |
| `public/replay/ufo.webp` | Cropped to fit the vehicle renderer in `src/art/vehicles/ufo.webp`. |

The Travel History editor and the new illustrations in `artwork/svg/` are provided under the same [MIT terms](LICENSE). Copyright (c) 2026 Runi Jiang for these additions. Retain the upstream notice with copies and substantial portions. The MIT license does not grant rights to other people's photos, portraits, music, private trips or comments.

## Maps and places

- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) provides public-domain land, coast, lake and populated-place data. The 1∶110m files were included with Travel Map. [The map preparation script](scripts/basemap.py) simplifies and encodes the higher-detail 1∶10m data.
- The offline indexes use [OurAirports public-domain data](https://ourairports.com/data/), [U.S. Census Bureau Gazetteer files](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) and Natural Earth. [The index builder](src/geo/rebuild.py) lists its inputs and transformations.
- The representative point for the Zhongnan Mountains uses [GeoNames, Nanwutai 1799688](https://www.geonames.org/1799688/), localized and simplified under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The approximate [Xiaoruo Village marker](https://www.openstreetmap.org/node/13299023118) and optional address lookups use data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Interactive address lookup uses the [Photon demo server](https://github.com/komoot/photon#demo-server).
- Reference coordinates for Nara and Nara Park come from [UNGEGN](https://ungegn.un.org/dashboard/cities/details?id=1399) and [Japan Travel](https://en.japantravel.com/places/nara/nara-park/56).

## Fonts and runtime software

- The [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) web subset ships with its [SIL Open Font License and additional permission](src/art/fonts/WenKai-OFL.txt). It is provided for web delivery. [Caveat](https://fontsource.org/fonts/caveat) and [Nunito](https://fontsource.org/fonts/nunito) are also distributed under the SIL Open Font License.
- [Lucide](https://lucide.dev/license) includes ISC-licensed icons and icons derived from Feather under MIT.
- [React, React DOM and Scheduler](https://github.com/facebook/react) use the MIT license. [D3 Geo](https://github.com/d3/d3-geo), [D3 Array](https://github.com/d3/d3-array) and [InternMap](https://github.com/mbostock/internmap) use the ISC license.
- [Mediabunny](https://github.com/Vanilagy/mediabunny) is distributed under [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/). The locked version is available as a [source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz). The build includes a source link for the installed version.

The [build configuration](vite.config.ts) embeds the license texts in the editor and its offline copies. Open **Help** in the editor to read the credits.
