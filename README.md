# dsh-sync-courier

**Automatic third-party plugin sync for DeepSeek Harness (DSH).**

[English](README.md) · [简体中文](README.zh-CN.md)

Keep the plugin sets of two or more computers in step through your own **private GitHub repository**:

- install a plugin on one computer → the others install it;
- uninstall a plugin on one computer → the others uninstall it;
- reinstall a previously removed plugin → the others bring it back.

The courier exchanges a small plugin inventory only. Plugin settings, API keys, chats, sessions, and locally linked plugins never leave the computer.

> **Status:** early public release, `v0.1.3`. Tested on Windows 11 with DSH `0.3.0-rc.4` and `0.4.0-rc.1`. Not yet published to npm. For the current build, download the release tarball or install from a checkout.

## Why another sync plugin?

Existing community projects cover parts of the problem: syncing enable/disable state, manually uploading and restoring a backup, or merging profiles on the same computer. `dsh-sync-courier` focuses on one workflow: **the installed third-party plugin set converges automatically, including removals**. It needs no self-hosted server, OAuth app, local `git`, SSH, or sync-code exchange. The comparison notes are in [`docs/GITHUB_RESEARCH.md`](docs/GITHUB_RESEARCH.md).

## How it works

```text
Computer A: install / uninstall a third-party plugin
        │  DSH plugin-manager/changed event, ~1.5 s debounce
        ▼
Read the authoritative local bundle inventory
        │  publish only local changes as sequenced present / removed events
        ▼
Your private GitHub repo: dsh-sync-courier.json
        │
        ▼
Computer B: when DSH starts (~1 s) and once a minute while running
        │  validate manifest → reconcile → retry on conflict
        ▼
missing `present` → installBundle    `removed` → removeBundle
```

- **Install:** a new plugin is usually published within seconds. Other computers reconcile when DSH opens, or at the next one-minute poll while running. “Sync now” triggers a check immediately.
- **Remove:** uninstalling a third-party plugin publishes a tombstone with a sequence number. Other computers call their own DSH plugin manager to uninstall it. An old copy on a peer does not resurrect a plugin that was explicitly removed.
- **Reinstall:** installing it again publishes a newer sequence number that supersedes the tombstone and propagates the plugin back to peers.
- **Concurrent edits:** each publish reads the current repository file before merging local changes. If GitHub returns a SHA conflict, the engine rereads, remerges, and retries up to four times. Local changes made during sync are queued and merged afterward.
- **Partial failures:** an install/remove failure does not abort unrelated entries. The panel reports the error and leaves the item pending so a later poll or “Sync now” can retry it. Some DSH operations return `restart-required`; see [Restarting after installation](#restarting-after-installation).

The repository file contains device names, platforms, DSH versions, and entries like this — nothing else:

```json
{
  "schema": 1,
  "revision": 4,
  "entries": [
    {
      "name": "some-dsh-plugin",
      "state": "present",
      "version": "1.2.3",
      "spec": "some-dsh-plugin@1.2.3",
      "kind": "registry",
      "enabled": true,
      "seq": 3
    }
  ],
  "devices": {
    "daf3d36c-…": {
      "name": "Study PC",
      "platform": "win32-x64",
      "dsh": "0.3.0-rc.4",
      "updatedAt": "2026-01-01T12:00:00.000Z"
    }
  }
}
```

## What is synchronized

| Item | Synced? | Notes |
| --- | --- | --- |
| Install / remove of a third-party npm plugin | ✅ | npm specs are pinned to the exact recorded package version and validated before installation |
| Third-party Git / HTTPS archive sources | ✅ | Only replayable remote sources are accepted; plain `http://`, `file:`, and local paths are rejected |
| Reinstall after a previous removal | ✅ | A newer sequence number supersedes the tombstone |
| Official / bundled components | ❌ | `official`, `@deepseek-ai/dsh-*`, and non-profile entries are excluded |
| `link:`, `file:`, `workspace:`, or path-based plugins | ❌ | They stay local and are never uploaded or removed by a peer |
| The courier itself | ❌ | Excluded so it cannot uninstall itself |
| Plugin settings, API keys, chats, sessions, browser data | ❌ | Never read or uploaded |
| Enable/disable state of an already installed plugin | ❌ | Existing switches are not reconciled; a first install uses the stored manifest value |
| Automatic version upgrades/downgrades | ❌ | A version mismatch is shown in the plan, but an existing local version is not overwritten. Upgrading locally is published as a version change |

Two independent switches control behavior:

- **Auto publish and check** — publish local changes and poll the remote manifest.
- **Auto apply installs and removals** — execute remote differences locally. Turn it off for a **source-only / preview** computer: it still publishes its own changes, but remote additions and removals are only listed until you press “Sync now”.

## Requirements

- Windows 11 + DSH desktop is the tested environment. The package declares compatibility with DSH `^0.3.0-rc.4 || ^0.4.0-rc.1` and Node `>=20`.
- GitHub.com is the only supported transport; GitHub Enterprise, GitLab, Gitea, and WebDAV are not supported.
- A **new, empty, private repository dedicated to sync data** (recommended name: `dsh-sync-courier-data`). Do not use this source-code repository as the sync data store.
- A fine-grained GitHub personal access token limited to that private repository with **Contents: Read and write**. Each computer may use its own token; sharing one is possible but separate tokens are easier to revoke independently.

## Installation

### From the release tarball (recommended)

1. Download `dsh-sync-courier-0.1.3.tgz` from the repository's **Releases** page.
2. Extract it to a permanent folder. The extracted archive contains a `package/` folder with `package.json` inside.
3. In DSH, open **Settings → Plugins → Add plugin** and install from that local folder, or let an Agent install the extracted directory/package with DSH's plugin manager.
4. **Fully quit DSH, including any tray process, and reopen it** before relying on automatic background changes. The left sidebar should now show **Plugin sync** (插件同步).
5. Install the same version of the courier on **every computer** that should participate.

Installing from a checkout works too: point DSH at this repository directory (it contains `package.json`). The courier is not currently listed on npm.

### Set up synchronization

Do the following for each computer, using the **same private data repository**:

1. **Create the private data repository** on GitHub: private visibility, empty is best. The courier only writes `dsh-sync-courier.json` at the repository root and never touches other files. If a root file with that name already exists but is not a valid courier manifest, it refuses to overwrite it.
2. **Create a fine-grained PAT** at <https://github.com/settings/personal-access-tokens/new>:
   - Resource owner: your own account.
   - Repository access: **Only select repositories** → the private sync data repository only.
   - Repository permissions: **Contents → Read and write**. Metadata read-only is added automatically.
   - Set an expiration you are comfortable with. If it expires or is revoked, disconnect and reconnect with a fresh token; the repository file and installed plugins are not affected.
3. Open **Plugin sync** and fill in:
   - **Repository:** `OWNER/dsh-sync-courier-data`, or paste the full `https://github.com/OWNER/REPO` URL;
   - **GitHub token:** sent only to the local DSH host, persisted only in the local credential record, cleared from the input after save, and never returned by the state API;
   - **Computer name:** for example `Study PC` or `Laptop`.
4. Choose the direction:
   - **Source → listeners only (recommended when one computer is the source of truth):** on the source computer, keep **Auto publish and check** on and turn **Auto apply installs and removals** **off**. It publishes its own changes but does not apply remote additions/removals. On each listener, keep both switches **on** and tick **Allow automatically uninstalling plugins on this computer**.
   - **Two-way mirror:** keep both switches on and tick the auto-uninstall consent on every computer. Every computer's additions and removals then apply to all peers.
5. Click **Connect and start syncing**. The first computer publishes its portable plugin set. A source-only computer shows remote differences as a preview; a listener applies them immediately. Other computers joining later merge their existing third-party plugins into the manifest unless a tombstone explicitly removed one.

A token with only Read access is not enough. Classic PATs with the broad `repo` scope also work but are not recommended.

### Restarting after installation

There is an important DSH 0.4 detail discovered in real testing: installing the courier by hot reload can leave its background timers inheriting an HMR transaction context. A later automatic install may fail with `operation-error: HMR transactions cannot be nested`. **After installing or upgrading the courier, fully quit and reopen DSH.** Cold-start polling then performed automatic install, uninstall, and reinstall successfully against real DSH plugin managers.

DSH may also answer a live plugin install with `restart-required`, leaving a package installed but temporarily disabled. A full restart enables it. If a reconcile attempt fails, read the activity message, then use “Sync now” or restart DSH and retry.

## Safety and privacy

- **A private repository is mandatory.** The courier verifies this when connecting and before each sync. If the repository is made public later, it refuses to continue and reports an error. An old manifest already placed in a public repository is not deleted automatically.
- **Tokens stay local.** The GitHub token is stored through DSH's local credential service under `dsh-sync-courier/settings`. It is not logged, returned by `/api/state`, or written to GitHub. The source tree contains no real token. Placeholder credentials such as `test-token-alice` in tests are synthetic local fixtures.
- **Replayable sources only.** Remote entries are validated before reaching the plugin manager: npm sources must be exact `name@version` pins, Git/HTTPS sources must be remote, and plain HTTP, `file:`, `link:`, local paths, control characters, and overly long values are rejected. A manifest is limited to 512 KiB and 1,000 plugins; invalid or duplicate entries are neither installed nor allowed to replace local state.
- **Automatic uninstall is a real destructive action.** Turning on auto-apply requires explicit consent that other connected computers may uninstall plugins from this one. Switching from off to on while removals are pending shows another confirmation listing the affected `name@version` entries. Use only a private repository that only you can write to. There is **no automatic rollback**: if a plugin is removed by mistake, reinstall it locally; the new `present` event supersedes the tombstone and propagates back. Uninstall activity records the removed `name@version`.
- **Treat the manifest as source of truth.** Do not delete, reset, or replace the sync data repository file to “start over” while peers still hold an old baseline. Such a reset can be interpreted as mass removal. Pause auto-publish, inspect the plan, or disconnect and reconnect deliberately instead.
- **Minimal data plane.** Only third-party plugin names, versions, install sources, stored enable value, random device ID, optional custom device name, platform, and DSH version are exchanged. Plugin configuration, secrets, chats, sessions, local paths, and source code are not sent. API usage is limited to `https://api.github.com`; no local Git process or arbitrary shell command from the manifest is executed. Install sources are passed only to DSH's own `pluginManager.installBundle` / `removeBundle`.
- **Owner-only loopback routes.** `/dsh-sync-courier/api/state` and `/action` are registered with DSH `auth: 'required'` and additionally require an owner principal. Request bodies are limited to 64 KiB and responses disable caching.

## Interface

When disconnected, the sidebar page shows a setup guide, repository/token/computer-name fields, and the two automation switches. Once connected it shows:

- a status pill (`Syncing automatically` / `Paused` / `Syncing` / `Sync error`, plus `Publishing · preview only` in source-only mode);
- **Sync now**, **sync plan** (pending installs, pending removals, version differences), and the local syncable-plugin list;
- paired-device records and the most recent activity entries (up to 30);
- **Disconnect**, which after confirmation clears the local sync record and token without touching the remote manifest or local plugins.

When auto-apply is turned on while removals are pending, a confirmation lists every `name@version` to be removed; cancelling does not remove anything. The disconnect dialog focuses Cancel and restores focus when dismissed with `Esc`.

The interface is Chinese-first with English plugin metadata and English messages/error strings available; it is not a complete localization of every control.

## Compatibility and known limitations

- **Tested only on Windows desktop.** DSH `0.3.0-rc.4` and `0.4.0-rc.1` were exercised on separate Windows computers. macOS, Linux, light theme, and other languages were not tested manually.
- **DSH 0.4 hot reload caveat.** See [Restarting after installation](#restarting-after-installation). A full cold restart after installing or updating the courier is required for reliable background plugin-manager calls.
- **Version differences are shown, not applied.** If another computer has a newer version of an already-installed plugin, it appears under version differences and stays untouched. Version convergence is manual today.
- **Enable/disable state, plugin settings, and local-link plugins are not synchronized.** See the scope table.
- **Auto-apply off never installs or uninstalls automatically.** Local changes still publish; remote differences wait for “Sync now”.
- **Install scripts may need extra approval.** If DSH's plugin manager rejects an action because of build-script approval, incompatibility, or network failure, the panel shows the error. Handle the required confirmation in DSH, then retry with “Sync now”.
- **Failures surface in the panel.** Publishing failures or an invalid remote manifest are reported and automatic checks continue. A malformed remote manifest is never overwritten. A failed install can leave a package in a disabled/`restart-required` state; a full restart is the reliable recovery path. 

## Verification

Automated tests use an in-process GitHub API fake and require no external network:

```sh
node --test
```

All 31 tests pass. They cover source validation and replay safety, manifest merging and tombstones, the GitHub REST client, conflict retry, two-engine add/delete/reinstall flows, Cordis host routes and authorization, credential separation, and the client bundle/translation/focus and narrow-layout containment checks.

Manual verification:

- Installed and exercised in real DSH `0.3.0-rc.4` and `0.4.0-rc.1` desktop windows on separate Windows computers.
- The first cross-machine regression used a private Tailscale-hosted, GitHub-Contents-API-compatible test relay. Across two real DSH instances and their real plugin managers, it verified: startup polling installed a plugin with no click; a local uninstall published a tombstone and the peer automatically uninstalled it; a local reinstall automatically restored it on the peer.
- A later production-path check used a real private repository on github.com. Both computers connected, published inventory to the repository, saw two device records, and the listener automatically installed a third-party plugin from the real manifest. 
- The tests also exposed and documented the DSH 0.4 HMR limitation above. Treat this as early-stage software: review the sync plan and keep backups of any plugin setup you cannot easily recreate.

If you do not have DSH's bundled Node on `PATH`, invoke its bundled `node` binary with the same arguments (`--check index.js`, `--check client.js`, `--test`).

## Project layout

```text
dsh-sync-courier/
├── index.js                 DSH host routes, owner checks, lifecycle
├── client.js                ModuleLoader browser bundle and React panel (zh/en strings)
├── lib/
│   ├── spec.js              source classification and install allow-list
│   ├── inventory.js         local bundle normalization and baseline
│   ├── remote.js            manifest schema, merge, tombstones, reconciliation plan
│   ├── github.js            GitHub Contents API client
│   └── engine.js            sync state machine, timers, debounce, retry
├── locale/{zh,en}.json      plugin manager metadata
├── icon.svg                 original icon
├── docs/GITHUB_RESEARCH.md  related-project research notes (Chinese)
├── test/                    automated tests (not included in the packed plugin)
├── scripts/                 local preview helper (not included in the packed plugin)
├── cordis.patch.yml         bundle patch
└── package.json
```

## Uninstalling

To stop syncing, open **Plugin sync → Disconnect** on every computer. This removes local sync credentials and state but leaves installed plugins and the remote data file untouched. If you want the plugin present but inactive, turn off both automation switches instead.

To remove the courier itself, disconnect first, then disable/uninstall **Plugin sync** from DSH's plugin settings on each computer. It is excluded from synchronization, so each peer must be cleaned up separately. Removing the courier never removes your other plugins.

Optionally revoke the fine-grained GitHub tokens and delete the private data repository on GitHub. The data file contains plugin inventory metadata only.

To uninstall a plugin that was synchronized to another computer, uninstall it on the source (with the listener connected). That removal propagates as a tombstone and the peer's own DSH plugin manager uninstalls it.

## License and acknowledgements

This project is source-available under the **[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)** (SPDX: `LicenseRef-MITNC-1.0`, frozen upstream version `v1.0`). It grants MIT-style rights to use, copy, modify, distribute, and sell the work to everyone except the Excluded Parties defined in Section 2 (Anthropic, PBC, its affiliates, and certain parties acting for them). It is not OSI-approved open-source software because it excludes a named party. npm packaging uses `SEE LICENSE IN LICENSE` for this custom license.

Versions released before the license change, through `v0.1.2`, remain available under the MIT License; those earlier grants are not revoked. The license text was adopted from [The Shop's MITNC-1.0](https://github.com/the-shop/mitnc/blob/v1.0/LICENSE) with this project's copyright notice.

DSH integration patterns were informed by the community MIT projects `dsh-press` and `shihangya/plugin-sync`; their attribution and upstream MIT notices are retained in [`NOTICE`](NOTICE) and are separate from this project's license. This is an independent implementation and has no runtime dependency on those projects.
