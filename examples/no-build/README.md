# Gift thanks, without a build step

A thank-you card rises for every gift. It is one HTML page, one script and one style sheet.

`game/` holds only the files of the item, so it is packed as it is. One file is missing on purpose:
the SDK. Build it here and copy it in:

```sh
pnpm install && pnpm build
cp dist/lp-sdk.global.js examples/no-build/game/
```

In a project of your own it is `node_modules/@tidlive/sdk/dist/lp-sdk.global.js`. Do not edit it.

Then, with `lp-creator` installed next to `game/` (see the [README](../../README.md#install)):

```sh
npx lp-creator dev game        # try it in the simulator
npx lp-creator validate game   # the automatic checks of the review
```
