# Power BI Change Control Toolkit

## Project Overview

An internal GitHub Pages site for our team that provides tooling around **Power BI version control** using the new PBIP (Power BI Project) format and TMDL (Tabular Model Definition Language) files. The goal is to make reviewing, diffing, and deploying Power BI semantic model changes as natural as working with application code.

This is an internal team tool — not a commercial product. Think of it as a lightweight, self-hosted alternative to what consulting firms like Axis Group advise on, tailored to our workflows.

## Core Goals

1. **TMDL Diff Viewer** — A web-based UI (GitHub Pages) that renders meaningful, human-readable diffs of `.tmdl` files (measures, tables, columns, relationships, roles)
2. **CI/CD Helpers** — GitHub Actions workflows for validating, linting, and deploying Power BI semantic models from PBIP repos
3. **Change Control Documentation** — Guides and templates for the team on how to use PBIP + Git effectively

## Technology Stack

- **Frontend (GitHub Pages site):** Static site — HTML/CSS/JS. Use vanilla JS or a lightweight framework (e.g., Preact, Lit). No heavy frameworks unless justified.
- **CI/CD:** GitHub Actions (YAML workflows)
- **Diffing engine:** Parse TMDL files and produce structured diffs. Consider libraries like `diff`, `jsdiff`, or custom TMDL-aware parsing.
- **Styling:** Keep it clean and functional. The `Brand Colors.png` in the repo root contains team brand colors — reference it for palette decisions.

## Power BI File Format Reference

### PBIP Project Structure

When a `.pbix` file is saved as a Power BI Project (`.pbip`), it decomposes into text files:

```
MyReport.pbip                    # Project entry point
MyReport.Report/                 # Report definition (visuals, pages, layout)
MyReport.SemanticModel/          # Semantic model (data model definition)
    ├── .platform                # Fabric Git integration metadata
    ├── definition.pbism         # Core semantic model settings (REQUIRED)
    ├── diagramLayout.json       # Visual diagram layout (preview, non-editable)
    ├── model.bim                # TMSL format (legacy, mutually exclusive with /definition)
    ├── definition/              # TMDL format (replaces model.bim)
    │   ├── database.tmdl        # Database-level properties
    │   ├── tables/              # One .tmdl file per table
    │   │   ├── Sales.tmdl
    │   │   ├── Products.tmdl
    │   │   └── ...
    │   ├── relationships.tmdl   # All model relationships
    │   ├── roles/               # One .tmdl file per security role
    │   ├── perspectives/        # One .tmdl file per perspective
    │   ├── cultures/            # One .tmdl file per translation/culture
    │   └── expressions.tmdl     # Shared M expressions / parameters
    ├── .pbi/
    │   ├── localSettings.json   # User-local settings (GITIGNORE)
    │   ├── editorSettings.json  # Shared editor settings
    │   ├── cache.abf            # Local data cache (GITIGNORE)
    │   └── unappliedChanges.json # Pending Power Query changes
    ├── Copilot/                 # AI/Copilot configuration
    ├── DAXQueries/              # Saved DAX query view tabs (.dax files)
    └── TMDLScripts/             # Saved TMDL view script tabs (.tmdl files)
```

### What TMDL Files Look Like

TMDL is a human-readable, indentation-based language (not JSON/XML). Example table file:

```tmdl
table Sales
    measure 'Total Revenue' = SUM(Sales[Amount])
        formatString: $#,##0.00
        description: "Sum of all sales amounts"

    column Amount
        dataType: decimal
        sourceColumn: Amount

    column ProductID
        dataType: int64
        sourceColumn: ProductID
```

### Key Facts About TMDL

- **One file per object type**: Each table, role, perspective, and culture gets its own file — great for git diffs and merge conflict resolution
- **Indentation-based syntax**: Similar to YAML/Python — no braces or brackets
- **Replaces model.bim**: The `definition/` folder with TMDL files replaces the monolithic `model.bim` JSON file
- **Preview feature**: Must be enabled in Power BI Desktop under Options > Preview features > "Store semantic model using TMDL format"
- **One-way upgrade**: Converting from TMSL to TMDL is irreversible — back up first
- **VS Code extension**: Microsoft provides a [TMDL VS Code extension](https://marketplace.visualstudio.com/items?itemName=analysis-services.TMDL) for syntax highlighting

### Files to GITIGNORE

Always exclude from version control:
- `.pbi/localSettings.json` — user-specific settings
- `.pbi/cache.abf` — binary data cache (can be very large)
- Optionally: `.pbi/unappliedChanges.json` — pending Power Query changes that may not be ready for team consumption

## Feature Roadmap

### Phase 1: Foundation
- [ ] Initialize GitHub repo with Pages deployment
- [ ] Build a TMDL parser that understands the file format structure
- [ ] Create a side-by-side diff viewer for `.tmdl` files
- [ ] Provide a `.gitignore` template for PBIP projects
- [ ] Create a getting-started guide for the team

### Phase 2: CI/CD
- [ ] GitHub Actions workflow: validate TMDL syntax on PRs
- [ ] GitHub Actions workflow: generate a human-readable change summary as a PR comment
- [ ] GitHub Actions workflow: enforce naming conventions / best practices (linting)
- [ ] Optional: automated deployment to Fabric workspace via Fabric Git Integration

### Phase 3: Advanced
- [ ] Measure-level impact analysis (which reports use a changed measure?)
- [ ] Relationship graph visualization
- [ ] Historical change timeline for specific measures/tables
- [ ] Compare two branches visually on the GitHub Pages site

## Coding Conventions

- Keep it simple — this is a team utility, not a product
- Prefer readability over cleverness
- Use semantic HTML and accessible markup
- Write tests for the TMDL parser — correctness matters for diffs
- Comment non-obvious TMDL parsing logic (the format has edge cases)
- Use conventional commits: `feat:`, `fix:`, `docs:`, `ci:`

## Useful References

- [Microsoft Docs: PBIP Semantic Model Folder](https://learn.microsoft.com/en-us/power-bi/developer/projects/projects-dataset)
- [Microsoft Docs: PBIP Overview](https://learn.microsoft.com/en-us/power-bi/developer/projects/projects-overview)
- [Microsoft Docs: TMDL Overview](https://learn.microsoft.com/en-us/analysis-services/tmdl/tmdl-overview)
- [TMDL VS Code Extension](https://marketplace.visualstudio.com/items?itemName=analysis-services.TMDL)
- [Fabric Git Integration](https://learn.microsoft.com/en-us/fabric/cicd/git-integration/intro-to-git-integration)
- [Community Blog: Bringing Version Control to Power BI](https://community.fabric.microsoft.com/t5/Power-BI-Community-Blog/Bringing-Version-Control-to-Power-BI-A-Gentle-Introduction-to/ba-p/4859626)
- [Axis Group: TMDL Blog Post](https://www.axisgroup.com/data-industry-insights-blog/tmdl-the-power-bi-feature-youre-not-using-but-should-be)
