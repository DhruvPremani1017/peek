# Contributing to Peek

Thanks for poking at this! Peek is intentionally tiny — ~800 LOC, no build step, no dependencies. PRs that respect that constraint land fast.

## Quick start for hacking

```bash
git clone https://github.com/DhruvPremani1017/peek
cd peek
node scripts/server.js   # the whole "build"
```

Open `extension/` as an unpacked Chrome extension (or load `userscript/peek.user.js` in Violentmonkey) and hit a page. Logs land in `.peek/logs.md`. Iterate.

## What lands fast

- **Bug fixes** — especially edge cases in `safeSerialize` (circular refs, exotic types).
- **Browser polish** — verified-working install paths for browsers not yet documented.
- **Better Windows/Linux instructions in the README.** Untested edge cases welcome.
- **Tiny UX wins** in `extension/popup.html` (it's the only UI surface).

## What needs discussion first (open an issue)

- New capture sources (network requests, performance entries, etc.) — these grow scope.
- Anything that adds a dependency to the server or extension.
- Build steps. There's intentionally none.
- Cloud/relay/tunnel modes — see "Going further" in [plan.md](plan.md); discuss before building.

## Code style

- No semicolons-or-not religion — match the file you're editing.
- No bundler, no TS, no JSX. Hand-written ES modules in the server / hook, plain old JS in the extension and userscript.
- If a comment explains *what* the code does, delete it and rename the variable. If it explains *why* (a workaround, a non-obvious constraint), keep it.

## Reporting bugs

Use the bug template at `.github/ISSUE_TEMPLATE/bug.md`. Include:
- OS + browser + Node version
- The relevant chunk of `.peek/logs.md` (or note if the file never appeared)
- What you expected vs what happened

## License

By contributing you agree your contributions are MIT-licensed under the project's [LICENSE](LICENSE).
