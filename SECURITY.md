# Security policy

Dashtaan's users include women tracking their cycles under coercion, so a security or privacy bug
here can put a real person at risk. Please report privately.

## How to report

Use **GitHub's private vulnerability reporting**: the **Security** tab of this repository →
**Report a vulnerability**. Please do not open a public issue for anything that could expose a
user's data, defeat the PIN lock or decoy mode, or make data leave the device.

Include what you found, how to reproduce it, and which build (PWA, Android, iOS) it affects.

## Scope

Especially in scope:
- any path by which logged data leaves the device (the push relay must carry no cycle, health or
  identity data; see `PRIVACY.md`)
- PIN lock, decoy mode, quick conceal, wipe-all, and lock-screen content hiding
- encrypted backup export/import (AES-GCM + PBKDF2)

The threat model and storage design are documented in `docs/SECURITY_AND_STORAGE.md`.
