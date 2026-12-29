import type { ResolveResponse, SkillHubClient } from '../clients/skillhub-client'
import { extractZip } from '../platform/archive'
import { readBoundedResponseBody } from '../platform/download'
import { EXIT } from '../shared/constants'
import { CliError } from '../shared/errors'
import { snapshotSkillDirectory } from './skill-fingerprint'

export interface SkillSelection {
  namespace: string
  slug: string
  version?: string | undefined
  skillId?: string | undefined
}

export async function downloadSkillPackage(
  client: SkillHubClient, source: SkillSelection, resolved: ResolveResponse, packageBytes?: Uint8Array
) {
  const { namespace, slug, skillId } = source
  const response = packageBytes ? new Response(packageBytes.slice().buffer) : resolved.downloadUrl
    ? await client.downloadFromUrl(resolved.downloadUrl)
    : await client.download(namespace, slug, resolved.version, skillId)
  return readBoundedResponseBody(response)
}

export async function extractVerifiedSkill(buffer: ArrayBuffer, directory: string, resolved: ResolveResponse) {
  await extractZip(buffer, directory, { rejectInternalMetadata: true })
  const snapshot = await snapshotSkillDirectory(directory)
  if (snapshot.fingerprint !== resolved.fingerprint) {
    throw new CliError('downloaded skill fingerprint does not match the resolved release', EXIT.validation, {
      coordinate: `@${resolved.namespace}/${resolved.slug}`,
      expectedFingerprint: resolved.fingerprint,
      actualFingerprint: snapshot.fingerprint,
      next: 'retry the install after the registry release has been verified'
    })
  }
  return snapshot
}
