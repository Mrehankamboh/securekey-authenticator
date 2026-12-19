# SecureKey Authenticator

SecureKey Authenticator is a local-first two-factor authentication extension for Chrome. It generates time-based one-time passwords on this device and encrypts saved accounts with a master password. It does not send secrets to a server, and it does not include cloud sync.

Landing page: https://securekeyauthenticator.vercel.app

Version 1.0.0 is prepared for manual Chrome Web Store review. The built extension in `dist/` is committed so it can be loaded unpacked. Nothing in this repository uploads it to the store.

## Screenshots

The pictures below are the real popup and dashboard, shown with a sample account for documentation. They are not a saved vault, and the codes are not usable secrets.

![SecureKey popup with a live code, a countdown, and the add-account bar](docs/images/popup.png)

![SecureKey dashboard with the account, search, and sidebar](docs/images/dashboard.png)

![SecureKey dashboard layout while locked](docs/images/layout.png)

## Features

- Master password with AES-256-GCM encryption and PBKDF2-SHA256 (600,000 iterations).
- Manual account entry and authenticator QR import.
- Google Authenticator export import from **Import Accounts**, including exports split across several QR codes. Every account is reviewed before anything is saved.
- TOTP codes for SHA-1, SHA-256, and SHA-512, with 6 or 8 digits and a 30 or 60 second period.
- Countdown, copy, search, groups, favorites, sort, and reorder.
- Encrypted backup and restore with a separate backup password. Downloading a backup asks for the master password again.
- Master password change in Settings.
- User-approved login assistant that fills a code only after a click and does not submit the form.
- Dark and light themes, auto-lock, and optional clipboard clearing that still runs after the popup closes.
- Dashboard for settings and bulk account changes.

## How it works

SecureKey stays on this computer. A website never receives the vault key or the saved secret. The steps below are the normal path from an empty extension to a filled login code.

### 1. Create the vault, then unlock it

The first time you open the popup, choose a master password. SecureKey does not store that password. It derives an AES-256-GCM key with PBKDF2-HMAC-SHA256, a random 16-byte salt, and 600,000 iterations, then encrypts the account list.

On the next visit the vault is locked. Type the master password to unlock. While it is unlocked, the raw key is kept only in `chrome.storage.session` so the popup can keep working. Lock, idle timeout, or closing the browser removes it. A forgotten password cannot be reset.

### 2. Add an account

Open **Add New Account** from the popup or the dashboard.

- **Type the secret.** Enter the account name, the issuer, and the Base32 secret from the site’s authenticator setup. Optional fields are the username, website host, group, digits (6 or 8), and period (30 or 60 seconds). The form rejects an empty name, a secret that is not valid Base32, and text longer than 200 characters.
- **Scan a QR code.** Choose the scan path and point the camera at the site’s authenticator QR, or pick an image. Decoding happens on this device. HOTP codes are not accepted. A Google Authenticator export goes through **Import Accounts** instead.

Saving encrypts the whole account list again with a new initialization vector and writes it to `chrome.storage.local`. The secret is not written to the page, to a log, or to a server.

### 3. Read the current code

Each account card generates a TOTP code on this device with `otplib` (RFC 6238). SHA-1, SHA-256, and SHA-512 are supported. The code changes when the 30 or 60 second step changes. A ring and a bar show how much of the step is left. Copy puts only the current digits on the clipboard. If clipboard clearing is on, an offscreen page clears it after 15, 30, or 60 seconds.

### 4. Fill a code on an HTTPS page

The login assistant does not run by itself and does not submit the form.

1. Turn **Draft Ready** on from the dashboard if you want the assistant available.
2. Open the site’s verification page. The page must be HTTPS, or plain HTTP only on `localhost`, `127.0.0.1`, or `[::1]`.
3. Open the SecureKey popup and choose **Fill code** for the matching account.
4. The popup generates the current digits and asks the extension background script to deliver them. The background script checks that the request came from this extension, that the tab is the active tab, and that the host matches the account.
5. The page script accepts the message only from this extension, checks the address again, and writes the digits into the code fields. The secret never leaves the extension.

The first time you fill a site, Chrome may ask you to allow SecureKey to watch that site. Until you allow it, the assistant cannot see the form.

### 5. Back up and restore

From **Backup & Restore**, enter the master password and a separate backup password. SecureKey decrypts the vault with the master password, then encrypts a new file with the backup password, again using PBKDF2 (600,000 iterations) and AES-256-GCM. The download is a `securekey-backup` JSON file. It does not contain the master password or a readable secret.

On another computer, install SecureKey, create that computer’s own master password, choose the file, and enter the backup password. Restore rejects a file that is not this format, then re-encrypts the accounts with the vault key on that computer. Fingerprint unlock does not travel with the file.

### 6. Lock

Choose **Lock** in the popup or the dashboard, or wait for auto-lock. Locking deletes the session key. The encrypted vault stays on the device. Opening the popup again asks for the master password.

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

On this computer, `npm run load:chrome` opens `chrome://extensions`. If SecureKey is already loaded from `dist`, leave it loaded and use the reload icon on the SecureKey card. Do not remove it.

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
- Account logos are drawn inside the extension. The extension-page content security policy is `default-src 'self'`, with `script-src 'self'`, `object-src 'none'`, `frame-src 'none'`, `worker-src 'self'`, and `connect-src 'self'`. Remote images, scripts, frames, and network requests are blocked.
- Extension pages do not use `eval`, `new Function`, or HTML injection. Account names and codes are rendered as text.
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
- HOTP accounts are not supported, including HOTP accounts inside a Google Authenticator export.
