import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'
import { EXIT } from '../shared/constants'
import { CliError } from '../shared/errors'

export const WAKER_AGENTS = ['qoderwake', 'qoderwake-cn'] as const
export type QoderWakeAgent = typeof WAKER_AGENTS[number]

export interface WakerTarget {
  agent: QoderWakeAgent
  wakerId: string
}

export async function findQoderWake(agent: QoderWakeAgent): Promise<string> {
  const binary = process.platform === 'win32' ? `${agent}.exe` : agent
  const directories = (process.env.PATH ?? '').split(delimiter)
  directories.push(join(homedir(), `.${agent}`, 'bin'))
  for (const dir of directories) {
    if (!isAbsolute(dir)) continue
    const path = join(dir, binary)
    try {
      await access(path, constants.X_OK)
      if ((await stat(path)).isFile()) return path
    } catch { /* Try the next location for this edition only. */ }
  }
  throw new CliError(`${agent} executable not found`, EXIT.filesystem, {
    next: `install the ${agent} CLI, add it to PATH and run ${agent} waker list`
  })
}

// Keep the same Qoder environment and identity as the caller's "waker list".
// Do not pass SkillHub credentials, shell hooks or arbitrary Qoder variables.
const forwardedVariables = new Set([
  'HOME', 'USER', 'USERPROFILE', 'PATH', 'APPDATA', 'LOCALAPPDATA', 'SYSTEMROOT', 'WINDIR', 'LANG', 'LC_ALL',
  'QODER_ENV', 'QODER_PERSONAL_ACCESS_TOKEN', 'QODER_USER_INFO', 'QODER_MACHINE_ID',
  'QODERWAKE_ENDPOINT_BASE_URL', 'QODERWAKE_DAEMON_URL', 'QODERWAKE_LOG_LEVEL'
])
const pathVariables = new Set([
  'TMP', 'TEMP', 'TMPDIR', 'QODER_PERSONAL_ACCESS_TOKEN_FILE', 'QODER_CONFIG_DIR', 'QODERCLI_PATH',
  'QODERWAKE_HOME', 'QODERWAKE_SETTINGS_PATH', 'QODERWAKE_DEFAULT_WORKSPACE'
])

function wakerEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(process.env)) {
    const name = process.platform === 'win32' ? key.toUpperCase() : key
    if (pathVariables.has(name)) {
      // The child runs in the staging directory. Resolve paths before changing cwd.
      env[key] = value ? resolve(value) : value
    } else if (forwardedVariables.has(name) || name.startsWith('XDG_')) {
      env[key] = value
    }
  }
  return env
}

export async function uploadToWaker(executable: string, archive: string, target: WakerTarget, signal: AbortSignal): Promise<void> {
  const { agent, wakerId } = target
  const next = `check ${agent} skill list --waker-id ${wakerId} before retrying`
  if (signal.aborted) throw new CliError(`${agent} upload interrupted before transfer`, EXIT.generic)
  let exitCode: number | null
  try {
    const child = spawn(executable, ['skill', 'upload', archive, '--waker-id', wakerId], {
      cwd: dirname(archive), env: wakerEnvironment(), stdio: 'ignore', shell: false, windowsHide: true,
      timeout: 120_000, killSignal: 'SIGKILL'
    })
    // Wait for close before the service removes files still in use by the uploader.
    let forceStop: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      child.kill('SIGTERM')
      forceStop = setTimeout(() => child.kill('SIGKILL'), 2_000)
    }
    signal.addEventListener('abort', stop, { once: true })
    try {
      const [code] = await once(child, 'close')
      exitCode = signal.aborted ? null : code
    } finally {
      clearTimeout(forceStop)
      signal.removeEventListener('abort', stop)
    }
  } catch {
    throw new CliError(`could not run ${agent}`, EXIT.filesystem, { next })
  }
  if (exitCode !== 0) {
    throw new CliError(`${agent} skill upload ${exitCode === null ? 'was interrupted' : `exited with code ${exitCode}`}`,
      EXIT.generic, { next })
  }
}
