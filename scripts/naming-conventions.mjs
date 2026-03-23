/**
 * Naming convention linter for TMDL objects.
 * Configurable via .tmdl-lint.json.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @typedef {Object} NamingConfig
 * @property {Object<string, string>} naming - Object type → case convention
 * @property {Object<string, any>} rules - Additional linting rules
 */

const DEFAULT_CONFIG = {
  naming: {
    table: 'PascalCase',
    column: 'PascalCase',
    measure: 'PascalCase',
    role: 'PascalCase',
  },
  rules: {
    'require-measure-descriptions': false,
    'require-column-descriptions': false,
    'max-measure-length': 500,
  },
};

/**
 * Load linting config from .tmdl-lint.json, falling back to defaults.
 * @param {string} rootDir
 * @returns {NamingConfig}
 */
export function loadConfig(rootDir) {
  const configPath = join(rootDir, '.tmdl-lint.json');
  if (existsSync(configPath)) {
    try {
      const raw = readFileSync(configPath, 'utf-8');
      const userConfig = JSON.parse(raw);
      return {
        naming: { ...DEFAULT_CONFIG.naming, ...userConfig.naming },
        rules: { ...DEFAULT_CONFIG.rules, ...userConfig.rules },
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  }
  return DEFAULT_CONFIG;
}

/**
 * Check if a name matches the expected convention.
 * @param {string} name
 * @param {string} convention - 'PascalCase', 'camelCase', 'snake_case', 'any'
 * @returns {{ valid: boolean, message?: string }}
 */
export function checkNaming(name, convention) {
  if (!name || convention === 'any') return { valid: true };

  // Names with spaces or special chars are always quoted — skip convention check
  if (name.includes(' ') || name.includes("'") || name.includes('(')) {
    return { valid: true };
  }

  switch (convention) {
    case 'PascalCase':
      if (/^[A-Z][a-zA-Z0-9]*$/.test(name)) return { valid: true };
      return { valid: false, message: `"${name}" should be PascalCase` };

    case 'camelCase':
      if (/^[a-z][a-zA-Z0-9]*$/.test(name)) return { valid: true };
      return { valid: false, message: `"${name}" should be camelCase` };

    case 'snake_case':
      if (/^[a-z][a-z0-9_]*$/.test(name)) return { valid: true };
      return { valid: false, message: `"${name}" should be snake_case` };

    default:
      return { valid: true };
  }
}

/**
 * Lint a parsed TMDL object tree against configuration.
 * @param {import('../site/js/tmdl-parser.js').TmdlObject[]} objects
 * @param {NamingConfig} config
 * @param {string} [file]
 * @returns {{ level: 'warning'|'error', message: string, line: number, file?: string }[]}
 */
export function lintObjects(objects, config, file) {
  const issues = [];

  for (const obj of objects) {
    // Check naming convention
    const convention = config.naming[obj.type];
    if (convention) {
      const result = checkNaming(obj.name, convention);
      if (!result.valid) {
        issues.push({
          level: 'warning',
          message: result.message,
          line: obj.line,
          file,
        });
      }
    }

    // Check rules for measures
    if (obj.type === 'measure') {
      if (config.rules['require-measure-descriptions']) {
        if (obj.description.length === 0 && !obj.properties.description) {
          issues.push({
            level: 'warning',
            message: `Measure "${obj.name}" is missing a description`,
            line: obj.line,
            file,
          });
        }
      }
      if (config.rules['max-measure-length'] && obj.expressionValue) {
        if (obj.expressionValue.length > config.rules['max-measure-length']) {
          issues.push({
            level: 'warning',
            message: `Measure "${obj.name}" expression exceeds ${config.rules['max-measure-length']} characters`,
            line: obj.line,
            file,
          });
        }
      }
    }

    // Check rules for columns
    if (obj.type === 'column' && config.rules['require-column-descriptions']) {
      if (obj.description.length === 0 && !obj.properties.description) {
        issues.push({
          level: 'warning',
          message: `Column "${obj.name}" is missing a description`,
          line: obj.line,
          file,
        });
      }
    }

    // Recurse into children
    if (obj.children) {
      issues.push(...lintObjects(obj.children, config, file));
    }
  }

  return issues;
}
