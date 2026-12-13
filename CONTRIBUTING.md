# Contributing to Dashtaan

Thank you for helping. Dashtaan is used by women for whom a privacy bug can be a safety problem, so
a few rules here are stricter than in most projects. Please read this page before opening a pull
request.

## Ground rules

1. **Her data never leaves the device.** Don't add analytics, crash reporting, remote config, CDN
   fonts or any other network call. The only server is the push relay, and it must stay
   content-free. See [PRIVACY.md](PRIVACY.md) and [docs/SECURITY_AND_STORAGE.md](docs/SECURITY_AND_STORAGE.md).
2. **Never commit real data.** A backup file is someone's complete cycle and health history.
   `.gitignore` blocks `*backup*.json`; keep real backups outside the repository, and don't paste
   real entries into issues, tests or screenshots.
3. **Health-facing text is reviewed copy.** Clinical strings must be non-diagnostic and need
   clinician and native-speaker review. Editing a reviewed string re-opens its review. Read the
   comment beside a string before touching it, and say in your pull request which strings you changed.
4. **Engine constants are evidence-bound.** Read the constant's comment in `src/engine.js` and
   [docs/ENGINE_SCIENCE_EXPLAINER.md](docs/ENGINE_SCIENCE_EXPLAINER.md) before changing a number, and run `npm run sweep` to show the effect.
5. **Respect decoy mode.** Any new per-day field must be classified as hidden or shown under decoy
   mode in `test/decoy-strip.test.js`; the suite fails until it is.

## Setting up

Requires Node.js 22.

```bash
npm install
npm run dev        # http://localhost:5173
```

## Before you open a pull request

Run the same three checks as CI. All must pass:

```bash
npm run lint       # 0 errors (warnings are known backlog)
npm test           # 0 failures
npm run build
```

Add or update tests for behaviour you change. The engine's test vectors in `test/analyze.test.js`
and `test/detect-thermal-shift.test.js` are the reference for what the engine does.

## Code conventions

- `src/engine.js` is pure: no React, no display strings. It returns keys, and the interface
  translates them.
- All interface text goes through `t()` / `<T>` (`src/i18n.js`). Add a message key; don't add a
  literal. Never build a sentence by joining two keys, because word order differs between languages.
- Numbers go through `toLocaleDigits()` (`src/format.js`), the single digit converter.
- Layout uses logical CSS properties (`margin-inline`, `inset-inline`) so right-to-left and
  left-to-right both work.
- Touch targets are at least 44 px.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) maps the codebase module by module.

## Translations

Dashtaan ships in Persian, Arabic, Urdu, Pashto, English, Spanish and French. Translations of
clinical text are especially valuable if you are a native speaker with a health background.
Messages live in `src/messages.<locale>.js`; `AGENTS.md`'s "Text, numbers and languages" section
lists the rules, and `test/i18n.test.js` checks them.

## Native apps

`android-native/` and `ios-native/` port the web app's behaviour. A change to shared behaviour
usually needs the same change on each platform; [docs/PLATFORM_PARITY.md](docs/PLATFORM_PARITY.md)
tracks what matches.

## Using an AI coding agent

[AGENTS.md](AGENTS.md) is the short guide for coding agents and contributors. It lists the invariants that fail
silently and the reasons behind them, and it is worth reading even if you don't use an agent.

## Reporting bugs and security issues

Open an issue for ordinary bugs. Report anything that could expose a user's data, or defeat the
PIN lock or decoy mode, **privately** as described in [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[GNU AGPL v3.0 or later](LICENSE), the project's license.

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
