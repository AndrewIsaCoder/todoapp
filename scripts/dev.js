#!/usr/bin/env node
/**
 * Pornește simultan API-ul și clientul, cu log-uri prefixate și oprire curată.
 */
import { spawn } from 'node:child_process'

const RESET = '\x1b[0m'

const targets = [
  { name: 'api', color: '\x1b[36m', args: ['run', 'dev', '--workspace', 'server'] },
  { name: 'web', color: '\x1b[35m', args: ['run', 'dev', '--workspace', 'client'] }
]

const children = []

for (const target of targets) {
  const child = spawn('npm', target.args, {
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const prefix = `${target.color}[${target.name}]${RESET} `

  const pipe = (stream, out) => {
    stream.setEncoding('utf8')
    let buffer = ''
    stream.on('data', (chunk) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) out.write(prefix + line + '\n')
    })
  }

  pipe(child.stdout, process.stdout)
  pipe(child.stderr, process.stderr)

  child.on('exit', (code) => {
    if (code) process.stdout.write(`${prefix}s-a oprit cu codul ${code}\n`)
  })

  children.push(child)
}

const shutdown = () => {
  for (const child of children) child.kill()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
