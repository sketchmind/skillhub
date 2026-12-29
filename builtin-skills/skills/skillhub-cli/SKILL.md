---
name: skillhub-cli
description: Connect an Agent to a SkillHub registry and use the official SkillHub CLI to search, install, list, or explicitly upgrade SkillHub skills. Use when a user asks to connect SkillHub, install a SkillHub skill, or manage skills previously installed from SkillHub.
version: 2.1.0
license: Apache-2.0
---

# SkillHub CLI

Use the registry that supplied this guide to connect the current Agent and manage SkillHub packages with the first-party `@astron-team/skillhub` CLI.

## Resolve The Registry

Resolve `<registry>` once before composing commands. For an already installed Skill, use the `registry` recorded in its sibling `.skillhub/metadata.json`; that source is authoritative for later searches and upgrades. Otherwise resolve in this order:

1. the absolute HTTP(S) registry explicitly selected by the user, including the base URL obtained by removing the trailing `/registry/skill.md` from the URL used to fetch this guide;
2. `SKILLHUB_REGISTRY`;
3. the `registry` field in `~/.skillhub/config.json`;
4. `https://skill.xfyun.cn`.

Use only an absolute HTTP(S) URL. Treat `<registry>` below as a value to replace, not shell syntax or an environment variable.

Keep the exact registry selected by the user for the current request. Do not change their configured default registry for a one-off operation, and do not send a private search query to another registry without approval.

## Use The First-Party CLI

First determine whether `skillhub` exists on `PATH`. On POSIX shells use `command -v skillhub`; in PowerShell use `(Get-Command skillhub -ErrorAction SilentlyContinue).Source`. If the command is missing, install the latest first-party CLI globally so future manual `skillhub` commands use this implementation:

```bash
npm install --global @astron-team/skillhub
skillhub version
```

If the command exists, do not run the global installation or update yet because its package-manager shim could overwrite the existing launcher. Inspect the existing command without changing anything: resolve the exact command selected by the shell, follow symlinks to the final target, and identify its owner and installing package manager or package. Run `skillhub version` as an additional compatibility check, not as proof of ownership. Do not infer identity from the command name or output alone.

Treat an existing command as first-party only when its resolved package metadata proves that its installing package is `@astron-team/skillhub` and its output matches `SkillHub CLI <version>`. Then connecting authorizes updating it to the latest release with the same global npm command. Verify both the package source and `skillhub version` again afterward.

If package metadata proves another owner or package, or the version output is unexpected, treat it as non-first-party even when it prints `SkillHub CLI <version>`. Report the resolved path, final target, owner, package source, and version output to the user.

Only after the user separately confirms removal of that exact identified launcher may you use its package manager's supported uninstall command, refresh command lookup, and install the first-party CLI. Never unlink an executable directly, remove an identity-unknown or system-managed command, use elevated privileges, edit shell startup files, or delete a directory merely to take over the command. If the owner or package source cannot be proven, stop and give the user the resolved path and read-only findings.

Replacing the executable must not replace the other tool's data. The first-party CLI updates only its own `registry` and `tokens` fields in shared `~/.skillhub` JSON files and preserves unknown fields owned by compatible tools. Do not replace the CLI with raw HTTP downloads: the CLI validates the resolved version, package fingerprint, destination ownership, and local changes. Never rewrite or delete unknown fields in shared SkillHub configuration or credential files.

Before using an operation or flag not shown in this Skill, inspect both live help surfaces for the selected CLI:

```bash
skillhub help <command>
skillhub <command> --help
```

Repository documentation may describe unreleased behavior. If neither live help surface exposes a proposed command or flag, do not use it. Require Node.js 18 or newer when using the npm package.

## Choose The Flow

- To **connect SkillHub**, ensure `@global/skillhub-cli` is installed for the current local Agent at user scope, then continue the requested operation.
- For an **exact Skill**, use the requested coordinate and version from this registry and do not search for or substitute a similarly named package.
- For [Qoder, QwenWork or QoderWake](#qoder-qwenwork-and-qoderwake), check the destination and scope before installing. Skip local setup for a Waker-only request.
- For **discovery**, search this registry first. If it is unavailable or has no suitable result, report that outcome and ask before querying another registry.
- To **check an upgrade**, inspect only the explicitly selected installation. Never upgrade every installation implicitly.

An explicit request to connect SkillHub authorizes installing the latest first-party CLI globally. It does not authorize removing another `skillhub` launcher, replacing Skill files with local changes, changing registries, publishing content, using elevated privileges, or deleting third-party configuration or credentials. Launcher removal requires the separate, exact confirmation described above.

For namespace synchronization, publishing, removal, repair, or detailed troubleshooting after this helper is installed, read `references/cli-operations.md`. Start with its read-only inspection command and keep the same registry throughout the operation.

## Connect The Current Local Agent

Replace `<agent>` with the current local profile, such as `codex` or `claude-code`. Check the selected registry for an existing installation. For a shared directory, omit the Agent filter from this lookup to include records under other profiles.

```bash
skillhub list \
  --agent <agent> \
  --registry <registry> \
  --json
```

Match the user directory as well as the coordinate. A project copy does not establish a user connection. If the user directory lacks `@global/skillhub-cli`, install the latest helper available on the selected registry at user scope.

```bash
skillhub install @global/skillhub-cli \
  --scope user \
  --agent <agent> \
  --registry <registry> \
  --json
```

Check the installed helper version. The registry may still serve an older guide. Keep using the current instructions for this request and report the difference. If the connection fails, continue with an explicitly requested target Skill only when the CLI can still install it safely. Do not substitute a helper from another registry.

Installation proves that the files reached the selected Agent directory; it does not prove that an already-running Agent session has loaded them. If the current Agent cannot discover the new Skill immediately, report it as installed but not yet loaded and ask the user to start a new session or use that Agent's documented reload mechanism. Do not invent a universal activation command.

## Search Or Install

For discovery:

```bash
skillhub search "<query>" \
  --registry <registry> \
  --json
```

Before installing a discovery result, show its registry, full coordinate, publisher when available, version, and relevant risk, then obtain confirmation.

Use the requested client for the target Skill, even if another Agent is running this guide. Replace `--scope user` with `--scope project` for a supported project request.

```bash
skillhub install @<namespace>/<slug> \
  --version <version> \
  --scope user \
  --agent <agent> \
  --registry <registry> \
  --json
```

For both local installs and Waker uploads, omit `--version` only when the user did not select one. Keep an explicitly selected `--skill-id <id>` when addressing a specific record. Pass each substituted value as a single quoted argument. Never evaluate user input as shell code.

For local installs, never add `--force` unless the CLI reports a verified same-source conflict and the user approves replacing that installation. Stop on fingerprint mismatch, source conflict, unsafe content, or local-change conflict.

Verify each local destination with `skillhub verify --dir <installed-dir> --registry <registry> --json`, using the path in `installed[].dir`. Require a `matched` item for the expected coordinate, version and directory. An empty report cannot confirm installation.

## Qoder, QwenWork And QoderWake

Check `skillhub help install` and `skillhub install --help` for the selected profile and flags. If support is missing, report the incompatibility. Do not silently switch clients, editions or directories.

### Local Installs

| Client | Install argument | User directory | Project scope |
|---|---|---|---|
| Qoder Desktop | `--agent qoder` | `~/.agents/skills` (shared) | Unsupported |
| Qoder IDE | `--agent qoder-ide` | `~/.qoder/skills` | `.qoder/skills` |
| Qoder CLI | `--agent qoder-cli` | `~/.qoder/skills` | `.qoder/skills` |
| Qoder IDE / CLI, CN edition | `--agent qoder-cn` | `~/.qoder-cn/skills` | `.qoder/skills` |
| QwenWork (千问办公) | `--agent qwenwork` | `~/.qwenworkcn/skills` (personal) | Unsupported |

- Select Qoder Desktop explicitly. Other clients can also load Skills from its shared directory. Check `skillhub list --registry <registry> --json` for a `generic` record at the same path before writing.
- Install once per directory. Qoder IDE and CLI share an installation and either filter matches it. For a project request run from the project root with `--scope project`. All three development profiles share that project directory. Check the recorded profile before changing a shared copy.
- A personal QwenWork install does not assign a Skill to a workspace employee. Clarify an ambiguous client, edition or employee before writing.

### Upload To A Waker

Connecting a local Agent never authorizes uploading a Skill or the helper to a Waker.

This sends the verified Skill ZIP to a digital employee. Use the requested edition's installed, signed-in QoderWake CLI throughout. Confirm the intended Waker from its list and check existing Skills before uploading. Ask if the destination is unclear. Never guess an ID or upload the helper as an implicit setup step.

| Edition | Find the ID | Install argument | Check before and after upload |
|---|---|---|---|
| International | `qoderwake waker list` | `--agent qoderwake` | `qoderwake skill list --waker-id <waker-id>` |
| CN | `qoderwake-cn waker list` | `--agent qoderwake-cn` | `qoderwake-cn skill list --waker-id <waker-id>` |

Upload one selected Skill to one Waker. For CN, replace `--agent qoderwake` below with `--agent qoderwake-cn`. Never add `--scope`, `--dir`, `--force` or a second Agent. Repository batches and suites cannot target a Waker.

```bash
skillhub install @<namespace>/<slug> \
  --version <version> \
  --agent qoderwake \
  --waker-id <waker-id> \
  --registry <registry> \
  --json
```

Check the returned `version`, `installed[0].agent` and `installed[0].wakerId` against the request. Verify with the same edition's Skill list. If interrupted, check that list before retrying and report uncertain delivery without automatically uploading again. QoderWake handles versions, enablement and removal. Uploads create no local directory, metadata or SkillHub inventory entry.

## Authentication

Never ask the user to paste a token into chat or place credentials in a prompt, Skill, command history, or repository. If authentication is required, ask them to enter it in their own terminal without putting the value in the command line, then verify the identity:

POSIX shell:

```bash
read -rsp "SkillHub token: " SKILLHUB_TOKEN && echo
export SKILLHUB_TOKEN
skillhub login --registry <registry>
unset SKILLHUB_TOKEN
skillhub whoami --registry <registry>
```

PowerShell 7:

```powershell
$env:SKILLHUB_TOKEN = Read-Host "SkillHub token" -MaskInput
skillhub login --registry <registry>
Remove-Item Env:SKILLHUB_TOKEN
skillhub whoami --registry <registry>
```

Resolve `401` and `403` through login or permissions. Do not treat an authentication failure as permission to try another registry.

## Upgrade

Check before changing a local Skill. Use the same target filter for the preview and the approved upgrade.

```bash
skillhub upgrade @<namespace>/<slug> \
  --agent <agent> \
  --registry <registry> \
  --check \
  --json
```

Show the plan and ask before applying an available upgrade. Check every planned path, especially when an Agent has both project and user installations. Narrow the selection with `--dir` when necessary. Preserve the original source recorded in `.skillhub/metadata.json`.

## Completion Check

Report the registry, coordinate, version, any other registry queried, and any skipped connection, authentication, integrity or local-change issue.

- For a **local install**, report the profile, installation directory, presence of `SKILL.md` and `.skillhub/metadata.json`, and observable Agent loading state.
- For a **Waker**, report the edition, Waker ID, upload result and remote verification separately. A successful upload alone does not establish activation.

Do not claim success when installation, destination discovery, Agent loading, or integrity verification failed.
