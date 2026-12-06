# Recall index

The extension checks products against `recalls.json`, a list built every day from the public
[CPSC Recalls API](https://www.saferproducts.gov/RestWebServices/Recall). The list is built by
[`.github/workflows/recall-index.yml`](../.github/workflows/recall-index.yml) and signed so the extension can tell it hasn't been changed.

## Files

| File               | What it is                                                          |
| ------------------ | ------------------------------------------------------------------- |
| `recalls.json`     | The index (format below), compact JSON                              |
| `recalls.json.sig` | Ed25519 signature of the exact bytes of `recalls.json`, base64      |
| `meta.json`        | Build time, count, SHA-256 of `recalls.json`, whether it was signed |

## Format (version 1)

```jsonc
{
  "format": 1,
  "generatedAt": "2026-12-06T09:21:55.828Z",
  "source": "CPSC",
  "count": 10109,
  "recalls": [
    {
      "id": "26702", // CPSC recall number
      "date": "2025-07-31",
      "title": "Hampton Bay Halwin 52-Inch Ceiling Fans Recalled ...",
      "url": "https://cpsc.gov/Recalls/...", // every warning links here
      "brands": ["youngo"], // cleaned firm names, lower case
      "products": ["Hampton Bay Halwin 52-inch Indoor/Outdoor Ceiling Fans"],
      "models": ["AK396HMBK", "AK396HBN"], // upper case, letters and digits only
      "upcs": ["00840059614922"], // 14-digit GTIN
      "hazard": "…", // at most 300 characters
      "remedy": "…", // at most 300 characters
      "image": "https://cpsc.gov/…", // optional
    },
  ],
}
```

The types are in [`src/recall-index/format.ts`](../src/recall-index/format.ts). A breaking change bumps
`format`; the extension ignores formats it doesn't know and keeps its last good copy.

## How fields are filled

- **Models:** CPSC's own `Model` field is almost always empty, so model, style, item, SKU and part
  numbers are read from the recall description. Years, year ranges, measurements, dates and toll-free
  phone numbers are skipped. A few false tokens (for example a ZIP code on a label) can still appear;
  matching always needs the brand as well, so these don't cause warnings on their own.
- **Brands:** taken from the title ("Brand Recalls …") and from manufacturer, importer and distributor
  names, with "dba" names split out and legal suffixes and countries removed.
- **UPCs:** from CPSC's UPC list (only about 5% of recalls have them), padded to 14 digits.

## Build it yourself

```bash
npm run index:build                       # downloads from CPSC, writes dist-index/ (unsigned)
```

The workflow signs with the `INDEX_SIGNING_KEY` secret and checks the signature against
`src/recall-index/public-key.ts` before writing it. To rotate the key, run
`npx tsx scripts/generate-signing-key.ts <file>`, put the new public key in `public-key.ts`, store the
file's contents as the secret, delete the file, and ship a new extension version.

## Publishing

The workflow publishes to GitHub Pages only when the repository variable `PUBLISH_INDEX` is `true`.
GitHub Pages needs a public repository on the free plan, so turn this on when the repo goes public.
Until then each run keeps the files as a downloadable build artifact for 14 days.
