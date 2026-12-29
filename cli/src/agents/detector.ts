import type { AgentProfile } from './types'
import { aStudioProfile } from './profiles/astudio'
import { claudeCodeProfile } from './profiles/claude-code'
import { codexProfile } from './profiles/codex'
import { cursorProfile } from './profiles/cursor'
import { dshProfile } from './profiles/dsh'
import { githubCopilotProfile } from './profiles/github-copilot'
import { geminiCliProfile } from './profiles/gemini-cli'
import { openhandsProfile } from './profiles/openhands'
import { windsurfProfile } from './profiles/windsurf'
import { openclawProfile } from './profiles/openclaw'
import { kiroCliProfile } from './profiles/kiro-cli'
import { rooProfile } from './profiles/roo'
import { traeProfile } from './profiles/trae'
import { traeCnProfile } from './profiles/trae-cn'
import { opencodeProfile } from './profiles/opencode'
import { kiloProfile } from './profiles/kilo'
import { piProfile } from './profiles/pi'
import { qoderCliProfile, qoderCnProfile, qoderIdeProfile, qoderProfile } from './profiles/qoder'
import { qwenWorkProfile } from './profiles/qwenwork'
import { zcodeProfile } from './profiles/zcode'

export {
  aStudioProfile, claudeCodeProfile, codexProfile, cursorProfile, dshProfile, githubCopilotProfile,
  geminiCliProfile, openhandsProfile, windsurfProfile, openclawProfile,
  kiroCliProfile, rooProfile, traeProfile, traeCnProfile,
  opencodeProfile, kiloProfile, piProfile, qoderProfile, qoderIdeProfile, qoderCliProfile,
  qoderCnProfile, qwenWorkProfile, zcodeProfile
}

export const allProfiles: AgentProfile[] = [
  aStudioProfile, claudeCodeProfile, codexProfile, cursorProfile, dshProfile, githubCopilotProfile,
  geminiCliProfile, openhandsProfile, windsurfProfile, openclawProfile,
  kiroCliProfile, rooProfile, traeProfile, traeCnProfile,
  opencodeProfile, kiloProfile, piProfile, qoderProfile, qoderIdeProfile, qoderCliProfile,
  qoderCnProfile, qwenWorkProfile, zcodeProfile
]

export const profileMap = new Map(allProfiles.map(p => [p.id, p]))
// The shared desktop root does not identify Qoder. IDE already covers both IDE and CLI roots.
export const detectableProfiles = allProfiles.filter(profile => profile !== qoderProfile && profile !== qoderCliProfile)

// Keep the original selector in metadata, but let both clients manage their shared installation.
export function matchesAgentFilter(agent: string, filters?: string[]): boolean {
  if (!filters?.length || filters.includes(agent)) return true
  return (agent === qoderIdeProfile.id && filters.includes(qoderCliProfile.id))
    || (agent === qoderCliProfile.id && filters.includes(qoderIdeProfile.id))
}
