/**
 * TMDL Semantic Differ
 *
 * Compares two parsed TMDL ASTs and produces structured, human-readable diffs.
 * Objects are matched by (type, name) tuple, not by position.
 * Properties are compared individually.
 * Expressions get line-level diffs using the Myers algorithm.
 */

/**
 * @typedef {Object} ObjectDiff
 * @property {'added'|'removed'|'modified'} status
 * @property {string} type - Object type (table, measure, column, etc.)
 * @property {string} name - Object name
 * @property {PropertyDiff[]} propertyChanges - Changed properties
 * @property {ExpressionDiff|null} expressionDiff - Expression diff (if applicable)
 * @property {string[]} flagChanges - Changed flags
 * @property {ObjectDiff[]} childDiffs - Diffs of child objects
 * @property {import('./tmdl-parser.js').TmdlObject} [oldObj] - Original object
 * @property {import('./tmdl-parser.js').TmdlObject} [newObj] - New object
 */

/**
 * @typedef {Object} PropertyDiff
 * @property {string} key
 * @property {'added'|'removed'|'modified'} status
 * @property {string} [oldValue]
 * @property {string} [newValue]
 */

/**
 * @typedef {Object} ExpressionDiff
 * @property {string} oldExpr
 * @property {string} newExpr
 * @property {LineDiff[]} lines - Line-level diff
 */

/**
 * @typedef {Object} LineDiff
 * @property {'context'|'added'|'removed'} type
 * @property {string} text
 */

/**
 * @typedef {Object} DiffStats
 * @property {number} added
 * @property {number} removed
 * @property {number} modified
 * @property {number} unchanged
 */

/**
 * Compare two arrays of TMDL objects and produce structured diffs.
 *
 * @param {import('./tmdl-parser.js').TmdlObject[]} oldObjects
 * @param {import('./tmdl-parser.js').TmdlObject[]} newObjects
 * @returns {ObjectDiff[]}
 */
export function diffObjects(oldObjects, newObjects) {
  const diffs = [];
  const oldMap = buildObjectMap(oldObjects);
  const newMap = buildObjectMap(newObjects);

  // Find removed and modified
  for (const [key, oldObj] of oldMap) {
    const newObj = newMap.get(key);
    if (!newObj) {
      diffs.push({
        status: 'removed',
        type: oldObj.type,
        name: oldObj.name,
        propertyChanges: [],
        expressionDiff: null,
        flagChanges: [],
        childDiffs: [],
        oldObj,
      });
    } else {
      const diff = diffSingleObject(oldObj, newObj);
      if (diff) diffs.push(diff);
    }
  }

  // Find added
  for (const [key, newObj] of newMap) {
    if (!oldMap.has(key)) {
      diffs.push({
        status: 'added',
        type: newObj.type,
        name: newObj.name,
        propertyChanges: [],
        expressionDiff: null,
        flagChanges: [],
        childDiffs: [],
        newObj,
      });
    }
  }

  return diffs;
}

/**
 * Build a Map keyed by "(type):(name)" for fast lookup.
 */
function buildObjectMap(objects) {
  const map = new Map();
  for (const obj of objects) {
    map.set(`${obj.type}:${obj.name}`, obj);
  }
  return map;
}

/**
 * Compare two individual objects of the same (type, name).
 * Returns null if they are identical.
 */
function diffSingleObject(oldObj, newObj) {
  const propertyChanges = diffProperties(oldObj.properties, newObj.properties);
  const expressionDiff = diffExpression(oldObj.expressionValue, newObj.expressionValue);
  const flagChanges = diffFlags(oldObj.flags || [], newObj.flags || []);
  const childDiffs = diffObjects(oldObj.children || [], newObj.children || []);

  if (propertyChanges.length === 0 && !expressionDiff &&
      flagChanges.length === 0 && childDiffs.length === 0) {
    return null; // Identical
  }

  return {
    status: 'modified',
    type: oldObj.type,
    name: oldObj.name,
    propertyChanges,
    expressionDiff,
    flagChanges,
    childDiffs,
    oldObj,
    newObj,
  };
}

/**
 * Compare two property objects (key-value maps).
 * @returns {PropertyDiff[]}
 */
function diffProperties(oldProps, newProps) {
  const changes = [];
  const allKeys = new Set([...Object.keys(oldProps || {}), ...Object.keys(newProps || {})]);

  for (const key of allKeys) {
    const oldVal = oldProps?.[key];
    const newVal = newProps?.[key];

    if (oldVal === undefined) {
      changes.push({ key, status: 'added', newValue: newVal });
    } else if (newVal === undefined) {
      changes.push({ key, status: 'removed', oldValue: oldVal });
    } else if (oldVal !== newVal) {
      changes.push({ key, status: 'modified', oldValue: oldVal, newValue: newVal });
    }
  }

  return changes;
}

/**
 * Compare two expression strings.
 * Returns null if they are identical or both absent.
 */
function diffExpression(oldExpr, newExpr) {
  if (!oldExpr && !newExpr) return null;
  if (oldExpr === newExpr) return null;

  const oldLines = (oldExpr || '').split('\n');
  const newLines = (newExpr || '').split('\n');
  const lines = myersDiff(oldLines, newLines);

  return {
    oldExpr: oldExpr || '',
    newExpr: newExpr || '',
    lines,
  };
}

/**
 * Compare two flag arrays.
 * Returns descriptions of changes (e.g., "+isHidden", "-isKey").
 */
function diffFlags(oldFlags, newFlags) {
  const changes = [];
  const oldSet = new Set(oldFlags);
  const newSet = new Set(newFlags);

  for (const flag of newSet) {
    if (!oldSet.has(flag)) changes.push(`+${flag}`);
  }
  for (const flag of oldSet) {
    if (!newSet.has(flag)) changes.push(`-${flag}`);
  }

  return changes;
}

// ─── Myers Diff Algorithm ─── //

/**
 * Compute a line-level diff using the Myers diff algorithm.
 * Produces an array of LineDiff entries (context, added, removed).
 *
 * @param {string[]} a - Old lines
 * @param {string[]} b - New lines
 * @returns {LineDiff[]}
 */
export function myersDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const max = n + m;

  if (max === 0) return [];

  // For very large inputs, fall back to simple comparison
  if (max > 2000) return simpleDiff(a, b);

  const v = new Array(2 * max + 1);
  v[max + 1] = 0;

  const trace = [];

  outer:
  for (let d = 0; d <= max; d++) {
    const vCopy = v.slice();
    trace.push(vCopy);

    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && v[k - 1 + max] < v[k + 1 + max])) {
        x = v[k + 1 + max]; // move down
      } else {
        x = v[k - 1 + max] + 1; // move right
      }

      let y = x - k;

      // Follow diagonal (matching lines)
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }

      v[k + max] = x;

      if (x >= n && y >= m) break outer;
    }
  }

  // Backtrack to build the edit script
  const edits = [];
  let x = n;
  let y = m;

  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d];
    const k = x - y;

    let prevK;
    if (k === -d || (k !== d && vd[k - 1 + max] < vd[k + 1 + max])) {
      prevK = k + 1;
    } else {
      prevK = k - 1;
    }

    const prevX = vd[prevK + max];
    const prevY = prevX - prevK;

    // Diagonal moves (matching lines)
    while (x > prevX && y > prevY) {
      x--;
      y--;
      edits.unshift({ type: 'context', text: a[x] });
    }

    if (d > 0) {
      if (x === prevX) {
        // Insert (move down)
        y--;
        edits.unshift({ type: 'added', text: b[y] });
      } else {
        // Delete (move right)
        x--;
        edits.unshift({ type: 'removed', text: a[x] });
      }
    }
  }

  return edits;
}

/**
 * Simple fallback diff for very large inputs.
 */
function simpleDiff(a, b) {
  const result = [];
  const bSet = new Set(b);
  const aSet = new Set(a);

  for (const line of a) {
    if (!bSet.has(line)) {
      result.push({ type: 'removed', text: line });
    }
  }
  for (const line of b) {
    if (!aSet.has(line)) {
      result.push({ type: 'added', text: line });
    } else {
      result.push({ type: 'context', text: line });
    }
  }
  return result;
}

// ─── Statistics ─── //

/**
 * Aggregate diff statistics from an array of ObjectDiffs.
 * @param {ObjectDiff[]} diffs
 * @returns {DiffStats}
 */
export function computeStats(diffs) {
  const stats = { added: 0, removed: 0, modified: 0, unchanged: 0 };
  for (const diff of diffs) {
    stats[diff.status]++;
    if (diff.childDiffs) {
      const childStats = computeStats(diff.childDiffs);
      stats.added += childStats.added;
      stats.removed += childStats.removed;
      stats.modified += childStats.modified;
    }
  }
  return stats;
}

// ─── Markdown Formatting ─── //

/**
 * Format an array of ObjectDiffs as a Markdown string.
 * @param {ObjectDiff[]} diffs
 * @param {number} [depth=0]
 * @returns {string}
 */
export function formatDiffAsMarkdown(diffs, depth = 0) {
  if (diffs.length === 0) return 'No changes detected.\n';

  const indent = '  '.repeat(depth);
  const lines = [];

  for (const diff of diffs) {
    const icon = diff.status === 'added' ? '+' :
                 diff.status === 'removed' ? '-' : '~';
    lines.push(`${indent}- ${icon} **${diff.type}** \`${diff.name}\``);

    // Property changes
    for (const pc of diff.propertyChanges) {
      if (pc.status === 'added') {
        lines.push(`${indent}  - + \`${pc.key}\`: \`${pc.newValue}\``);
      } else if (pc.status === 'removed') {
        lines.push(`${indent}  - - \`${pc.key}\`: ~~\`${pc.oldValue}\`~~`);
      } else {
        lines.push(`${indent}  - ~ \`${pc.key}\`: \`${pc.oldValue}\` → \`${pc.newValue}\``);
      }
    }

    // Flag changes
    for (const fc of diff.flagChanges) {
      lines.push(`${indent}  - ${fc}`);
    }

    // Expression diff
    if (diff.expressionDiff) {
      lines.push(`${indent}  - Expression changed:`);
      lines.push(`${indent}    \`\`\``);
      for (const line of diff.expressionDiff.lines) {
        const prefix = line.type === 'added' ? '+' :
                       line.type === 'removed' ? '-' : ' ';
        lines.push(`${indent}    ${prefix} ${line.text}`);
      }
      lines.push(`${indent}    \`\`\``);
    }

    // Child diffs (recursive)
    if (diff.childDiffs && diff.childDiffs.length > 0) {
      lines.push(formatDiffAsMarkdown(diff.childDiffs, depth + 1));
    }
  }

  return lines.join('\n');
}

/**
 * Generate a one-line summary of changes.
 * @param {DiffStats} stats
 * @returns {string}
 */
export function formatDiffSummary(stats) {
  const parts = [];
  if (stats.added > 0)    parts.push(`${stats.added} added`);
  if (stats.modified > 0) parts.push(`${stats.modified} modified`);
  if (stats.removed > 0)  parts.push(`${stats.removed} removed`);
  return parts.length > 0 ? parts.join(', ') : 'No changes';
}
