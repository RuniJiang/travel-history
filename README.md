# Travel History

[Open the editor](https://runi-jiang.com/travel/en) · [中文编辑器](https://runi-jiang.com/travel) · [中文说明](README.zh-CN.md) · [Suggestions](https://github.com/RuniJiang/travel-history/issues)

Make a travel video on a hand-drawn globe. Add dates and destinations, pick how you traveled, and put up to three photos at each stop. The editor runs in your browser. You can try the sample, make your own project and download a movie without a GitHub account.

[![Sample movie showing a flight from San Francisco to Tokyo and a bullet train to Kyoto](docs/sample-trip.gif)](https://runi-jiang.com/travel/en)

<details>
<summary>View the editor and timeline</summary>

[![Travel History with the sample itinerary, an animated flight from San Francisco to Tokyo, and a timeline](docs/editor.png)](https://runi-jiang.com/travel/en)

</details>

## Make a movie

1. Select **Add a trip**. Choose **Route** for a journey, **Check-in** for a visit or **Home** for where you live. Enter dates and select places from the suggestions. For routes, pick a travel mode. Hikes and bike rides can include a GPX track. Choose **Save trip**.
2. Click a trip name to edit it. Select **Add photos** and choose up to three images. Use the arrows between thumbnails to reorder them, then **Save changes**. As the route begins, photos appear one by one like prints in a scrapbook. The last one sits on top. They fit within the clip. Previous projects keep all their photos in stacks of up to three. Use **Style → Play photos during trips** to show or hide them.
3. Scrub the timeline to check the route. Place stickers, add captions and choose a soundtrack from your device. Distances are estimates from the route points or your GPX track. These maps are for storytelling.
4. Choose **Export video** and download the result. The editor supports landscape, portrait, square and 4∶5 video at 720p or 1080p. MP4 is preferred when supported. Available codecs and recording speed depend on the browser.

### Follow the distance as you travel

In **Style → Trip overlays**, keep **Distance** on to see each leg’s distance and the total. **Running total → In ticket** is the default. The left side of the white ticket shows the route, date, travel mode and leg distance. The right side counts up with the vehicle. Switch to **At bottom** for a separate white ticket, or **Off** to show only the leg distance during travel.

The ticket stays in place across cuts. Return trips count in both directions, while Home and Check-in hold the previous total. The counter follows GPX and turnback paths, excludes hidden trips and respects the selected year. **Mini globe** independently shows your current position in the upper right. Both layouts work in Full video and Quick recap.

### Export a quick recap

In **Export video**, switch between **Full video** and **Quick recap** to compare the previews and running times. Scrub to any trip and switch versions to compare the same moment in that trip. Download one, then switch to the other from the result screen. Both come from the same project. Switching versions, changing the aspect ratio or toggling the closing QR code here affects only this export. The dialog opens on Full video each time.

Quick recap hides photos, notes, uploaded stickers, extra decorations and scene effects. It uses standard dates and travel modes in place of custom captions. Your title, place names, routes, landmark icons, distance settings and soundtrack stay in the video. Check the preview before sharing if any of those identify a private location.

Longer trips get more time, about **0.8–1.8 seconds** per trip at 1×. Home and Check-in get 0.8 seconds each. GPX tracks and turnbacks use their path distance. Already shorter clips stay short. Quick recap follows your year filter, excluded trips and playback speed. It shortens the opening and closing sequences when enabled, keeping extra time to scan an optional QR code.

### Set the pace

New trips default to **2 seconds** at normal speed. In **Trips → Timing** or **Style → Advanced settings**, pick a preset or choose 1–30 seconds. This sets the duration for every trip, including other years, excluded trips and future additions. The intro, outro and playback speed stay as they are. To make one trip longer or shorter, edit its **Duration**. Select **Keep custom durations** to preserve clips that differ from the current default when applying a new preset. Undo restores the previous durations in one step. Existing projects keep their saved clip lengths.

### Start at home

Add **Home** as your first entry. A city or neighborhood is enough. Choose **Save & add next** to start a route there. When you move, add another Home. You can give each one its own photos, caption, dates and sticker. Home and Check-in add no distance. To show the move itself, add a Route between the two places.

Under **Style**, **Keep past routes** leaves completed paths on the globe as you travel. Under **Opening panorama**, **Pop up visited places** shows each stop once in order of first appearance. Both switches start on. Use **Play from start** to preview the result.

For several trips, choose **Paste trips** and try these lines. Check the matches before saving.

```text
Sep 1 Home in San Francisco
Sep 3–7 from San Francisco to Tokyo by plane
Sep 8 Tokyo to Kyoto by bullet train
Sep 9 Kyoto to Nara by bike
Sep 10 Hike from Nara to Nara Park
```

### Choose a map and show return trips

- In **Style → Overview map**, choose **Globe** for a rotating introduction with groups of nearby places or **Flat map** for one world view. The flat map places the seam where it cuts the fewest routes. This choice applies to the intro and closing recap. The camera still follows you during trips.
- In **Style → Repeat routes**, **Count** adds a tag after the second trip between the same points. One round trip shows ×2. **Arcs** draws up to four lines, then adds the total. **Single** keeps one line. Air and surface trips are grouped separately. GPX tracks and mid-flight turnbacks retain their own paths. Shared stops keep their stickers between clips. All trips still count towards distance.
- **Export image** creates a PNG from the included trips without rendering a movie. Adjust the map, aspect ratio, repeat style and QR code independently. If a stop would sit near the globe’s edge or on its far side, the image starts in flat view. Very crowded areas may show dots in place of labels. A 16:9 image is 3840 × 2160 when memory allows.
- **Closing QR code** is off by default. Enable it in **Style** or **Export video** when the closing recap is on. The code links to the public editor in the current language and includes no itinerary or project identifier.

## Saving and sharing

- Projects, photos, music and video encoding stay in the browser. Both language options on the hosted editor share your local projects in the same browser profile. **My projects → Back up project** saves an editable copy before you switch browsers or clear site data.
- A project backup or an offline HTML export can contain coordinates, notes, hidden trips, images and audio. Review them before sharing. To share just the movie, send the exported video. To invite a friend to make their own video, send the [editor link](https://runi-jiang.com/travel/en).
- Built-in places, airport codes and coordinates work offline. Choosing **Search online** sends that query to [Photon](https://github.com/komoot/photon#demo-server). For higher volumes, configure your own geocoder in `src/geo/photon.ts`.

## Request a feature, report a bug or suggest a sticker

Open [Feedback](https://runi-jiang.com/travel/en#feedback) or [browse the issue board](https://github.com/RuniJiang/travel-history/issues). Search for similar suggestions and add a 👍 to support an existing one. When a sticker search has no matches, **Request a sticker** starts an editable message.

Public suggestions open a GitHub draft for review and require a GitHub account to post. If the site owner has enabled **Private email**, you can send the message in your email app instead. Neither option attaches a project or photos. Keep home addresses, reservation numbers and personal files out of public issues.

## Run locally

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

Open [the local editor in English](http://127.0.0.1:4175/?lang=en) or [in Chinese](http://127.0.0.1:4175/?lang=zh).

```sh
npm test
npm run build
npm run preview
```

The build includes type checking. Open [the preview](http://127.0.0.1:4176/?lang=en) or use the self-contained `dist/index.html`. The generic build includes the sample itinerary and has an empty project slot.

### Host your own version

Copy `.env.example` to `.env.local` before building to customize the links. These settings are **public** in the output. Never put credentials in them.

| Setting | Purpose |
| --- | --- |
| `VITE_EDITOR_URL` | Base URL for the hosted editor. The English link adds `/en`. |
| `VITE_FEEDBACK_REPO` | GitHub repository in `owner/name` format. Set to an empty string to disable public issues. |
| `VITE_FEEDBACK_EMAIL` | Optional public contact address for private messages. Empty by default. |

The optional QR images are stored locally and point to `runi-jiang.com/travel` and `runi-jiang.com/travel/en`. For a different destination, update `editorLink` in `src/map/qr.ts`, run `node --import tsx scripts/qr.mjs` with npm’s bundled qrcode-terminal, replace both grids and verify the scanned URLs before updating the QR fixtures. Longer URLs may require a larger QR version.

To serve both languages at dedicated URLs, run `node scripts/site.mjs` after `npm run build`. Serve `dist/travel/index.html` at the base URL and `dist/travel/en/index.html` at its English URL. Place a 1280 × 720 `cover.jpg` alongside each file for social previews. Only deploy the generic build. Keep exported projects, media and backups outside the web root.

## Credits and license

The video editor was built by [Runi Jiang](https://github.com/RuniJiang). If you enjoyed making a travel video, you can give this project a star on GitHub.

Travel History adapts the globe and artwork from **[Travel Map by lan1177](https://github.com/lan1177/travel-map/tree/a3f0398365029a3c3af2d494031db9664f0ad865)**. The original 82 place stickers and the UFO illustration are included under the upstream MIT terms. This editor adds a bilingual timeline, photo and video tools, GPX playback and [47 editable drawings](artwork/svg).

The editor is released under the [MIT License](LICENSE). Keep the original copyright and permission notices. Maps, fonts, libraries and other third-party material follow their own terms in [credits and licenses](THIRD_PARTY_NOTICES.md). Your own travel photos, media and comments remain yours.

See [Contributing](CONTRIBUTING.md) for the code layout, illustration workflow and how to test a change.
