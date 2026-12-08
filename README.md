<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/safeaisle-horizontal-dark.svg">
    <img src="assets/safeaisle-horizontal.svg" alt="Safe Aisle" width="360">
  </picture>
</p>

# Safe Aisle

A free, open-source browser extension for Chrome and Firefox. It warns you about recalled or unsafe products while you shop, before you buy, with no searching needed.

> **Status:** early development. Nothing to install yet.

## How it will work

- A daily recall list built from public CPSC data is checked **on your computer**. The pages you browse are not sent anywhere.
- An optional AI check can confirm a match. You can use your own key or a local model, or turn it off.
- No tracking and no analytics.

## Development

Needs Node.js 22.12 or newer.

```bash
npm install
npm run dev            # Chrome, with live reload
npm run dev:firefox    # Firefox
npm run check          # typecheck, lint, format check, tests
npm run build          # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv3
npm run index:build    # build the recall index into dist-index/
```

To try a build by hand: in Chrome open `chrome://extensions`, turn on Developer mode and choose **Load unpacked** with `.output/chrome-mv3`. In Firefox open `about:debugging`, then **This Firefox** and **Load Temporary Add-on**, and pick `.output/firefox-mv3/manifest.json`.

How the recall list is built: [docs/recall-index.md](docs/recall-index.md).

## License

[Apache-2.0](LICENSE)
