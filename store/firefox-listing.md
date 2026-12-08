# Firefox Add-ons (AMO) listing: Safe Aisle 1.0.0

Packages:

- Add-on: `store/packages/safeaisle-extension-1.0.0-firefox.zip` (Manifest V3, add-on ID `extension@safeaisle.app`, Firefox 140+). **Desktop only for 1.0:** when you upload, untick "Firefox for Android" under compatibility.
- Source code (AMO asks for it because the code is bundled): `store/packages/safeaisle-extension-1.0.0-sources.zip`. Build steps: [SOURCE_BUILD.md](SOURCE_BUILD.md).

## Listing

**Name:** Safe Aisle

**Add-on URL (slug):** `safe-aisle` (https://addons.mozilla.org/firefox/addon/safe-aisle/)

**Summary** (250 characters max; this one is 238):

> Warns you on Amazon, Walmart, Target and eBay when a product matches a U.S. CPSC recall. Matching happens on your device against a signed daily recall list. No account, no tracking. Not affiliated with any retailer; recall data from CPSC.

**Description** (AMO allows limited markdown):

```markdown
Safe Aisle checks the products you look at on **Amazon.com, Walmart.com, Target.com and eBay.com** against the list of U.S. Consumer Product Safety Commission (CPSC) recalls, and tells you when one matches.

**How it works**

- On a product page, Safe Aisle reads the product's title, brand, model number and UPC from the page.
- It compares them with a recall list that it downloads once a day. The list is built from public CPSC data and digitally signed (Ed25519), and Safe Aisle only uses a list whose signature checks out.
- The comparison happens on your device. Nothing about the pages you visit is sent anywhere.

**What you see**

- A small label under the product title, and a warning panel with the hazard, what to do, the recall date and a link to the official CPSC notice. You can close the panel and open it again.
- A badge on the toolbar icon.
- On search and category pages, a label on each result that matches.
- A popup with an on/off switch, a switch for each site, the recall for the current tab, and how many recalls the list has and when it was built.

**Warning levels**

- **Recalled:** the UPC matches a recall exactly, or the model number and brand match exactly.
- **Very likely recalled:** the model number is very close to a recalled model. Check the model number on the product.
- **Possible recall:** the product looks like one in a recall, but the page doesn't confirm it. Check the model number on the product.

"Possible" and "Very likely" mean "check the model number". They are not a confirmed recall. Safe Aisle can also miss a recall, for example when a page doesn't show the model number. It does not replace the CPSC notice or the seller's information.

**Wrong match?**

Each warning has a "Wrong match?" link. It opens a pre-filled issue on GitHub with the page address (without its query string), the product details and the recall number. You read it there and decide whether to send it. Nothing is sent automatically.

**Privacy**

- No account, no analytics, no tracking.
- The only thing Safe Aisle downloads is the daily recall list from GitHub Pages. It sends no information about you or your browsing.
- Permissions: storage, alarms, and access to the four retailer sites only.
- Open source (Apache-2.0): https://github.com/safeaisle-app/safeaisle-extension

Not affiliated with any retailer; recall data from CPSC.
```

**Categories:** Shopping; Alerts & Updates

**Tags** (AMO offers a fixed list; pick those that are available): shopping, security, privacy

**Support email:** accounts@safeaisle.app

**Support site:** https://github.com/safeaisle-app/safeaisle-extension/issues

**Homepage:** https://safeaisle.app

**License:** Apache License 2.0 (Apache-2.0)

## Privacy policy

Link: https://safeaisle.app/privacy

Short text to paste into the AMO privacy policy field:

```text
Safe Aisle privacy policy

Safe Aisle does not collect, store or share any personal data or browsing data.

What the extension reads: on product and search pages of amazon.com, walmart.com, target.com and ebay.com, it reads the product's title, brand, model number and UPC. It matches them against a recall list on your device. This information is not sent to us or to anyone else.

What the extension downloads: once a day it downloads the public U.S. CPSC recall list (recalls.json and its signature) from GitHub Pages (safeaisle-app.github.io). This request contains no information about you or the pages you visit. Like any web request, it is seen by GitHub, which hosts the file; see GitHub's privacy statement.

What the extension stores: your settings (on/off and per-site switches), the recall list, the time of the last update, and the recall results for your open tabs. All of this stays in your browser. Tab results are deleted when the tab is closed. Removing the extension removes all of it.

"Wrong match?" link: if you click it, GitHub opens with a pre-filled issue containing the page address (without its query string), the product details and the recall number. Nothing is sent until you choose to submit the issue on GitHub, and you can edit or discard it first.

No accounts, no analytics, no advertising, no telemetry, no remote code.

Contact: accounts@safeaisle.app
Full policy: https://safeaisle.app/privacy
```

## Data collection

Manifest: `browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`.

Answer in the submission form: **this add-on does not collect or transmit any user data.**

## Notes to reviewer

```text
Safe Aisle warns shoppers when a product on amazon.com, walmart.com, target.com or ebay.com matches a U.S. CPSC recall.

How to see it work
1. Install the add-on. Within a minute it downloads the recall list; the popup (toolbar icon) shows under "Recall list" the number of recalls and when the list was built.
2. Open the CPSC page of a recent recall (https://www.cpsc.gov/Recalls), note the product's model number or brand and name, and search for it on one of the four sites, for example Amazon or eBay.
3. On a matching product page a label appears under the product title and a warning panel opens with the hazard, remedy, date and a link to the CPSC notice. The toolbar badge shows "!" or "?". On a search results page, matching results get a label.
4. The popup shows the recall for the current tab, a main on/off switch and one switch per site.
Matches depend on what is currently listed for sale, so a specific product may not always be available.

Recall list
- Built daily by a GitHub Actions workflow from the public CPSC Recalls API (saferproducts.gov), see .github/workflows/recall-index.yml and docs/recall-index.md in the source.
- Published on GitHub Pages: https://safeaisle-app.github.io/safeaisle-extension/recalls.json and recalls.json.sig.
- Signed with Ed25519. The public key is built into the add-on (src/recall-index/public-key.ts). The add-on checks the signature before using a list; on failure it keeps the last good copy (src/recall-index/updater.ts).
- The list is JSON data only. It is never evaluated or run as code.

No remote code: all JavaScript is in the package. No eval, no new Function, no remote scripts.

Privacy: matching runs locally in the background script. The only network requests are the two GET requests for the recall list (on install and then once a day via an alarm). No analytics or telemetry. The "Wrong match?" link only opens a pre-filled GitHub issue page in a new tab; the user decides whether to submit it.

Permissions: storage (settings, list status, per-tab results in session storage), alarms (daily update), and content scripts on the four retailer sites only. The recall list itself is kept in IndexedDB.

Source code: the uploaded sources zip is the full source for this build. It is built with WXT (Node.js 22.12 or newer, npm 10 or newer), from the root of the unzipped sources:
  npm ci
  npx wxt zip -b firefox --mv3
Output: .output/safeaisle-extension-1.0.0-firefox.zip (unpacked: .output/firefox-mv3/). We rebuilt it from the sources zip and got a byte-identical file.
Public repository: https://github.com/safeaisle-app/safeaisle-extension (commit 944d716).

Not affiliated with any retailer; recall data from CPSC.
```
