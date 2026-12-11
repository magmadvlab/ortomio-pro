#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const snapshot = JSON.parse(fs.readFileSync(
  path.join(root, 'docs/reports/M06_MIGRATION_SNAPSHOT_2026-12-11.json'), 'utf8',
))
const recorded = new Set(snapshot.remoteVersions)
const active = fs.readdirSync(path.join(root, 'supabase/migrations'))
  .filter(file => /^\d{14}_.+\.sql$/.test(file)).sort()
const versions = new Set()
const duplicates = []
for (const file of active) {
  const version = file.slice(0, 14)
  if (versions.has(version)) duplicates.push(file)
  versions.add(version)
}
const missing = snapshot.remoteVersions.filter(version => !versions.has(version))
const historical = active.filter(file => file.slice(0, 14) <= snapshot.checkpoint && !recorded.has(file.slice(0, 14)))
const subsequent = active.filter(file => file.slice(0, 14) > snapshot.checkpoint)
const matchesCheckpoint = duplicates.length === 0 && missing.length === 0 && historical.length === 0
const result = {
  scope: 'offline_migration_history',
  liveDatabaseChecked: false,
  checkpoint: snapshot.checkpoint,
  recordedVersions: recorded.size,
  activeFiles: active.length,
  duplicateFiles: duplicates,
  missingVersions: missing,
  unexpectedHistoricalFiles: historical,
  subsequentFiles: subsequent,
  matchesCheckpoint,
  safeToApply: matchesCheckpoint && subsequent.length === 0,
}
console.log(JSON.stringify(result, null, 2))
if (!matchesCheckpoint || (process.argv.includes('--require-safe') && !result.safeToApply)) process.exitCode = 1
