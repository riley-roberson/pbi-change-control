# Power BI Change Control Toolkit

Internal tooling for reviewing, diffing, and validating Power BI semantic model changes using PBIP (Power BI Project) format and TMDL (Tabular Model Definition Language).

## What's Included

- **TMDL Diff Viewer** — a web-based UI for semantic diffing of `.tmdl` files (measures, tables, columns, relationships)
- **CI/CD Workflows** — GitHub Actions for TMDL validation, linting, and automated PR change summaries
- **Guides** — getting started with PBIP + Git, workflow recommendations, CI/CD setup instructions
- **Templates** — `.gitignore`, `.gitattributes`, and linting config for PBIP repositories

## Quick Start

1. **View the site** — open `site/index.html` locally or visit the deployed GitHub Pages URL
2. **Try the diff viewer** — go to the Diff Viewer page and click "Load Sample" to see it in action
3. **Set up a PBIP repo** — follow the [Getting Started guide](site/guide/index.html) and copy files from `templates/`
4. **Add CI/CD** — copy workflow files from `.github/workflows/` and scripts from `scripts/`

## Development

```bash
# Run all tests
npm test

# Run parser tests only
npm run test:parser

# Validate TMDL files
npm run validate
```

Zero external dependencies. Requires Node.js >= 20 (for built-in test runner).

## Project Structure

```
site/               Static site (deploys to GitHub Pages as-is)
  css/              Design tokens, layout, diff, and guide styles
  js/               TMDL parser, differ, diff viewer UI, navigation
  diff/             Interactive diff viewer page
  guide/            Documentation pages
  samples/          Sample TMDL files for demo
scripts/            Node.js CLI scripts for GitHub Actions
  validate-tmdl.mjs
  generate-pr-summary.mjs
  naming-conventions.mjs
test/               Tests using Node.js built-in test runner
templates/          Starter files for PBIP repositories
.github/workflows/  GitHub Actions workflow definitions
```

## Technology

- Vanilla JS (ES modules), no build step
- CSS custom properties for design tokens
- Node.js built-in test runner (`node:test`)
- Zero external dependencies
