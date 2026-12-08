# Chrome Web Store listing: Safe Aisle 1.0.0

Package: `store/packages/safeaisle-extension-1.0.0-chrome.zip` (Manifest V3).

## Store listing tab

**Name:** Safe Aisle

**Summary** (132 characters max; this one is 130):

> Warns you on Amazon, Walmart, Target and eBay when a product matches a U.S. CPSC recall. Checked on your device, with no tracking.

**Category:** Shopping

**Language:** English

**Detailed description:**

```text
Safe Aisle checks the products you look at on Amazon.com, Walmart.com, Target.com and eBay.com against the list of U.S. Consumer Product Safety Commission (CPSC) recalls, and tells you when one matches.

How it works
- On a product page, Safe Aisle reads the product's title, brand, model number and UPC from the page.
- It compares them with a recall list that it downloads once a day. The list is built from public CPSC data and digitally signed (Ed25519), and Safe Aisle only uses a list whose signature checks out.
- The comparison happens on your device. Nothing about the pages you visit is sent anywhere.

What you see
- A small label under the product title, and a warning panel with the hazard, what to do, the recall date and a link to the official CPSC notice. You can close the panel and open it again.
- A badge on the toolbar icon.
- On search and category pages, a label on each result that matches.
- A popup with an on/off switch, a switch for each site, the recall for the current tab, and how many recalls the list has and when it was built.

Warning levels
- Recalled: the UPC matches a recall exactly, or the model number and brand match exactly.
- Very likely recalled: the model number is very close to a recalled model. Check the model number on the product.
- Possible recall: the product looks like one in a recall, but the page doesn't confirm it. Check the model number on the product.
"Possible" and "Very likely" mean "check the model number". They are not a confirmed recall. Safe Aisle can also miss a recall, for example when a page doesn't show the model number. It does not replace the CPSC notice or the seller's information.

Wrong match?
Each warning has a "Wrong match?" link. It opens a pre-filled issue on GitHub with the page address (without its query string), the product details and the recall number. You read it there and decide whether to send it. Nothing is sent automatically.

Privacy
- No account, no analytics, no tracking.
- The only thing Safe Aisle downloads is the daily recall list from GitHub Pages. It sends no information about you or your browsing.
- Permissions: storage, alarms, and access to the four retailer sites only.
- Open source (Apache-2.0): https://github.com/safeaisle-app/safeaisle-extension

Not affiliated with any retailer; recall data from CPSC.
```

**Homepage URL:** https://safeaisle.app

**Support URL:** https://github.com/safeaisle-app/safeaisle-extension/issues

**Privacy policy URL:** https://safeaisle.app/privacy

## Privacy practices tab

**Single purpose:**

> Safe Aisle warns shoppers on Amazon, Walmart, Target and eBay product and search pages when a product matches a U.S. CPSC recall, by checking the product against a daily recall list on the user's device.

**Permission justifications:**

| Permission                               | Justification                                                                                                                                                                                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                | Saves the user's settings (the main on/off switch and one switch per retailer site), the status of the last recall-list update, and the recall results for open tabs (in session storage, cleared when the tab closes) so the popup and toolbar badge can show them. |
| `alarms`                                 | Schedules one check a day for a new version of the recall list, which is rebuilt daily.                                                                                                                                                                              |
| Host access: `https://www.amazon.com/*`  | The content script reads the product title, brand, model number and UPC on Amazon product and search pages, and shows the recall warning on the page. The data is matched on the device and is not sent anywhere.                                                    |
| Host access: `https://www.walmart.com/*` | Same as above, for Walmart product and search pages.                                                                                                                                                                                                                 |
| Host access: `https://www.target.com/*`  | Same as above, for Target product and search pages.                                                                                                                                                                                                                  |
| Host access: `https://www.ebay.com/*`    | Same as above, for eBay product and search pages.                                                                                                                                                                                                                    |

The four sites are declared as content-script `matches` only; the manifest has no separate `host_permissions` key, no `tabs` permission and no `<all_urls>`.

**Are you using remote code?** No. All JavaScript is in the package. The extension downloads one data file a day (`recalls.json` and its signature `recalls.json.sig` from https://safeaisle-app.github.io/safeaisle-extension/). It is JSON data, checked against an Ed25519 public key built into the extension, and is never run as code.

**Data usage: what user data do you plan to collect?** None. Leave every box unticked:

- Personally identifiable information: no
- Health information: no
- Financial and payment information: no
- Authentication information: no
- Personal communications: no
- Location: no
- Web history: no
- User activity: no
- Website content: no

(The extension reads product details on the four retailer sites, but only on the device, to match them against the recall list. It does not send them to the developer or anyone else.)

**Certifications** (tick all three):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://safeaisle.app/privacy
