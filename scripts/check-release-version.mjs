#!/usr/bin/env node
// Release guard: the pushed tag must be `vX.Y.Z` and match package.json `version`.
// Usage: node scripts/check-release-version.mjs [tag]
// Without an argument the tag is read from GITHUB_REF_NAME (set by GitHub Actions).
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`check-release-version: ${message}`)
  process.exit(1)
}

const tag = (process.argv[2] ?? process.env.GITHUB_REF_NAME ?? '').trim()
if (!tag) {
  fail('no tag given. Pass it as an argument or set GITHUB_REF_NAME.')
}

const match = /^v(\d+\.\d+\.\d+)$/.exec(tag)
if (!match) {
  fail(`tag "${tag}" does not have the form vX.Y.Z (for example v1.0.0).`)
}
const tagVersion = match[1]

let pkgVersion
try {
  pkgVersion = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version
} catch (error) {
  fail(`cannot read package.json: ${error.message}`)
}

if (tagVersion !== pkgVersion) {
  fail(
    `tag "${tag}" (version ${tagVersion}) does not match package.json version "${pkgVersion}". ` +
      'Update "version" in package.json (and package-lock.json) or push the matching tag.'
  )
}

console.log(`check-release-version: tag ${tag} matches package.json version ${pkgVersion}.`)
