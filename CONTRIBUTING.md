# Contributing

Questions, bug reports and ideas are welcome: open an issue. A short piece of code that shows the
problem helps most. Please be kind to each other.

## How this repository is made

The files here are **exported** from tidLIVE's own source, where the SDK is developed together with
the program that runs the items. So a pull request is not merged here as it is. If we take it, we
apply it in our source, and it comes back here with the next export. For anything bigger than a
small fix, open an issue first, so that you do not work for nothing.

## Try a change

You need Node 22 or later.

```sh
corepack enable
pnpm install
pnpm check
```

`pnpm check` runs the linter, the formatter, the type check, the tests, the build and a check of the
package. The tests also type-check every sample in the READMEs, and fail when a public export has no
comment or is missing from the API overview.

By sending a change you agree that it is published under the [MIT licence](LICENSE).
