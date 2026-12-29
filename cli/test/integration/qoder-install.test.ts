import { chmod, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { startFakeRegistry } from '../helpers/fake-registry'
import { runCli } from '../helpers/run-cli'
import { createTempHome } from '../helpers/temp-env'

const skill = {
  namespace: 'team', slug: 'report', version: '1.2.3',
  zipBytes: zipSync({
    'SKILL.md': strToU8('---\nname: report\ndescription: Write a report\n---\nUse references/style.md'),
    'references/style.md': strToU8('Use a table')
  })
}

let home: string
let cwd: string
let registry: Awaited<ReturnType<typeof startFakeRegistry>>

beforeEach(async () => {
  const env = await createTempHome()
  home = env.home
  cwd = await realpath(env.cwd)
  registry = await startFakeRegistry({ skills: [skill], basePath: '/hub', applicationRelativeDownloads: true })
})

afterEach(async () => {
  registry?.stop()
  await Promise.all([home, cwd].map(path => rm(path, { recursive: true, force: true })))
})

function run(args: string[], env: Record<string, string> = {}) {
  return runCli(args, { HOME: home, USERPROFILE: home, SKILLHUB_REGISTRY: registry.url, ...env }, { cwd })
}

test('Qoder desktop and QwenWork install the complete skill into their user directories', async () => {
  const result = await run(['install', '@team/report', '--agent', 'qoder', '--agent', 'qwenwork', '--json'])
  expect(result.stderr).toBe('')
  expect(result.exitCode).toBe(0)
  const installed = [
    { agent: 'qoder', dir: join(home, '.agents', 'skills', 'report') },
    { agent: 'qwenwork', dir: join(home, '.qwenworkcn', 'skills', 'report') }
  ]
  expect(JSON.parse(result.stdout).installed).toEqual(installed)
  expect(registry.received.downloads).toBe(1)
  for (const { agent, dir } of installed) {
    expect(await readFile(join(dir, 'references/style.md'), 'utf8')).toBe('Use a table')
    const list = await run(['list', '--agent', agent, '--json'])
    expect(JSON.parse(list.stdout).items).toMatchObject([{ agent, installDir: dir, version: '1.2.3' }])
  }
})

test('explicit scoped targets install together and only ambiguous detection requires a choice', async () => {
  const args = ['install', 'team/report', '--json']
  const user = await run([...args, '--scope', 'user', '--agent', 'qoder', '--agent', 'qwenwork'])
  expect(user.exitCode).toBe(0)
  expect(JSON.parse(user.stdout).installed).toEqual([
    { agent: 'qoder', dir: join(home, '.agents', 'skills', 'report') },
    { agent: 'qwenwork', dir: join(home, '.qwenworkcn', 'skills', 'report') }
  ])
  const project = await run([...args, '--scope', 'project', '--agent', 'qoder-cli', '--agent', 'qoder-ide', '--agent', 'codex'])
  expect(project.exitCode).toBe(0)
  expect(JSON.parse(project.stdout).installed).toEqual([
    { agent: 'qoder-cli', dir: join(cwd, '.qoder', 'skills', 'report') },
    { agent: 'codex', dir: join(cwd, '.codex', 'skills', 'report') }
  ])
  const ambiguous = await run([...args, '--scope', 'project'])
  expect(ambiguous.exitCode).toBe(5)
  expect(JSON.parse(ambiguous.stderr).message).toContain('multiple install targets detected')
  expect(registry.received.downloads).toBe(2)
})

test('IDE and CLI share one install per scope and both selectors can find it', async () => {
  for (const [scope, root, first, second] of [
    ['user', home, 'qoder-cli', 'qoder-ide'],
    ['project', cwd, 'qoder-ide', 'qoder-cli']
  ] as const) {
    const result = await run(['install', 'team/report', '--scope', scope, '--agent', first, '--agent', second, '--json'])
    expect(result.stderr).toBe('')
    expect(result.exitCode).toBe(0)
    const dir = join(root, '.qoder', 'skills', 'report')
    expect(JSON.parse(result.stdout).installed).toEqual([{ agent: first, dir }])
    expect(JSON.parse(await readFile(join(dir, '.skillhub', 'metadata.json'), 'utf8')).agent).toBe(first)
  }
  for (const agent of ['qoder-cli', 'qoder-ide']) {
    const list = await run(['list', '--agent', agent, '--json'])
    expect(JSON.parse(list.stdout).items.map((item: { agent: string }) => item.agent).sort())
      .toEqual(['qoder-cli', 'qoder-ide'])
    const verify = await run(['verify', '--agent', agent, '--json'])
    expect(verify.exitCode).toBe(0)
    expect(JSON.parse(verify.stdout).summary).toMatchObject({ checked: 2, matched: 2 })
  }
})

test('CN and international IDE/CLI have separate user roots and one auto-detected project root', async () => {
  const args = ['install', 'team/report', '--json']
  const user = await run([...args, '--agent', 'qoder-cn', '--agent', 'qoder-ide'])
  expect(user.stderr).toBe('')
  expect(JSON.parse(user.stdout).installed).toEqual([
    { agent: 'qoder-cn', dir: join(home, '.qoder-cn', 'skills', 'report') },
    { agent: 'qoder-ide', dir: join(home, '.qoder', 'skills', 'report') }
  ])
  await mkdir(join(cwd, '.qoder', 'skills'), { recursive: true })
  const project = await run([...args, '--scope', 'project'])
  expect(JSON.parse(project.stdout).installed).toEqual([
    { agent: 'qoder-ide', dir: join(cwd, '.qoder', 'skills', 'report') }
  ])
  const removed = await run(['remove', 'team/report', '--agent', 'qoder-cli', '--json'])
  expect(removed.exitCode).toBe(0)
  const list = await run(['list', '--json'])
  expect(JSON.parse(list.stdout).items).toMatchObject([{ agent: 'qoder-cn' }])
})

test('a shared .agents directory stays generic and only a native QwenWork root triggers detection', async () => {
  const args = ['install', 'team/report', '--scope', 'user', '--json']
  await mkdir(join(home, '.agents', 'skills'), { recursive: true })
  const shared = await run(args)
  expect(JSON.parse(shared.stdout).installed).toMatchObject([{ agent: 'generic' }])
  await mkdir(join(home, '.qwenworkcn', 'skills'), { recursive: true })
  const native = await run(args)
  expect(JSON.parse(native.stdout).installed).toMatchObject([{ agent: 'qwenwork' }])
  for (const agent of ['qoder', 'qwenwork']) {
    const rejected = await run(['install', 'team/report', '--agent', agent, '--scope', 'project', '--json'])
    expect(rejected.exitCode).toBe(5)
    expect(JSON.parse(rejected.stderr).message).toContain('does not support project scope')
  }
  expect(registry.received.downloads).toBe(2)
})

test('Waker upload requires exactly one explicit Waker and rejects local options before any download', async () => {
  const wake = ['--agent', 'qoderwake']
  const valid = [...wake, '--waker-id', 'ag_demo']
  for (const flags of [
    wake, ['--agent', 'qoderwake-cn'], ['--waker-id', 'ag_demo'],
    ['--agent', 'qoder', '--waker-id', 'ag_demo'],
    [...wake, '--waker-id=--help'], [...wake, '--waker-id', 'a b'],
    [...valid, '--waker-id', 'ag_other'], [...valid, '--agent', 'qoder'],
    [...valid, '--agent', 'qoderwake-cn'], [...valid, '--scope', 'user'],
    [...valid, '--dir', cwd], [...valid, '--force']
  ]) {
    const result = await run(['install', 'team/report', '--json', ...flags], { PATH: cwd })
    expect(result.stdout).toBe('')
    expect(result.exitCode).toBe(5)
    const error = JSON.parse(result.stderr)
    expect(error.message).toMatch(/--waker-id|QoderWake/)
  }
  expect(registry.received.resolves).toBe(0)
  expect(registry.received.downloads).toBe(0)
})

test('Waker upload rejects extra coordinates, IDs and trailing arguments before resolving a release', async () => {
  for (const [agent, extra] of [
    ['qoderwake', ['@team/other']],
    ['qoderwake-cn', ['ag_other']],
    ['qoderwake', ['--', 'ag_other']]
  ] as const) {
    const env = process.platform === 'win32' ? { PATH: cwd } : await fakeWake(agent)
    const result = await run(['install', 'team/report', '--agent', agent, '--waker-id', 'ag_demo', '--json', ...extra], env)
    expect(result.exitCode).toBe(5)
    expect(result.stdout).toBe('')
    expect(JSON.parse(result.stderr).message).toContain('QoderWake')
  }
  expect(registry.received.resolves).toBe(0)
  expect(registry.received.downloads).toBe(0)
  expect(await Bun.file(join(home, 'args')).exists()).toBe(false)
})

test('missing QoderWake CLI fails before consuming a registry download', async () => {
  const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo', '--json'], { PATH: cwd })
  expect(result.exitCode).toBe(4)
  expect(result.stdout).toBe('')
  expect(JSON.parse(result.stderr).message).toContain('qoderwake')
  expect(registry.received.resolves).toBe(0)
  expect(registry.received.downloads).toBe(0)
})

async function fakeWake(agent: string, action = 'exit 0') {
  const bin = join(home, 'bin with space')
  await mkdir(bin, { recursive: true })
  await writeFile(join(bin, agent), `#!/bin/sh
set -eu
[ -z "\${SKILLHUB_TOKEN-}" ] && [ -z "\${SKILLHUB_REGISTRY-}" ] || exit 42
printf '%s\\n' "$@" > "$HOME/args"
echo "private child output"
echo "private child error" >&2
/bin/cp "$3" "$HOME/sent.zip"
${action}
`, { mode: 0o700 })
  return { PATH: bin, SKILLHUB_TOKEN: 'sk_fake_test' }
}

for (const agent of ['qoderwake', 'qoderwake-cn']) {
  test.skipIf(process.platform === 'win32')(`${agent} keeps the caller's environment and login without forwarding unrelated variables`, async () => {
    const env = await fakeWake(agent, `
[ "$QODER_ENV" = test ] && [ "$QODER_MACHINE_ID" = device ] || exit 31
[ "$QODER_PERSONAL_ACCESS_TOKEN" = dummy-pat ] && [ "$QODER_USER_INFO" = '{}' ] || exit 32
[ "$QODER_PERSONAL_ACCESS_TOKEN_FILE" = "$QODER_CONFIG_DIR/token" ] && [ -r "$QODER_PERSONAL_ACCESS_TOKEN_FILE" ] || exit 33
[ "$QODERWAKE_HOME" = "$HOME/custom" ] && [ "$QODERWAKE_ENDPOINT_BASE_URL" = https://endpoint.invalid ] || exit 34
[ -z "\${QODER_UNRELATED-}" ] && [ -z "\${QODERWAKE_UNRELATED-}" ] || exit 35
`)
    await mkdir(join(cwd, 'test config'))
    await writeFile(join(cwd, 'test config', 'token'), 'fixture')
    const result = await run(['install', 'team/report', '--agent', agent, '--waker-id', 'ag_demo', '--json'], {
      ...env, QODER_ENV: 'test', QODER_MACHINE_ID: 'device', QODER_USER_INFO: '{}',
      QODER_PERSONAL_ACCESS_TOKEN: 'dummy-pat', QODER_PERSONAL_ACCESS_TOKEN_FILE: 'test config/token',
      QODER_CONFIG_DIR: 'test config', QODERWAKE_HOME: join(home, 'custom'),
      QODERWAKE_ENDPOINT_BASE_URL: 'https://endpoint.invalid', QODER_UNRELATED: 'omit', QODERWAKE_UNRELATED: 'omit'
    })
    expect(result.stderr).toBe('')
    expect(result.exitCode).toBe(0)
    expect(result.stdout).not.toContain('dummy-pat')
  })

  test.skipIf(process.platform === 'win32')(`${agent} uploads a verified ZIP to the selected Waker without a local install`, async () => {
    const result = await run(['install', '@team/report', '--version', '1.2.3', '--skill-id', '123',
      '--agent', agent, '--waker-id', 'ag_demo', '--json'], await fakeWake(agent))
    expect(result.stderr).toBe('')
    expect(result.exitCode).toBe(0)
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: true, namespace: 'team', slug: 'report', version: '1.2.3', installed: [{ agent, wakerId: 'ag_demo' }]
    })
    expect(registry.received.resolve).toMatchObject({ version: '1.2.3', skillId: '123', token: 'Bearer sk_fake_test' })
    expect(registry.received.downloads).toBe(1)
    const args = (await readFile(join(home, 'args'), 'utf8')).trim().split('\n')
    expect(args).toEqual(['skill', 'upload', expect.stringMatching(/\.zip$/), '--waker-id', 'ag_demo'])
    const sent = unzipSync(await readFile(join(home, 'sent.zip')))
    expect(sent['SKILL.md']).toEqual(unzipSync(skill.zipBytes)['SKILL.md'])
    expect(sent['references/style.md']).toEqual(strToU8('Use a table'))
    expect(sent['.skillhub/metadata.json']).toBeUndefined()
    expect(await Bun.file(args[2]!).exists()).toBe(false)
    expect(await Bun.file(join(home, '.skillhub', 'inventory.json')).exists()).toBe(false)
  })
}

test.skipIf(process.platform === 'win32')('Waker upload works with a relative temporary directory', async () => {
  const temp = 'local temp'
  await mkdir(join(cwd, temp))
  const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo', '--json'],
    { ...await fakeWake('qoderwake'), TMPDIR: temp })
  expect(result.exitCode).toBe(0)
  const archive = (await readFile(join(home, 'args'), 'utf8')).split('\n')[2]!
  expect(isAbsolute(archive)).toBe(true)
  expect(await readFile(join(home, 'sent.zip'))).toEqual(Buffer.from(skill.zipBytes))
  expect(await readdir(join(cwd, temp))).toEqual([])
})

test.skipIf(process.platform === 'win32')('an invalid release never reaches the Waker CLI', async () => {
  const env = await fakeWake('qoderwake')
  for (const invalid of [
    { ...skill, fingerprint: 'sha256:' + '0'.repeat(64) },
    { ...skill, zipBytes: zipSync({ 'other.md': strToU8('no entry') }) },
    { ...skill, zipBytes: zipSync({ 'SKILL.md': strToU8('entry'), 'SKILL.md.disabled': strToU8('other') }) },
    { ...skill, zipBytes: zipSync({ 'SKILL.md': strToU8('entry'), '.skillhub/metadata.json': strToU8('{}') }) }
  ]) {
    registry.stop()
    registry = await startFakeRegistry({ skills: [invalid] })
    const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo', '--json'], env)
    expect(result.exitCode).toBe(6)
    expect(result.stdout).toBe('')
    expect(JSON.parse(result.stderr).message).toMatch(/fingerprint|SKILL.md|archive/)
    expect(await Bun.file(join(home, 'args')).exists()).toBe(false)
  }
})

test.skipIf(process.platform === 'win32')('failed Waker upload hides child diagnostics and removes staging', async () => {
  const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id=ag_demo', '--json'],
    await fakeWake('qoderwake', 'exit 17'))
  expect(result.exitCode).toBe(1)
  expect(result.stdout).toBe('')
  expect(result.stderr).not.toContain('private child')
  expect(result.stderr).not.toContain('sk_fake_test')
  expect(JSON.parse(result.stderr)).toMatchObject({
    ok: false, message: expect.stringContaining('17'),
    details: { next: expect.stringContaining('qoderwake skill list --waker-id ag_demo') }
  })
  const path = (await readFile(join(home, 'args'), 'utf8')).split('\n')[2]!
  expect(await Bun.file(path).exists()).toBe(false)
  expect(await Bun.file(join(home, '.skillhub', 'inventory.json')).exists()).toBe(false)
})

for (const signal of ['INT', 'TERM']) {
  test.skipIf(process.platform === 'win32')(`SIG${signal} during upload stops the Waker process and cleans staging`, async () => {
    const temp = join(home, 'staging')
    await mkdir(temp)
    // Notify only the isolated SkillHub child once the uploader has opened the ZIP.
    const env = await fakeWake('qoderwake-cn', `
echo "$$" > "$HOME/uploader.pid"
kill -${signal} "$PPID"
exec /bin/sleep 3`)
    const result = await run(['install', 'team/report', '--agent', 'qoderwake-cn', '--waker-id', 'ag_demo', '--json'],
      { ...env, TMPDIR: temp })
    expect(await readdir(temp)).toEqual([])
    const pid = Number(await readFile(join(home, 'uploader.pid'), 'utf8'))
    expect(() => process.kill(pid, 0)).toThrow()
    expect(result.exitCode).not.toBe(0)
    expect(result.stdout).toBe('')
    expect(JSON.parse(result.stderr)).toMatchObject({
      message: expect.stringContaining('interrupted'),
      details: { next: expect.stringContaining('qoderwake-cn skill list --waker-id ag_demo') }
    })
    expect(registry.received.downloads).toBe(1)
  })
}

test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('cleanup failure preserves the Waker outcome and reports the retained directory', async () => {
  const temp = join(home, 'staging')
  await mkdir(temp)
  for (const status of [17, 0]) {
    const env = await fakeWake('qoderwake', `/bin/chmod 500 "$HOME/staging"\nexit ${status}`)
    try {
      const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo', '--json'],
        { ...env, TMPDIR: temp })
      const retained = await readdir(temp)
      expect(retained).toHaveLength(1)
      const path = join(temp, retained[0]!)
      if (status !== 0) {
        expect(result.exitCode).toBe(1)
        expect(result.stdout).toBe('')
        const error = JSON.parse(result.stderr)
        expect(error.message).toContain('17')
        expect(error.details.path).toBe(path)
        expect(error.details.next).toContain('qoderwake skill list --waker-id ag_demo')
        expect(error.details.next).toContain('remove')
      } else {
        expect(result.exitCode).toBe(0)
        expect(JSON.parse(result.stdout).warnings[0]).toContain(path)
      }
    } finally {
      await chmod(temp, 0o700)
      for (const entry of await readdir(temp)) await rm(join(temp, entry), { recursive: true })
    }
  }
})

test.skipIf(process.platform === 'win32')('a Waker cannot receive a different version from the one requested', async () => {
  const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo',
    '--version', '3.0.0', '--json'], await fakeWake('qoderwake'))
  expect(result.exitCode).toBe(6)
  expect(JSON.parse(result.stderr).message).toContain('release')
  expect(registry.received.downloads).toBe(0)
  expect(await Bun.file(join(home, 'args')).exists()).toBe(false)
})

test.skipIf(process.platform === 'win32')('a CN request never falls back to the international Waker CLI', async () => {
  const env = await fakeWake('qoderwake')
  const result = await run(['install', 'team/report', '--agent', 'qoderwake-cn', '--waker-id', 'ag_demo', '--json'], env)
  expect(result.exitCode).toBe(4)
  expect(JSON.parse(result.stderr).message).toContain('qoderwake-cn')
  expect(registry.received.resolves).toBe(0)
  expect(await Bun.file(join(home, 'args')).exists()).toBe(false)
})

test.skipIf(process.platform === 'win32')('Waker upload preserves registry refusal and request ID', async () => {
  registry.stop()
  registry = await startFakeRegistry({ skills: [skill], failures: { download: 'forbidden' } })
  const result = await run(['install', 'team/report', '--agent', 'qoderwake', '--waker-id', 'ag_demo', '--json'],
    await fakeWake('qoderwake'))
  expect(result.exitCode).not.toBe(0)
  expect(result.stdout).toBe('')
  expect(JSON.parse(result.stderr).details.requestId).toBe('req-test-forbidden')
  expect(await Bun.file(join(home, 'args')).exists()).toBe(false)
})
