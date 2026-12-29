# SkillHub CLI Operations

Use this reference after resolving the first-party CLI and authoritative registry in `SKILL.md`.
Run `skillhub help <command>` and `skillhub <command> --help` against that CLI before using a flag
not shown here. Use the globally installed, identity-checked `skillhub` command consistently; do not
switch to a per-operation package runner.

## Write Safety

Before a command writes local or registry state, establish the exact registry, coordinate and
optional version, Agent and scope or directory, existing installation ownership, and local-change
status. Treat every coordinate, version, query, and path supplied by a user as one quoted argument.

Start with the read-only operation in this table. Obtain explicit approval before the corresponding
write unless the user's current request already names that exact action and target.

| Task | Inspect first | Write |
|---|---|---|
| Local install | `list` and, for discovery only, `search` | `install` |
| QoderWake upload | Matching edition's `waker list` and `skill list --waker-id <waker-id>` | Single `install` with the selected Waker ID |
| Upgrade | `list`, `upgrade --check` | `upgrade` |
| Namespace sync | `sync status`, `sync diff`, `sync pull --check` | selected `sync pull` or `sync push` |
| Publish | inspect package, `publish --dry-run` | `publish` |
| Remove | `list` | precise `remove` |

Treat a current request that names the exact action and target as approval for that action. Otherwise,
obtain approval before `--force`, `--prune`, `remove --all`, remote removal, `--hard`, `logout`, or
`doctor`. Do not choose a commit, backup, deletion, or discard strategy when local changes block an
operation.

## Coordinates And Destinations

Accepted coordinates include `slug`, `namespace/slug`, `@namespace/slug`, and
`namespace--slug`. A bare slug resolves to `global` unless `--namespace` selects another namespace.
Use a full coordinate when known.

For local installs, repeat `--agent` only for distinct destinations with the same scope. For an
unsupported Agent, use an absolute `--dir` selected by the user. Do not combine `--dir` with
`--scope` or `--agent`.

After a local install, run `list` with the same registry and Agent filter. Match the version and
`installDir` and confirm that both `SKILL.md` and `.skillhub/metadata.json` exist.

## Qoder, QwenWork And QoderWake

### Local Installs

For Qoder Desktop (`qoder`) check the unfiltered registry list for a `generic` record at the
same shared path. Qoder IDE and CLI (`qoder-ide`, `qoder-cli`) match each other's records.
The first selected profile is recorded once per directory. Check the actual path before
upgrading or removing a shared copy because the change affects both clients. The CN edition
(`qoder-cn`) has its own user directory but shares the project path. QwenWork (`qwenwork`)
and Qoder Desktop support user scope only.

### Verify A QoderWake Upload

Use the upload instructions in `SKILL.md` for a single Skill and Waker. The selected
`qoderwake` or `qoderwake-cn` CLI needs its own login. Keep the same edition and ID throughout.
Check the result's `installed[0].wakerId` and run the matching command, including after an
interrupted upload before deciding whether to retry.

| Edition | Verify on the employee |
|---|---|
| International | `qoderwake skill list --waker-id <waker-id>` |
| CN | `qoderwake-cn skill list --waker-id <waker-id>` |

If the Skill is listed but unavailable, check its enablement and the employee's permissions
in QoderWake. Use QoderWake for changes to the uploaded copy. Local `list`, `verify`, `upgrade`,
`remove` and `doctor` cannot inspect or repair a Waker. Never use `remove --remote` for this task.

## Upgrade An Installed Skill

Upgrade only explicitly named, SkillHub-managed local installations. Replace `<agent>` with
the selected profile and use the same filter for inspection, preview and upgrade.

```bash
skillhub list --agent <agent> --registry <registry> --json
skillhub upgrade '@team/code-review' --agent <agent> --registry <registry> --check --json
```

Show the plan and check every target's version and path. If the preview selects too many
paths, add `--dir <path>` to narrow it and keep that filter when applying the approved plan.
Without approved `--force`, local changes block replacement.
Never bypass a downgrade, source conflict, unmanaged directory or fingerprint mismatch.

Apply only the approved upgrade.

```bash
skillhub upgrade '@team/code-review' --agent <agent> --registry <registry>
```

## Synchronize A Namespace Workspace

Use `sync` only for an authenticated, non-`global` namespace. Inspect before pulling:

```bash
skillhub sync status --namespace team-a --dir <skills-dir> --registry <registry> --json
skillhub sync diff --namespace team-a --dir <skills-dir> --registry <registry>
skillhub sync pull --namespace team-a --dir <skills-dir> --registry <registry> --check
```

Outside an interactive terminal, select every write explicitly:

```bash
skillhub sync pull --namespace team-a \
  --skill code-review \
  --dir <skills-dir> \
  --registry <registry>
```

An empty interactive selection changes nothing. Do not add `--force` for local changes or `--prune`
for orphaned Skills without approval for the exact affected paths.

Before upload, validate without creating a version:

```bash
skillhub sync push --all \
  --namespace team-a \
  --dir <skills-dir> \
  --registry <registry> \
  --dry-run
```

Only add `--submit-review` after validation and confirmation. A submission may return `SCANNING`,
`UPLOADED`, `PENDING_REVIEW`, or `PUBLISHED`; only `PUBLISHED` proves immediate installability.

## Publish A Skill

Inspect the package and require a root-level `SKILL.md`. Validate against the selected registry:

```bash
skillhub publish ./my-skill \
  --namespace team-a \
  --visibility public \
  --registry <registry> \
  --dry-run
```

`--dry-run` sends the package bytes to the selected registry for validation. Obtain approval before
sending a local or private package that the user has not already asked to validate or publish. Fix
validation errors instead of forcing publication. Before repeating without `--dry-run`, confirm
the resolved namespace, slug, version, visibility, and included files. Report the returned lifecycle
status; a successful submission is not necessarily published.

## Remove Or Repair

List first, then use a full coordinate and the narrowest target filter:

```bash
skillhub list --agent codex --registry <registry>
skillhub remove '@team/code-review' --agent codex --registry <registry>
```

A bare-slug removal can match same-slug installations in multiple namespaces. Remote removal is
destructive: confirm the exact registry, namespace, and slug. `--hard` only suppresses an interactive
prompt; it never grants permission.

Use `skillhub doctor` to rebuild inventory after manual damage or stale records. Review its result
and retained backup. It does not resolve conflicting installed versions for the user.

## Troubleshoot

| Symptom | Check |
|---|---|
| Unknown command or option | Check CLI identity and both live help surfaces; update only with approval. |
| Authentication failure | Confirm registry, run `whoami`, and have the user refresh credentials privately. |
| Wrong installation directory | Inspect `list --json`; reinstall only after choosing explicit scope, Agent, or directory. |
| Install or upgrade blocked | Preserve files; inspect source ownership, metadata, version direction, and local changes. |
| Publish validation failed | Fix the reported package, metadata, permission, or scanner issue. |
| Inventory stale | Run `doctor`, review its result, and keep its backup. |
| Registry error | Preserve the public message and `requestId`; do not guess the server-side cause. |

Report the registry, coordinate, version, Agent, preview and verification result. Include the
local scope, path and files changed or the Waker ID and remote status, as applicable. For
publish and sync push, report the actual lifecycle status.
