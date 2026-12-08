#!/usr/bin/env node
// Verifies an electron-builder output in release/ for one platform.
// Usage: node scripts/verify-package.mjs <win|linux> [--skip-dist]
//   - checks that the unpacked app contains sharp and the platform's native sharp
//     package (with its .node binary and libvips) under app.asar.unpacked;
//   - unless --skip-dist is given, checks that the distributables for the
//     current package.json version exist in release/ (names from electron-builder.yml).
// Exits 1 on the first set of failures.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = join(root, 'release')

const args = process.argv.slice(2)
const platform = args.find((a) => !a.startsWith('--'))
const skipDist = args.includes('--skip-dist')

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const { name, version } = pkg

// Keep in sync with electron-builder.yml (nsis/portable/appImage/deb artifactName).
const platforms = {
  win: {
    unpacked: 'win-unpacked',
    nativePackages: [
      // sharp-win32-x64 bundles libvips DLLs in its own lib/ directory.
      { dir: '@img/sharp-win32-x64', files: [/\.node$/, /^libvips.*\.dll$/] }
    ],
    distributables: [`${name}-${version}-setup-x64.exe`, `${name}-${version}-portable-x64.exe`]
  },
  linux: {
    unpacked: 'linux-unpacked',
    nativePackages: [
      { dir: '@img/sharp-linux-x64', files: [/\.node$/] },
      { dir: '@img/sharp-libvips-linux-x64', files: [/^libvips-cpp\.so/] }
    ],
    distributables: [`${name}-${version}-x86_64.AppImage`, `${name}_${version}_amd64.deb`]
  }
}

const config = platforms[platform]
if (!config) {
  console.error('Usage: node scripts/verify-package.mjs <win|linux> [--skip-dist]')
  process.exit(1)
}

const errors = []
const ok = []

function listFilesRecursive(dir) {
  const result = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) result.push(...listFilesRecursive(full))
    else result.push(entry.name)
  }
  return result
}

const modulesDir = join(releaseDir, config.unpacked, 'resources', 'app.asar.unpacked', 'node_modules')
const rel = (p) => p.slice(root.length + 1).replaceAll('\\', '/')

if (!existsSync(join(releaseDir, config.unpacked))) {
  errors.push(`unpacked app not found: ${rel(join(releaseDir, config.unpacked))}`)
} else {
  const sharpDir = join(modulesDir, 'sharp')
  if (existsSync(join(sharpDir, 'package.json'))) ok.push(`${rel(sharpDir)}`)
  else errors.push(`missing ${rel(sharpDir)}/package.json`)

  for (const native of config.nativePackages) {
    const dir = join(modulesDir, ...native.dir.split('/'))
    if (!existsSync(join(dir, 'package.json'))) {
      errors.push(`missing native package ${rel(dir)}`)
      continue
    }
    const files = listFilesRecursive(dir)
    for (const pattern of native.files) {
      const found = files.find((f) => pattern.test(f))
      if (found) ok.push(`${rel(dir)} contains ${found}`)
      else errors.push(`${rel(dir)} has no file matching ${pattern}`)
    }
  }
}

if (skipDist) {
  console.log('verify-package: --skip-dist given, distributable check skipped.')
} else {
  for (const file of config.distributables) {
    const full = join(releaseDir, file)
    if (existsSync(full) && statSync(full).isFile() && statSync(full).size > 0) {
      ok.push(`release/${file} (${statSync(full).size} bytes)`)
    } else {
      errors.push(`missing distributable release/${file}`)
    }
  }
}

for (const line of ok) console.log(`  ok   ${line}`)
for (const line of errors) console.error(`  FAIL ${line}`)

if (errors.length > 0) {
  console.error(`verify-package: ${platform} package check failed (${errors.length} problem(s)).`)
  process.exit(1)
}
console.log(`verify-package: ${platform} package check passed.`)
