# Vendored Game Data - third-party, do not edit

These JSON files are a pinned snapshot of Idle Fantasy's static game data, copied
**unmodified** from [tristinbaker/IdleFantasy](https://github.com/tristinbaker/IdleFantasy)
(`app/src/main/assets/data/`) and redistributed under GPL-3.0, the same terms the game
publishes them under.

They live in `public/` so Vite serves and ships them byte-for-byte with no copy step.
The app fetches them lazily at runtime; they are never bundled and never block first paint.

## Pinned version

| | |
| --- | --- |
| Game version | 2.5.0 (`version_code` 250000) |
| Upstream commit | `a89b4ba8eb9d3cd8081b3b65609937d6f91fd4ce` |

`manifest.json` is the source of truth: it records the version, the upstream commit, and a
sha256 for every file.

`dungeons.json` and `dungeons_hard.json` are the exceptions: the game has no single dungeons file - it
discovers combat and Trials dungeons by listing `dungeons/*.json` and `dungeons_hard/*.json` at runtime. `sync-game-data.js`
mirrors that scan and writes one merged file each here (not hash-verified, regenerated each sync,
review its diff like any other refresh).

## Refreshing

Run `pnpm sync-game-data --source <local IdleFantasy checkout>` by hand, then review the
diff before committing. `pnpm verify-game-data` re-hashes these files against the manifest
(no checkout, no network) and is safe to run in CI. Tooling may *report* drift; it must
never update this snapshot automatically - refreshing is always a deliberate, by-hand
maintainer action.
