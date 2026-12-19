# Dashtaan — Privacy policy

Last updated: December 2026. نسخهٔ فارسی: [PRIVACY.fa.md](PRIVACY.fa.md).

This is a translation of the Persian policy, which the app's own in-app privacy screen follows.

## In plain words

Dashtaan does not collect, store or send any of your cycle or health data — not by default, and not
in any other configuration. That sentence has no exceptions.

One feature does talk to a server: "background notifications via a server". **It is ON by default**,
and you can switch it off at any time in Settings → Notifications. That server never sees your cycle
or health data; it only sends an identical, empty "wake up" message so your own phone can check
whether a reminder is due. The full explanation is in its own section below.

- **No account.** No sign-up, email address, phone number or any other identifier.
- **No internet needed for the app's core features.** Dashtaan is an offline Progressive Web App.
  After the first load it works without internet, and no network request is ever made to store or
  process your cycle or health data — not by default, and not with the server feature below either
  (that feature never sees your cycle or health data; it only affects when reminders are checked).
- **Everything stays on this phone.** Period dates, symptoms, notes, basal body temperature and
  everything else you enter is kept only in this device's local browser storage (IndexedDB, plus a
  second copy in the same browser's localStorage). The second copy exists only to survive the
  browser wiping its own storage; it stays on this device and is erased completely by "delete all my
  data".
- **No tracking, no advertising, no behavioural analytics.** Dashtaan contains no analytics,
  advertising or tracking tool (such as Google Analytics).
- **Error reports stay on the device.** If the app hits an error, the message is written only to
  that browser's developer console and is sent nowhere.

## The data you enter

Everything you record in Dashtaan — period dates, symptoms, basal body temperature, notes, sexual
activity, doctor visits — is stored only in this phone's or device's browser storage. It is never
sent to any server, company or third party. There is no exception: not even the background
notification feature described below has access to it or needs it.

If you change phones or delete the browser or app, this data is lost — unless you first used the
in-app backup (next section).

### Screening: saved only when you tap «Save» (since 2026-12-16)

Answers to the screening tools (PHQ-9, GAD-7 and the others) are never stored. A screening result
is stored only if you tap «Save» under it, and then only the tool, the date, the score and the
result level: never your answers, and never the answer to the self-harm question. Saved results stay
on this device, are included in your backup file, are erased by "delete all my data", can be deleted
one by one, never trigger a notification, and are hidden in decoy mode. Before this date the
screening tab stored nothing at all.

## Backup — the only way your cycle or health data can leave this device

Dashtaan can export your data as an encrypted backup file. This file:

- is created only by your own choice: either you press the export button, or you turned on the
  monthly backup in the Android or iOS app (below). Dashtaan never makes a backup you did not choose;
- is encrypted with a password you choose (AES, with PBKDF2 key derivation) before it is saved on
  your device or shared through another app (such as Telegram or email);
- is never sent to any Dashtaan server or account. Making it is always your own choice.
  If you share the file somewhere (for example to move to a new phone), protecting it is up to you.

**Monthly backup (Android and iOS apps only, since 2026-12-18; the web app has no such feature).**
It stays switched off until you turn it on in Settings. In the app's words: "Dashtaan never sends
your data anywhere itself. If you turn on monthly backup, it saves a file in a folder you choose;
if that folder is in Google Drive or iCloud Drive, your phone uploads it." Once you turn it on, the file is written without a button press (once
a month, when you open the app). Encrypted is the suggested choice; if you choose "no password",
anyone with access to that folder can read the file. It is not offered in decoy mode, and "delete
all my data" turns it off but does not delete a copy already in the folder.

## Background notifications via a server (ON by default — can be switched off)

This is the only Dashtaan feature that contacts a server, and even it never sees your cycle or
health data. Why it exists:

Without it, reminders can arrive on time only if the phone itself wakes Dashtaan's service worker
independently of the app being open (a browser feature called Periodic Background Sync). That works
only in Chrome or Edge on Android, for the installed app, and its timing is up to the browser, not
Dashtaan.

The feature runs on a small, separate relay server (Cloudflare Workers). The relay never sees your
cycle or health data; it only sends an identical, empty "wake up" message, a few times a day, to the
phones that have the feature on.

It is ON by default. Until you switch it off, the following is already happening:

- Your phone registers an **anonymous, meaningless token** (issued by your own browser or operating
  system, not by Dashtaan) with the relay.
- The token does not and cannot contain any period date, symptom, note or other Dashtaan data. It is
  nothing more than a technical address meaning "wake this phone".
- A few times a day the relay sends the same empty "wake up" message to every token it has, without
  knowing why, or who needs which notification.
- On receiving it, Dashtaan's service worker on your phone runs exactly the usual local check on the
  data stored on this device and decides by itself which notification, if any, to show. The relay
  never learns the result.

So the operator of Dashtaan can see the list of tokens registered on the relay — that is, how many
devices have the feature on — but has no way to see your dates, symptoms or any other data, because
that data is never sent to the relay.

Switching the feature off deletes your device's token from both your browser and the relay. "Delete
all my data" does the same automatically.

There is also a diagnostic path: with the relay's admin key, a test notification can be sent to check
whether notifications reach phones at all. It is not triggered by the daily messages and cannot be
used by other users. The test notification's text comes from the server and — unlike every other
notification in the app — it bypasses the "hide content on the lock screen" setting. No cycle or
health data is exchanged on this path either.

## App lock (PIN) and decoy mode

You can set a numeric PIN to open the app. The PIN:

- is kept only on this device (hashed with PBKDF2) and never stored on any server;
- **cannot be recovered.** If you forget it, the only way back is to erase the app's data.

Dashtaan also has a decoy mode, designed for high-risk situations (for example if someone forces you
to open the app). It hides some sensitive fields (notes, sexual activity) from view. It is a display
measure, not an absolute security guarantee.

## Who can access your data

Your cycle and health data (dates, symptoms, notes, anything you record in Dashtaan): nobody. Not the
makers of Dashtaan, and no company or third party, because this data never leaves your device (except
through a backup you make yourself or chose to automate, described above, which is made or shared only
by your own choice and with your consent).

The one exception: because background notifications via a server are on by default, until you switch
them off the operator of Dashtaan (who runs the relay on Cloudflare) can see the list of registered
anonymous tokens — "how many devices have this on" — but no cycle, health or identity data, because
that data never goes to the server. If you switch it off, your device's token is deleted from the
server and this exception no longer applies to you.

Because no cycle or health data ever reaches the developer or any third party, there is no data
controller or processor relationship for that data in the usual sense: there is nothing
health-related for the developer to access, sell, share or breach.

## Changes to this document

The section on background notifications via a server was added before that feature shipped, not
after, as this section promises.

**But that promise was broken once, and it is more honest to record it here than to erase it.** The
feature was **not** disclosed accurately before it shipped. In August 2026 its default changed from
off to on and this document was not updated, so for a while it told you a feature was off when it
was on.
From 2026-08-06 to 2026-09-06 this document, and the in-app policy, stated the feature was opt-in and off by default while the app shipped it on.
No cycle or health data left your device during that time — that part of this document's claim was
true then and is true now — but what you were told and what the app did were not the same. The text
was corrected on 2026-09-06.

The rule for the future is the same, and now covers defaults too: this document will be updated
**before** any change that affects what leaves this device — including a change to the default of a
switch — stating clearly what data would be sent and under what conditions.

**Contact:** [contact email/address to be added by the app owner before publishing]
