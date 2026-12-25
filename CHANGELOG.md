# Changelog

All notable changes to this package are written here. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). What counts as breaking is in the
[README](README.md#versions-and-support).

## [0.1.1] - 2026-12-25

The code is the same as in 0.1.0. This is the first version that the release workflow on GitHub sends to npm.

## [0.1.0] - 2026-12-25

The first public version.

### Added

- `createWidget`: the lifecycle of an item, live events, settings, storage, files, languages and logs.
- Six event types: `gift`, `like`, `comment`, `follow`, `share` and `join`, with `giftValue` and `isEvent`.
- `widget.volume`: the streamer's volume slider and mute, with `gainFor` and `createVolume`.
- `createSpeaker`: read text aloud with tidLIVE's voice or the computer's.
- `widget.phone`: control a game from the streamer's phone, with a picture on its board and short messages.
- `widget.platformMode`: know when the item is shown in TikTok LIVE Studio.
- `@tidlive/sdk/testing`: a mock host and mock events, for tests without a browser.
- `lp-sdk.js` and `lp-sdk.global.js`: the SDK in one file, for projects without a build step.
