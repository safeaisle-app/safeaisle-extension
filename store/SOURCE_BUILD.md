# Building Safe Aisle 1.0.0 from source (for AMO reviewers)

The uploaded add-on `safeaisle-extension-1.0.0-firefox.zip` is built with [WXT](https://wxt.dev) 0.21.5 (Vite) from TypeScript. The sources zip `safeaisle-extension-1.0.0-sources.zip` holds everything needed to rebuild it. The same code is in the public repository at commit `944d716`: https://github.com/safeaisle-app/safeaisle-extension/tree/944d716

## Environment used

|         |                                  |
| ------- | -------------------------------- |
| OS      | Windows 11 Pro (10.0.26200), x64 |
| Node.js | 22.16.0                          |
| npm     | 11.4.1                           |

Any OS works. Node.js 22.12 or newer is required (`engines` in `package.json`). All dependency versions are pinned in `package-lock.json`.

## Steps

From the root of the unzipped sources (the folder that contains `package.json`):

```bash
npm ci
npx wxt zip -b firefox --mv3
```

`npm ci` installs the exact dependency versions from `package-lock.json` and runs `wxt prepare` (the `postinstall` script). `npm run zip:firefox` runs the same zip command.

Use `--mv3`: without it WXT builds a Manifest V2 package for Firefox, which is not the one submitted.

No environment variables or `.env` files are needed. The build uses the public recall-list address that is in the code (`src/recall-index/updater.ts`).

## Output

- `.output/safeaisle-extension-1.0.0-firefox.zip`: the add-on, identical to the uploaded file.
- `.output/firefox-mv3/`: the same files, unpacked.
- `.output/safeaisle-extension-1.0.0-sources.zip`: a new sources zip (made by the same command).

## Check

We rebuilt from a fresh unzip of the sources zip with the steps above. The resulting `safeaisle-extension-1.0.0-firefox.zip` was byte-identical to the uploaded one:

```text
SHA-256 6a428cf8bb64f32196d0dc32576af902f195114e40a37ecd9fccee3d09503f0b  safeaisle-extension-1.0.0-firefox.zip
```

If the zip hash differs on another system, compare the unpacked files instead (for example `diff -r` against the unzipped upload); the file contents should be the same.
