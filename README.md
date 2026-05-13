# Custom Exercise Tool

Chrome extension (Manifest V3) for Everfit's custom exercise pipeline:
- **Tab 1 — Video Fill**: connect Google Sheet, browse YouTube, right-click on a watch page to capture the playing video URL into the active row, batch write back to the sheet.
- **Tab 2 — Gemini Verify**: automate `gemini.google.com` Gem (Thinking mode) to verify and enrich exercise metadata (Modality, Muscle Group, Movement Pattern, Category Type, Instructions). Inline-editable, batch write back.

Spec: `openspec/changes/initial-build/`.

## Stack

Bun · TypeScript · React 19 · Mantine 8 · Zustand · Chrome Extension MV3.

## Build

```bash
bun install
bun run build       # output → dist/
bun run dev         # watch mode
```

## Load into Chrome (Phase 1 — get Extension ID)

1. `bun run build`
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked**, select the `dist/` folder.
4. Note the **Extension ID** Chrome shows under the extension card (32-char string like `oalkofpcjjmbbhmdjkmclgcekehlnnkk`).
5. Pin the ID by adding the public key — see *Pinning Extension ID* below.

## Pinning Extension ID

Without a `key` in the manifest, the Extension ID changes between machines and after re-packing. To pin it for OAuth registration:

1. After loading unpacked once, copy the auto-generated public key from `dist/manifest.json` is not present. Instead, pack the extension once:
   - In `chrome://extensions`, click **Pack extension**, point at `dist/`, leave private key empty (Chrome generates `dist.pem`).
   - Save the resulting `.crx` and `.pem` somewhere safe.
2. Extract the public key from the `.pem`:
   ```bash
   openssl rsa -in dist.pem -pubout -outform DER 2>/dev/null | base64 | tr -d '\n'
   ```
3. Paste the base64 string into `public/manifest.json` as `"key": "..."`.
4. Rebuild and reload — the Extension ID is now stable across all machines.

## OAuth setup (Phase 2 prerequisite)

Once you have the stable Extension ID:

1. Open https://console.cloud.google.com → APIs & Services → Library → enable **Google Sheets API**.
2. **OAuth consent screen**: configure app name, support email, scope `auth/spreadsheets`, add test users.
3. **Credentials → Create OAuth client ID**: type **Chrome Extension**, paste your Extension ID.
4. Copy the resulting Client ID, paste it into `public/manifest.json` under `oauth2.client_id`.
5. Rebuild and reload.

## Status

Phase 1 (this build) — UI scaffold loadable into Chrome to obtain the Extension ID. Sheets API, Gemini automation, write-back, and conflict detection arrive in Phase 2.
