# Safe Aisle extension: build plan (v0.1)

> **Status:** awaiting approval. No extension code until this plan is approved.

## Goal

Shoppers see a warning on a product page when the product matches a CPSC recall, before they buy. There's no searching, no account and no tracking.

## How it works

1. **Recall index (built daily, not on users' computers)**
   - A GitHub Action pulls recalls from the public CPSC Recalls API (saferproducts.gov), normalises them and writes `recalls.json`.
   - The file has, for each recall: id, date, title, brands, product names, model numbers, UPCs, hazard, remedy and the CPSC link.
   - The file is **signed** (Ed25519) and published as a static file (GitHub Pages). It is free to host and needs no server.
2. **Extension (on the user's computer)**
   - Downloads the index once a day and checks the signature. If the signature fails, it keeps the last good copy.
   - On supported product pages, it reads the product's name, brand, model number and UPC, using the page's structured data (JSON-LD) first and the page layout as a fallback.
   - It matches the product against the index **locally**, so browsing data never leaves the computer.
3. **Warning on the page**
   - Shown in a closed shadow-DOM panel, so it doesn't break the retailer's page or styles.
   - Shows the hazard, the remedy, the recall date and a link to the official CPSC notice.
   - Includes a **"Wrong match?"** button that opens a pre-filled GitHub issue. The user reviews it before sending, and nothing is sent automatically.

## Matching rules (accuracy first)

| Evidence                                             | Label shown                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| Exact UPC, or exact model number plus brand          | **Recalled**, with a link to the CPSC notice                       |
| Brand plus a strong name match, with no model or UPC | **Possible recall: check the model number**, plus where to find it |
| Anything weaker                                      | Nothing shown                                                      |

The extension never shows "Recalled" without a matching CPSC record behind it. Every decision is unit-tested against real recall examples and known non-matches.

## Privacy and trust

- **Minimal permissions:**
  - `storage`, plus an `alarms` permission for the daily update.
  - Host access only for the supported retailer sites.
  - No `tabs`, no `<all_urls>`, no history access.
- **No telemetry or analytics,** and no remote code.
- **Reproducible builds,** so anyone can check the store version matches this repo.
- **Optional AI check (later phase, off by default):** for "possible" matches only, it would use the user's own API key or a local model (Chrome's built-in Gemini Nano, or Ollama). There is no hosted server in v0.1.

## Tech stack

- **Language:** TypeScript.
- **Framework:** [WXT](https://wxt.dev), one codebase for Chrome (Manifest V3) and Firefox.
- **Tests:** Vitest for the matching and parsing logic; Playwright for real product-page snapshots.
- **Code quality:** ESLint and Prettier.
- **CI (GitHub Actions):** lint, test and build on every PR; a daily job builds and signs the index.
- **Signing key:** stored only in GitHub Actions secrets, never in the repo.

## Supported sites (first release)

Amazon.com, Walmart.com, Target.com and eBay.com, with more later via one small adapter per site.

## Milestones

| #   | Deliverable                                                                           | Done when                                                                |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| M1  | Project setup: WXT, TypeScript, lint, tests, CI                                       | `npm run build` produces Chrome and Firefox builds; CI is green          |
| M2  | Recall index builder and signing (GitHub Action)                                      | `recalls.json` and its signature are published; the format is documented |
| M3  | Matcher (shared logic)                                                                | Tests pass on real recall and non-match examples                         |
| M4  | Site adapters (Amazon, Walmart, Target, eBay)                                         | Product data is extracted from saved page snapshots in tests             |
| M5  | Warning panel, popup (status, last update, on/off per site) and "Wrong match?" button | Works when loaded unpacked in Chrome and Firefox                         |
| M6  | Store prep: icons, privacy policy, screenshots, listing text                          | Ready to submit; submitting is your step                                 |

## Repo workflow

- `main` stays releasable.
- Each milestone gets its own branch and PR.
- I won't merge PRs; you do.

## Your inputs (later, not blocking M1–M3)

- **Before M6:** Chrome Web Store developer account ($5) and Firefox add-on account.
- **Before going public:** a privacy policy URL, which can be a page on safeaisle.app.
