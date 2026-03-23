#!/usr/bin/env node
/**
 * TMDL Validation Script
 *
 * Finds all .tmdl files, parses them, runs naming convention linting,
 * and outputs GitHub Actions annotations for any issues.
 *
 * Usage:
 *   node scripts/validate-tmdl.mjs [directory]
 *
 * Exit codes:
 *   0 — all files valid
 *   1 — parse errors or lint errors found
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseTmdl } from '../site/js/tmdl-parser.js';
import { loadConfig, lintObjects } from './naming-conventions.mjs';

const rootDir = process.argv[2] || process.cwd();

/**
 * Recursively find all .tmdl files in a directory.
 */
function findTmdlFiles(dir) {
  const files = [];
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        files.push(...findTmdlFiles(fullPath));
      } else if (entry.isFile() && entry.name.endsWith('.tmdl')) {
        files.push(fullPath);
      }
    }
  } catch {
    // Skip inaccessible directories
  }
  return files;
}

/**
 * Format an issue as a GitHub Actions annotation.
 */
function formatAnnotation(level, file, line, message) {
  const relFile = relative(rootDir, file);
  return `::${level} file=${relFile},line=${line}::${message}`;
}

// Main
const tmdlFiles = findTmdlFiles(rootDir);

if (tmdlFiles.length === 0) {
  console.log('No .tmdl files found.');
  process.exit(0);
}

const config = loadConfig(rootDir);
let hasErrors = false;
let totalFiles = 0;
let totalErrors = 0;
let totalWarnings = 0;

for (const filePath of tmdlFiles) {
  totalFiles++;
  const relPath = relative(rootDir, filePath);
  const content = readFileSync(filePath, 'utf-8');
  const result = parseTmdl(content, relPath);

  // Parse errors
  for (const err of result.errors) {
    hasErrors = true;
    totalErrors++;
    console.log(formatAnnotation('error', filePath, err.line, err.message));
  }

  // Lint
  const lintIssues = lintObjects(result.objects, config, relPath);
  for (const issue of lintIssues) {
    if (issue.level === 'error') {
      hasErrors = true;
      totalErrors++;
    } else {
      totalWarnings++;
    }
    console.log(formatAnnotation(issue.level, filePath, issue.line, issue.message));
  }
}

// Summary
console.log('');
console.log(`Validated ${totalFiles} TMDL file(s): ${totalErrors} error(s), ${totalWarnings} warning(s)`);

process.exit(hasErrors ? 1 : 0);
