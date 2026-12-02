# SecureKey Authenticator privacy policy

Draft for the developer to publish at a public URL before Chrome Web Store submission. This document is not a certification and it does not claim an independent audit.

Last updated: 2 December 2026.

## What the extension does

SecureKey Authenticator creates time-based verification codes on the device where it is installed. Account secrets and the master password are not sent to the developer or to an account service.

## Data stored on the device

- Account names, issuers, groups, and authenticator secrets are stored in Chrome local storage as one AES-256-GCM ciphertext.
- The master password is not stored. A derived key is kept in Chrome session storage only while the extension is unlocked. Session storage is cleared when the browser closes. If fingerprint unlock is turned on, that same key is encrypted again for this device's fingerprint or Windows Hello and kept on the device. The fingerprint itself is not stored.
- Settings such as theme, auto-lock duration, code style, and clipboard clearing are stored locally and do not contain secrets.
- Downloading a backup asks for the master password again.
- An encrypted backup is created only when the user downloads one. It stays in the place the user saves it. The backup uses its own password.

## Data that can leave the device

- The extension has no account server and does not sync data.
- When the user clicks Fill on a secure (https) verification page, only the current 6–8 digit code is written into the form. The secret and the encryption key are not sent to the page. Plain http sites are not filled.
- Optional site access, if the user allows it, lets the extension notice verification fields on http and https pages. That permission is off until the user turns it on.
- The camera is used only when the user starts a QR scan. Images are decoded on the device by the extension.
- Account logos are drawn inside the extension. SecureKey does not request icons, or any other data, from a server.

## What is not collected

The extension does not collect analytics, advertising identifiers, crash reports, or a copy of the vault. The developer does not receive the master password, backup password, or authenticator secrets.

## Retention and deletion

Removing the extension from Chrome removes its local storage, including the encrypted vault. There is no separate online copy to delete. A backup file remains only where the user saved it.

## Contact

Replace this section with a real contact address before publishing the policy.
