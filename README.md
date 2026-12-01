# Magic Term

A free SSH/SFTP client for macOS, Windows and Linux. Servers, keys and
snippets are encrypted on your device. Sync them through an account, or keep
them on one computer without signing up.

[![version](https://img.shields.io/github/v/release/D3FVLT/MagicTerm?color=blue&label=version)](https://github.com/D3FVLT/MagicTerm/releases)
[![license](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

[magicterm.app](https://magicterm.app) ·
[Changelog](https://magicterm.app/changelog) ·
[Roadmap](./ROADMAP.md) ·
[Telegram](https://t.me/magicterm) ·
[Instagram](https://instagram.com/magic.term) ·
[Donate](https://www.donationalerts.com/r/whitenobel)

---

I built this because I was tired of paying Termius for cloud sync. Magic
Term keeps your servers, snippets and credentials encrypted on your device
with a master password you never send anywhere, and only the encrypted
blobs are synced through Supabase. The server cannot read them, even if
the database is dumped. If you don't want an account at all, local mode
keeps the vault in an encrypted file on your computer.

The desktop app is a regular Electron app (xterm.js + ssh2 + react). The
terminal does what you'd expect: 256-color, splits, search, SFTP file
manager with drag-and-drop, SSH config import, and an HTTP or SOCKS5
proxy if your network needs one. Servers can be grouped into folders and
pinned. Snippets are encrypted commands you paste with one click, and
they can ask for values first — write `{{app}}` in the command and you
get a prompt before it runs. There are three light/dark UI themes and 13
terminal palettes. Multi-user organizations are supported if you want to
share servers with a team.

Screenshots and a feature tour live on [magicterm.app](https://magicterm.app).

## Port forwarding and Services

**Port forwarding.** The Ports button in a server tab sets up local, remote
and SOCKS forwards, the same as `ssh -L`, `-R` and `-D`. Forwards are saved
with the server, encrypted like its host, and listen on 127.0.0.1 unless you
allow other devices on your network.

**Services.** The Services tab scans a server over SSH, with nothing
installed on it, and lists its systemd units, PM2 apps, Docker containers,
processes on open ports and nginx sites, linked from domain to folder and
git branch. It shows CPU, memory and logs while open, checks each domain
and its certificate, and can start, stop, restart and reload services. A
deploy scenario runs steps such as `git pull` and a build in the service's
folder. When git or sudo asks for a password, MagicTerm asks you for that
one use and does not store it.

## AI, with your own key

Both features below are off until you turn them on in Settings.

**Assistant.** `Cmd/Ctrl+Shift+A` opens a panel next to the terminal. It
talks to OpenAI, Anthropic or OpenRouter with your own API key, or to an
Ollama server if you want the model on your own machine. The key is
encrypted with the master password and is not synced. You turn the
assistant on per server. Chat mode answers questions and suggests commands;
Agent mode works toward a goal one command at a time and reads the output
after each one. A suggested command goes onto the prompt line and runs only
when you press Enter. Commands that delete, overwrite, stop or reboot
something are marked and need a second click.

**MCP server.** Settings › AI tools lets Claude Code, Cursor and Codex on
the same computer list the servers you tick, read their open terminals and
run commands. Each command shows up in Magic Term with the server and the
exact text, and runs only after you click Run. Clients connect over a local
socket, never receive passwords or keys, and get nothing while the vault is
locked. Settings has the line to paste into each client, and the AI tools
tab shows what each client is doing, with command output as it arrives.

## Install

Grab the latest build from the [releases page](https://github.com/D3FVLT/MagicTerm/releases/latest):

- **macOS** — `.dmg` for your architecture (`arm64` for M1+, `x64` for Intel).
  The app isn't notarized yet, so on first launch run
  `xattr -cr "/Applications/Magic Term.app"` once. Auto-updates show a
  notification with a download link.
- **Windows** — `MagicTerm-x64.exe`. The app tells you when an update is
  out, downloads it once you accept, and installs it silently on restart.
- **Linux** — `.AppImage`, `.deb`, or `yay -S magicterm-bin` from the AUR.
  Updates are manual for now: download the new build from the releases
  page, or run `yay -Syu` if you installed from the AUR.

## Run from source

You need Node 20+ and pnpm 10 (the repo pins it via `packageManager`, so
`corepack enable` is enough).

```bash
git clone https://github.com/D3FVLT/MagicTerm.git
cd MagicTerm
pnpm install
cp apps/desktop/.env.example apps/desktop/.env  # add your Supabase keys
pnpm dev
```

The SQL for the backend lives in [`supabase/`](./supabase/), and
[`supabase/README.md`](./supabase/README.md) lists the order to apply it
in. For desktop builds:

```bash
pnpm --filter @magicterm/desktop dist:mac    # or dist:win / dist:linux
```

Releases are tagged (`git tag v0.x.x && git push origin v0.x.x`) and built
in parallel by GitHub Actions. The workflow needs `SUPABASE_URL` and
`SUPABASE_ANON_KEY` in repo secrets.

## How the encryption works

The master password goes through PBKDF2-SHA-256 with 100,000 iterations
to derive a 256-bit key. That key encrypts every credential, snippet and
SSH key with AES-256-GCM before anything leaves the device. Supabase only
ever sees ciphertext, even if its database leaks. The master password
itself is never sent or stored on the server. Unlocking is checked against
a scrypt verifier, which proves you know the password without revealing it.

The renderer process runs sandboxed with `contextIsolation: true` and a
strict CSP. SSH and SFTP go through ssh2 in the main process with
trust-on-first-use host-key pinning (you confirm the SHA-256 fingerprint
on first connect, and a mismatch later triggers a loud MITM warning).
Server-side, RLS policies make sure one user can't read another user's
encrypted blobs even if they tried.

If you spot something fishy in the crypto or the IPC surface, open an
issue. The whole code is open and I'd rather know.

## Status

The app is in active development and works for daily use, but it's still
pre-1.0 — schema and APIs may change between minor versions. See
[ROADMAP.md](./ROADMAP.md) for what's coming and what's already shipped.

Feedback, bug reports and PRs are very welcome — open an issue on GitHub.

## Follow along

Release notes and write-ups about how things work go out on Telegram;
screenshots and short clips on Instagram.

- Telegram — [@magicterm](https://t.me/magicterm)
- Instagram — [@magic.term](https://instagram.com/magic.term)

Every release is also on
[magicterm.app/changelog](https://magicterm.app/changelog) and in the app
itself, under the account menu → What's new.

## Support the project

Right now everything is on me: servers, Supabase, the domain, the time.
The app is and will stay free, but if it saved you a Termius subscription
and you can spare a coffee, there's a donate link below. Every contribution
goes back into the project — covering hosting, paying for code-signing
certificates (so you can stop running `xattr -cr` on macOS), and freeing
up time to ship roadmap items faster.

Donate: [donationalerts.com/r/whitenobel](https://www.donationalerts.com/r/whitenobel)

Thank you!

## License

MIT — see [LICENSE](./LICENSE).
