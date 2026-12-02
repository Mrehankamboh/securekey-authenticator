# Chrome Web Store listing

Use this text for a manual submission. Do not submit the package from this repository automatically. Do not describe SecureKey as certified, audited, or impossible to compromise.

## Package

- Name: SecureKey Authenticator
- Version: 1.0.0
- Manifest: 3
- Minimum Chrome: 120
- Category: Productivity, or a security-tools category if the store offers one
- Language: English
- Build: contents of `dist/` after `npm run build`, with `manifest.json` at the archive root
- Suggested archive: `store/securekey-authenticator-1.0.0.zip`

## Short description

Local two-factor authenticator. Accounts are encrypted on this device.

The store field is limited to 132 characters. The manifest description is already within that limit.

## Full description

SecureKey Authenticator generates time-based verification codes on your device.

Accounts are encrypted with a master password before they are saved. The password is not stored, and there is no password reset. An optional encrypted backup uses a separate password.

You can add an account by typing its setup key or by scanning an authenticator QR code. Codes refresh on a countdown and can be copied. Accounts can be grouped, favorited, searched, sorted, and reordered.

On a verification page, open SecureKey and choose Fill. The code is written into the form only after that click. SecureKey does not submit the form. Site watching stays off until you allow it.

SecureKey does not include cloud sync. A forgotten master password cannot be recovered.

## Permission justification

- Storage: save the encrypted vault, settings, and the unlock session.
- Active tab: read the address of the tab the user is viewing when the popup opens.
- Scripting: inject the login assistant into that tab after the user opens SecureKey.
- Offscreen: a hidden page clears a copied code after the delay chosen in Settings, because the popup closes when the user clicks the page.
- Optional clipboard write: requested only when the user turns on clipboard clearing. It is used to empty the clipboard, never to read it.
- Optional host access for http and https pages: watch for verification fields only after the user allows it. The extension works without this permission.

The camera is not a manifest permission. Chrome asks for it only when the user starts a QR scan.

## Privacy

Publish `docs/privacy-policy.md` at a public URL and enter that URL in the store form. The draft has a contact line that must be replaced first.

The listing should say that secrets stay on the device. It should not claim a third-party audit or a formal certification.

## Icons and screenshots

Icons are already in the package: 16, 32, 48, and 128 pixels.

`store/screenshots/dashboard-setup.png` is a 1280×800 capture of the production dashboard’s password setup screen. It does not contain an account secret. Add an account-list screenshot and a Settings screenshot before upload, using a demo account rather than a real secret. A small promotional tile is optional.

## Before upload

1. `npm test`
2. `npm run build`
3. Load `dist` unpacked and confirm the popup opens.
4. Replace the privacy-policy contact line and publish the policy.
5. Zip the files inside `dist`, not the `dist` folder itself.
6. Upload the zip, listing text, icon, screenshots, and privacy URL in the Chrome Web Store dashboard.
7. Review the store's data-disclosure form: data is stored locally, not collected by the developer.
