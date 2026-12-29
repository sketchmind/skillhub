import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { SkillHubClient } from '../clients/skillhub-client'
import { findQoderWake, uploadToWaker, type WakerTarget } from '../platform/qoderwake'
import { EXIT } from '../shared/constants'
import { CliError } from '../shared/errors'
import { downloadSkillPackage, extractVerifiedSkill, type SkillSelection } from './skill-package'

// QoderWake owns the installation and its lifecycle. A Waker is not a directory
// and must never leave an entry pointing to the temporary archive in inventory.
export async function installToWaker(
  client: SkillHubClient,
  source: SkillSelection,
  target: WakerTarget
) {
  const executable = await findQoderWake(target.agent)
  const resolved = await client.resolve(source.namespace, source.slug, source.version, source.skillId)
  if (resolved.namespace !== source.namespace || resolved.slug !== source.slug
    || !resolved.version || (source.version !== undefined && resolved.version !== source.version)) {
    throw new CliError('registry resolved a different skill release', EXIT.validation)
  }
  const buffer = await downloadSkillPackage(client, source, resolved)
  const cancellation = new AbortController()
  const interrupt = () => cancellation.abort()
  const warnings: string[] = []
  let directory: string | undefined
  let failure: CliError | undefined
  // Defer termination while the private archive or extracted files may exist.
  process.on('SIGINT', interrupt)
  process.on('SIGTERM', interrupt)
  try {
    directory = await mkdtemp(resolve(tmpdir(), 'skillhub-waker-')).catch(() => {
      throw new CliError('could not create a private QoderWake staging directory', EXIT.filesystem)
    })
    const snapshot = await extractVerifiedSkill(buffer, join(directory, 'contents'), resolved)
    if (!snapshot.files['SKILL.md'] || snapshot.files['SKILL.md.disabled']) {
      throw new CliError('QoderWake requires a single enabled root SKILL.md', EXIT.validation)
    }
    const archive = join(directory, 'skill.zip')
    await writeFile(archive, new Uint8Array(buffer), { mode: 0o600, flag: 'wx' })
    await uploadToWaker(executable, archive, target, cancellation.signal)
  } catch (error) {
    if (error instanceof CliError) failure = error
    else if (typeof (error as NodeJS.ErrnoException).code === 'string') {
      failure = new CliError('could not stage the QoderWake package', EXIT.filesystem)
    } else {
      failure = new CliError('invalid skill archive for QoderWake', EXIT.validation)
    }
    throw failure
  } finally {
    // Cleanup cannot undo a completed upload. Never turn it into a reason to upload twice.
    try {
      if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 })
    } catch {
      if (failure) {
        failure.details.path = directory
        failure.details.next = [failure.details.next, 'remove the remaining temporary QoderWake directory'].filter(Boolean).join('. ')
      } else {
        warnings.push(`could not remove the temporary QoderWake package at ${directory}`)
      }
    } finally {
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', interrupt)
    }
  }
  return { release: resolved, warnings }
}
