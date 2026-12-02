# SecureKey Authenticator

SecureKey Authenticator is a local-first two-factor authentication extension for Chrome. It generates time-based one-time passwords on this device and encrypts saved accounts with a master password. It does not send secrets to a server, and it does not include cloud sync.

Version 1.0.0 is prepared for manual Chrome Web Store review. The built extension in `dist/` is committed so it can be loaded unpacked. Nothing in this repository uploads it to the store.

## Features

- Master password with AES-256-GCM encryption and PBKDF2-SHA256 (600,000 iterations).
- Manual account entry and authenticator QR import.
- TOTP codes for SHA-1, SHA-256, and SHA-512, with 6 or 8 digits and a 30 or 60 second period.
- Countdown, copy, search, groups, favorites, sort, and reorder.
- Encrypted backup and restore with a separate backup password. Downloading a backup asks for the master password again.
- Master password change in Settings.
- User-approved login assistant that fills a code only after a click and does not submit the form.
- Dark and light themes, auto-lock, and optional clipboard clearing that still runs after the popup closes.
- Dashboard for settings and bulk account changes.

## Technology

- Chrome Manifest V3, targeted at Chrome 120 and newer.
- React 19, TypeScript, and Vite.
- Tailwind CSS 4.
- Web Crypto for encryption.
- `otplib` for RFC 6238 TOTP.

## Folder structure

```text
public/                 Manifest and icons copied into the build
src/background/         Service worker
src/content/            Login-assistant content script
src/components/         Popup and dashboard interface
src/popup/              Popup entry
src/dashboard/          Dashboard entry
src/services/           Vault, crypto, TOTP, backup, and site matching
src/hooks/              Countdown and live codes
scripts/                Automated checks
docs/                   Privacy policy draft and store listing
dist/                   Production build, created by npm run build
```

## Local development

Requirements: Node.js 20 or newer and Chrome 120 or newer.

```powershell
cd d:\office-work\securekey-authenticator
npm install
npm run dev
```

The dev server is for layout checks. Encryption in that page uses the page's own storage. The installable extension is the production build.

## Production build

```powershell
npm test
npm run build
```

`npm test` runs the phase 2–7 checks. `npm run build` typechecks, builds `dist/`, and checks that the package has no source maps, no test secrets, and a classic content script.

Load the unpacked extension from the `dist` folder. Do not load the project root.

## Install in Chrome

The built extension is in the `dist` folder on this repository. Download or clone the repository, then:

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose **Load unpacked** and select the `dist` folder. Do not select the project root.
4. Pin SecureKey, then open it and create your own master password.

Each computer keeps its own accounts. This folder does not contain anyone's vault. A developer can rebuild it with `npm install` and `npm run build`.

After a later build, use the reload icon on the SecureKey card. Do not remove the extension if you want to keep the encrypted vault.

A store upload zip can be made from the contents of `dist` so `manifest.json` is at the root of the archive. See `docs/chrome-web-store.md`. Submit that package manually. Nothing in this project publishes it.

## Security architecture

- The master password is not stored. It derives an AES-256-GCM key with PBKDF2-HMAC-SHA256, a 16-byte salt created once, and 600,000 iterations.
- Fingerprint unlock is optional. On a device with a fingerprint or Windows Hello, Settings can store that same key encrypted for this device. The master password still opens the vault.
- Each save uses a new 12-byte random IV. The whole account list, including secrets, is the ciphertext in `chrome.storage.local` under `securekey.vault.v1`.
- While unlocked, the raw 32-byte key is held in `chrome.storage.session`. That storage is cleared on lock, idle timeout, and browser restart.
- A wrong password and a damaged ciphertext both fail authentication. The extension does not offer a password reset.
- Backup files use the same algorithms with a different password and a fresh salt. The file format is `securekey-backup` version 1. Restore rejects malformed files and skips duplicate accounts.
- Downloading a backup needs the master password, not only an unlocked session. A browser left unlocked cannot export every secret.
- Changing the master password re-encrypts the vault with a new salt. Fingerprint unlock is turned off at the same time, because it held the old key.
- The login assistant receives only a 6–8 digit code after the user clicks Fill. The content script never receives the secret or the vault key. Host matching is exact unless the account explicitly allows subdomains.
- Codes are filled only on https pages, or on plain http at `localhost`, `127.0.0.1`, or `[::1]`. On a plain http site, anyone on the same network could fake the page.
- The code goes to the top frame of the checked tab only. The page script checks its own address again before filling, so a page that navigated away in between gets nothing.
- Account logos are drawn inside the extension. A content security policy stops extension pages from loading remote images, scripts, or requests.
- Copied codes are cleared by a hidden offscreen page, so the timer keeps running after the popup closes.
- Optional site access stays off until the user allows **Watch verification pages**.

## Permissions

| Permission | Why it is used |
| --- | --- |
| `storage` | Encrypted vault, settings, and the unlock session |
| `activeTab` | Read the current tab's address when the popup is open |
| `scripting` | Inject the login assistant into the tab the user is viewing |
| `offscreen` | Clear a copied code after the popup closes |
| Optional `clipboardWrite` | Asked for only when the user turns on clipboard clearing |
| Optional `https://*/*` and `http://*/*` | Watch verification pages after the user allows it |

Clipboard access is optional and is requested only when the user turns on clearing. The extension does not request alarm, camera, or host permissions in the manifest. The camera is requested by Chrome only when the user starts a QR scan.

## Known limitations

- A forgotten master password or backup password cannot be recovered.
- The unlock key remains in session storage until lock, idle timeout, or browser restart.
- There is no cloud sync and no independent security certification.
- Clipboard clearing empties the clipboard after the delay, even if something else was copied since. It needs Chrome's clipboard permission.
- The login assistant fills one code group on the open page. It does not read iframes or closed shadow roots, and it does not submit forms.
- `www.example.com` does not match `example.com` unless that exact host is saved.
- QR images and camera frames are decoded on the device with jsQR.
- The login assistant does not fill plain http sites, except on this computer (localhost).
- HOTP and Google migration QR codes are not supported.
