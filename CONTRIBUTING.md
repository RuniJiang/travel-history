# Contributing to Travel History

[Public suggestions](https://github.com/RuniJiang/travel-history/issues) · [Submit feedback](https://runi-jiang.com/travel/en#feedback) · [中文反馈](https://runi-jiang.com/travel#feedback)

We welcome ideas in English or Chinese. Before opening an issue, look for an existing request and add a 👍 or a useful example.

- **Feature or general suggestion** — describe what you were making and how the change would help.
- **Bug** — include the browser, device, steps, expected result and actual result. Reproduce the problem with sample places or a fictional project.
- **Place or sticker** — include the city, country or region and one visual detail you would like to see.

Issues and pull requests are public. Keep personal addresses, itineraries, private photos, GPX tracks, backups, API keys and copyrighted music out of them. Share only material you can contribute under the project license.

## Code

Run `npm ci` and `npm run dev`. Check both English and Chinese on a phone-sized screen and a desktop, then run `npm test` and `npm run build`. For rendering changes, export a short sample video and compare it to the preview.

| Files | Responsibilities |
| --- | --- |
| `src/App.tsx`, `src/components/` | Timeline, trip editor, sticker controls, playback, feedback and export dialogs |
| `src/model.ts`, `src/library.ts` | Timelines, distance estimates, local projects, backups and offline copies |
| `src/geo/`, `src/track.ts` | Place matching, address lookup, pasted itineraries and GPX |
| `src/map/`, `src/turnback.ts` | Globe, camera, transport animation, effects and return flights |
| `src/video/` | Browser encoding and audio mixing |
| `src/assets.ts`, `src/stickerNames.ts` | Art catalog, display names and search terms |

## Artwork

The editor ships with rendered images. Only install the optional illustration tools when working on the additional drawings.

1. Use an original 300 × 260 SVG with paths and at least 12 units of clear space around the subject. Use a unique filename under `artwork/svg/extra/` or `artwork/svg/vehicles/`. Avoid embedded files, scripts, external URLs and personal metadata.
2. Run the following from the repository root. Pass a filename without its extension after `--` to render just one drawing.

```sh
npm ci --prefix artwork
npm --prefix artwork run render
npm --prefix artwork run render -- bike
```

3. Inspect the result in `artwork/rendered/`. Copy only the intended WebP files into `src/art/extra/` or `src/art/vehicles/`. Keep the matching SVG in your change.
4. Add names and keywords to the catalog. Test search in both languages and check the sticker on a small screen. Preserve the original Travel Map artwork and [credits](THIRD_PARTY_NOTICES.md).

## 中文参与指南

欢迎用中文或英文提建议。申请贴纸时，请写清地点、国家或地区，以及最想画进贴纸的一个细节。反馈问题时，请用虚构路线复现，附上浏览器、设备、操作过程和实际结果。公开讨论里请勿上传真实行程、照片、轨迹、项目备份或密钥。

提交改动前，请在中英文界面、手机和桌面尺寸下检查效果，并执行 `npm test` 和 `npm run build`。新增插画请同时提交原创矢量图和生成的 WebP，补齐双语名称，保留[原作者署名与许可](THIRD_PARTY_NOTICES.md)。
