# Gift hearts

Hearts float up when someone sends a gift: bigger gifts, bigger hearts.

- `src/hearts.ts`: the rules. No page and no clock, so they are easy to test.
- `src/widget.ts`: connects the rules to the SDK.
- `src/dom-stage.ts`, `src/style.css`: draw.

Its tests run with the tests of the SDK (`pnpm test` in the top folder). To run the item itself, copy
this folder out of the repository, then install the SDK and `lp-creator` in it as the
[README](../../README.md#install) says:

```sh
npx lp-creator dev        # try it in the simulator
npx lp-creator validate   # the automatic checks of the review
```
