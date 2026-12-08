#!/usr/bin/env node
// Release helper: validates package.json `version` (must be X.Y.Z) and prints it to stdout.
// Usage: node scripts/release-version.mjs [path/to/package.json]
// Exit code 1 (message on stderr) when the file is unreadable or the version is not X.Y.Z.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`release-version: ${message}`)
  process.exit(1)
}

const file = process.argv[2] ? resolve(process.argv[2]) : resolve(root, 'package.json')

let version
try {
  version = JSON.parse(readFileSync(file, 'utf8')).version
} catch (error) {
  fail(`cannot read ${file}: ${error.message}`)
}

if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`package.json version ${JSON.stringify(version)} does not have the form X.Y.Z (for example 1.0.0).`)
}

console.log(version)
