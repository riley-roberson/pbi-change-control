# Contributing to this PBIP Repository

## Prerequisites

- Power BI Desktop with PBIP/TMDL format enabled
- Git installed locally
- Access to this repository

## Workflow

1. **Pull latest main** before starting work
2. **Create a feature branch** with a descriptive name:
   - `feat/add-revenue-measures`
   - `fix/correct-date-relationship`
   - `refactor/rename-columns`
3. **Open the `.pbip` file** in Power BI Desktop
4. **Make your changes** (add measures, modify tables, etc.)
5. **Save** in Power BI Desktop — changes are written to individual TMDL files
6. **Review your changes** with `git diff` or the [TMDL Diff Viewer]
7. **Commit** using conventional commit messages:
   - `feat:` — new measures, tables, or relationships
   - `fix:` — corrections to DAX logic or model structure
   - `refactor:` — renaming, reorganizing without changing behavior
   - `docs:` — descriptions, annotations
8. **Push and open a Pull Request**
9. **Address review feedback** and merge when approved

## Naming Conventions

| Object Type | Convention | Example |
|-------------|-----------|---------|
| Tables | PascalCase | `Sales`, `ProductCategory` |
| Columns | PascalCase | `OrderDate`, `ProductID` |
| Measures | PascalCase (spaces OK) | `Total Revenue`, `OrderCount` |
| Roles | PascalCase | `SalesManager`, `Admin` |

## Best Practices

- **Add descriptions** to important measures — it helps the team understand the logic
- **Keep measures focused** — break complex logic into intermediate measures
- **Review before committing** — Power BI Desktop sometimes reformats files; check that only intentional changes are staged
- **Don't commit local settings** — the `.gitignore` handles this, but double-check

## Getting Help

- Check the CI/CD pipeline output for validation errors
- Use the TMDL Diff Viewer to understand complex changes
- Ask in the team channel if you're unsure about a change
