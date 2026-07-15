import { spawn } from 'node:child_process'

const isWin = process.platform === 'win32'
const npmCmd = isWin ? 'npm.cmd' : 'npm'

function run(script) {
  const child = spawn(npmCmd, ['run', script], {
    stdio: 'inherit',
    shell: isWin,
    env: process.env,
  })
  child.on('exit', (code) => {
    if (code && code !== 0) process.exitCode = code
  })
  return child
}

console.log('Starting Vite + multiplayer relay…')
const mp = run('mp')
const web = run('dev')

function shutdown() {
  mp.kill()
  web.kill()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
