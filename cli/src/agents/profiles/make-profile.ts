import { directoryExists } from '../../platform/paths'
import type { AgentProfile, AgentCandidate } from '../types'

export function makeProfile(id: string, displayName: string, projectSkills: string | null, userSkills: string): AgentProfile {
  return {
    id,
    displayName,
    projectRoots: cwd => projectSkills === null ? [] : [`${cwd}/${projectSkills}`],
    userRoots: home => [`${home}/${userSkills}`],
    async detectInstalled(cwd, home) {
      const results: AgentCandidate[] = []
      for (const scope of ['project', 'user'] as const) {
        const roots = scope === 'project' ? this.projectRoots(cwd) : this.userRoots(home)
        for (const rootDir of roots) {
          if (await directoryExists(rootDir)) {
            results.push({ agent: this.id, rootDir, scope, source: 'detected' })
          }
        }
      }
      return results
    }
  }
}
