/**
 * TMDL Parser — single-pass, line-by-line state machine
 *
 * Parses TMDL (Tabular Model Definition Language) files into a structured AST.
 * Runs identically in browser (ES module import) and Node.js.
 *
 * TMDL is indentation-based, similar to YAML/Python:
 *   - Top-level objects: table, relationship, role, expression, perspective, database
 *   - Child objects: measure, column, partition, hierarchy, level, tablePermission,
 *     perspectiveTable, perspectiveMeasure, perspectiveColumn, annotation
 *   - Properties: key: value (colon-delimited scalars)
 *   - Expressions: key = value (equals-delimited, can be multiline or backtick-enclosed)
 *   - Boolean flags: isHidden, isKey, isPrivate, isActive, etc. (bare keywords)
 *   - Descriptions: /// comment blocks that accumulate
 *   - Ref declarations: ref table X, ref column Y
 */

// ─── AST Node Types ─── //

/**
 * @typedef {Object} TmdlObject
 * @property {string} type - Object type (table, measure, column, relationship, etc.)
 * @property {string} name - Object name (unquoted)
 * @property {Object<string, string>} properties - Scalar properties (key: value)
 * @property {Object<string, string>} expressions - Expression properties (key = value)
 * @property {string[]} flags - Boolean flags (isHidden, isKey, etc.)
 * @property {string[]} description - Lines from /// blocks
 * @property {TmdlObject[]} children - Nested child objects
 * @property {number} line - Source line number (1-based)
 * @property {string} [expressionValue] - Inline expression for measure/expression types
 */

/**
 * @typedef {Object} ParseResult
 * @property {TmdlObject[]} objects - Top-level parsed objects
 * @property {ParseError[]} errors - Non-fatal parse errors
 */

/**
 * @typedef {Object} ParseError
 * @property {number} line - Line number (1-based)
 * @property {string} message - Error description
 */

// Known object declaration keywords
const TOP_LEVEL_TYPES = new Set([
  'table', 'relationship', 'role', 'expression', 'perspective',
  'database', 'culture',
]);

const CHILD_TYPES = new Set([
  'measure', 'column', 'partition', 'hierarchy', 'level',
  'tablePermission', 'perspectiveTable', 'perspectiveMeasure',
  'perspectiveColumn', 'annotation', 'calculationGroup',
  'calculationItem', 'source',
]);

const ALL_TYPES = new Set([...TOP_LEVEL_TYPES, ...CHILD_TYPES]);

const BOOLEAN_FLAGS = new Set([
  'isHidden', 'isKey', 'isPrivate', 'isActive', 'isDefault',
  'isAvailableInMdx', 'isNameInferred', 'isDataTypeInferred',
  'isNullable', 'isUnique',
]);

/**
 * Unquote a TMDL name — removes surrounding single quotes and unescapes doubled quotes.
 * 'My Table' → My Table
 * 'Name with ''Quotes''' → Name with 'Quotes'
 */
export function unquoteName(raw) {
  if (!raw) return '';
  raw = raw.trim();
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    return raw.slice(1, -1).replace(/''/g, "'");
  }
  return raw;
}

/**
 * Measure the indentation level of a line.
 * Returns the number of leading whitespace characters (tabs count as 1).
 */
function indentLevel(line) {
  let count = 0;
  for (const ch of line) {
    if (ch === '\t') count++;
    else if (ch === ' ') count++;
    else break;
  }
  return count;
}

/**
 * Parse a TMDL object declaration line.
 * Examples:
 *   "table Sales"              → { type: 'table', name: 'Sales', rest: '' }
 *   "measure 'Total Rev' = X"  → { type: 'measure', name: 'Total Rev', rest: '= X' }
 *   "column Amount"            → { type: 'column', name: 'Amount', rest: '' }
 *   "ref table Sales"          → null (ref lines handled separately)
 */
function parseDeclaration(trimmed) {
  // Check for ref declarations — these are not object nodes
  if (trimmed.startsWith('ref ')) return null;

  for (const type of ALL_TYPES) {
    if (trimmed === type || trimmed.startsWith(type + ' ') || trimmed.startsWith(type + '\t')) {
      const afterType = trimmed.slice(type.length).trim();
      // Extract name — may be quoted or may have = for inline expression
      let name = '';
      let rest = '';
      if (afterType.startsWith("'")) {
        // Quoted name — find the matching close quote (accounting for escaped '')
        let i = 1;
        while (i < afterType.length) {
          if (afterType[i] === "'") {
            if (i + 1 < afterType.length && afterType[i + 1] === "'") {
              i += 2; // escaped quote
            } else {
              // End of quoted name
              name = afterType.slice(0, i + 1);
              rest = afterType.slice(i + 1).trim();
              break;
            }
          } else {
            i++;
          }
        }
        if (!name) {
          // Unterminated quote — take the whole thing
          name = afterType;
        }
      } else {
        // Unquoted name — take until = or end of line
        const eqIndex = afterType.indexOf('=');
        if (eqIndex > 0) {
          name = afterType.slice(0, eqIndex).trim();
          rest = afterType.slice(eqIndex).trim();
        } else {
          name = afterType;
        }
      }
      return { type, name: unquoteName(name), rest };
    }
  }
  return null;
}

/**
 * Parse a single TMDL file into an array of objects.
 *
 * @param {string} text - Raw TMDL file content
 * @param {string} [filename] - Optional filename for error messages
 * @returns {ParseResult}
 */
export function parseTmdl(text, filename) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const errors = [];
  const objects = [];

  // Stack of { object, indent } for nesting
  const stack = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const lineNum = i + 1;
    const trimmed = rawLine.trim();

    // Skip blank lines
    if (trimmed === '') {
      i++;
      continue;
    }

    const indent = indentLevel(rawLine);

    // ─── Description lines (/// comments) ─── //
    if (trimmed.startsWith('///')) {
      const descText = trimmed.slice(3).trim();
      // Attach to the current top-of-stack object
      const parent = stack.length > 0 ? stack[stack.length - 1].object : null;
      if (parent) {
        parent.description.push(descText);
      }
      i++;
      continue;
    }

    // ─── Ref declarations ─── //
    if (trimmed.startsWith('ref ')) {
      // ref lines are metadata hints — store them on the nearest parent
      const parent = stack.length > 0 ? stack[stack.length - 1].object : null;
      if (parent) {
        if (!parent.refs) parent.refs = [];
        parent.refs.push(trimmed);
      }
      i++;
      continue;
    }

    // ─── Try to parse as object declaration ─── //
    const decl = parseDeclaration(trimmed);
    if (decl) {
      // Pop stack to find the right parent based on indent
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }

      const obj = {
        type: decl.type,
        name: decl.name,
        properties: {},
        expressions: {},
        flags: [],
        description: [],
        children: [],
        line: lineNum,
      };

      // Handle inline expression (measure 'X' = SUM(...))
      let backtickHandled = false;
      if (decl.rest.startsWith('=')) {
        let exprValue = decl.rest.slice(1).trim();

        // Check for backtick-enclosed expression
        if (exprValue.startsWith('```')) {
          backtickHandled = true;
          exprValue = exprValue.slice(3);
          const exprLines = exprValue ? [exprValue] : [];
          i++;
          // Collect until closing ```
          while (i < lines.length) {
            const eLine = lines[i];
            const eTrimmed = eLine.trim();
            if (eTrimmed === '```' || eTrimmed.endsWith('```')) {
              const before = eTrimmed.endsWith('```') && eTrimmed !== '```'
                ? eTrimmed.slice(0, -3)
                : '';
              if (before) exprLines.push(before);
              i++;
              break;
            }
            exprLines.push(eLine.replace(/^\t\t/, ''));
            i++;
          }
          obj.expressionValue = exprLines.join('\n');
        } else if (exprValue) {
          // Single-line expression — but check if it continues on next lines
          // (multiline when next line is more indented and doesn't look like a property)
          const exprLines = [exprValue];
          const exprIndent = indent;
          while (i + 1 < lines.length) {
            const nextLine = lines[i + 1];
            const nextTrimmed = nextLine.trim();
            const nextIndent = indentLevel(nextLine);

            if (nextTrimmed === '') {
              i++;
              continue;
            }

            // If next line is more indented and isn't a property/flag/declaration/description
            if (nextIndent > exprIndent + 1 && !isPropertyOrFlagOrDecl(nextTrimmed)) {
              exprLines.push(nextTrimmed);
              i++;
            } else if (nextIndent > exprIndent && !nextTrimmed.includes(':') &&
                       !BOOLEAN_FLAGS.has(nextTrimmed) && !parseDeclaration(nextTrimmed) &&
                       !nextTrimmed.startsWith('///') && !nextTrimmed.startsWith('ref ')) {
              // Continuation of the expression
              exprLines.push(nextTrimmed);
              i++;
            } else {
              break;
            }
          }
          obj.expressionValue = exprLines.join('\n');
        } else {
          // = at end of line, expression continues on subsequent indented lines
          const exprLines = [];
          const exprIndent = indent;
          while (i + 1 < lines.length) {
            const nextLine = lines[i + 1];
            const nextTrimmed = nextLine.trim();
            const nextIndent = indentLevel(nextLine);

            if (nextTrimmed === '') {
              // blank line within expression — peek ahead to see if expression continues
              let peekIdx = i + 2;
              while (peekIdx < lines.length && lines[peekIdx].trim() === '') peekIdx++;
              if (peekIdx < lines.length) {
                const peekIndent = indentLevel(lines[peekIdx]);
                const peekTrimmed = lines[peekIdx].trim();
                if (peekIndent > exprIndent + 1 && !isPropertyOrFlagOrDecl(peekTrimmed)) {
                  exprLines.push('');
                  i++;
                  continue;
                }
              }
              break;
            }

            if (nextIndent > exprIndent + 1 && !isPropertyOrFlagOrDecl(nextTrimmed)) {
              exprLines.push(nextTrimmed);
              i++;
            } else if (nextIndent > exprIndent && !isPropertyOrFlagOrDecl(nextTrimmed)) {
              exprLines.push(nextTrimmed);
              i++;
            } else {
              break;
            }
          }
          obj.expressionValue = exprLines.join('\n');
        }
      }

      // Add to parent or top-level
      if (stack.length > 0) {
        stack[stack.length - 1].object.children.push(obj);
      } else {
        objects.push(obj);
      }

      stack.push({ object: obj, indent });
      // Backtick handling already advanced i past the closing ```.
      // All other cases (no expression, single-line, multiline while-loop)
      // leave i at the last consumed line and need i++ to advance past it.
      if (!backtickHandled) {
        i++;
      }
      continue;
    }

    // ─── Boolean flags ─── //
    if (BOOLEAN_FLAGS.has(trimmed)) {
      // Pop stack based on indent
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      if (stack.length > 0) {
        stack[stack.length - 1].object.flags.push(trimmed);
      }
      i++;
      continue;
    }

    // ─── Property or expression ─── //
    // Check for = (expression) before : (property) to handle "meta [....]" syntax
    const colonIdx = trimmed.indexOf(':');
    const eqIdx = trimmed.indexOf('=');

    if (eqIdx > 0 && (colonIdx < 0 || eqIdx < colonIdx)) {
      // Expression property
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();

      // Pop stack based on indent
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }

      // Handle meta syntax on expressions
      const metaIdx = value.indexOf(' meta ');
      let metaPart = '';
      if (metaIdx >= 0) {
        metaPart = value.slice(metaIdx);
        value = value.slice(0, metaIdx).trim();
      }

      if (stack.length > 0) {
        const parent = stack[stack.length - 1].object;
        const fullValue = metaPart ? value + metaPart : value;
        parent.expressions[key] = fullValue;
      }
      i++;
      continue;
    }

    if (colonIdx > 0) {
      // Scalar property
      const key = trimmed.slice(0, colonIdx).trim();
      const value = trimmed.slice(colonIdx + 1).trim();

      // Pop stack based on indent
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }

      if (stack.length > 0) {
        stack[stack.length - 1].object.properties[key] = value;
      }
      i++;
      continue;
    }

    // ─── Unrecognized line ─── //
    // Could be a continuation or unknown syntax — skip with a warning
    errors.push({
      line: lineNum,
      message: `Unrecognized syntax: "${trimmed.slice(0, 60)}${trimmed.length > 60 ? '...' : ''}"`,
    });
    i++;
  }

  return { objects, errors };
}

/**
 * Check if a trimmed line looks like a property, flag, or declaration
 * (used to determine where multiline expressions end).
 */
function isPropertyOrFlagOrDecl(trimmed) {
  if (!trimmed) return false;
  if (BOOLEAN_FLAGS.has(trimmed)) return true;
  if (trimmed.startsWith('///')) return true;
  if (trimmed.startsWith('ref ')) return true;
  if (parseDeclaration(trimmed)) return true;
  // Property with colon (but not inside a DAX expression)
  // Only match simple property patterns: word: value
  const match = trimmed.match(/^[a-zA-Z]\w*\s*:/);
  if (match) return true;
  return false;
}

/**
 * Parse a complete TMDL model from multiple file contents.
 *
 * @param {Object<string, string>} files - Map of filename → content
 * @returns {{ objects: TmdlObject[], errors: ParseError[], fileMap: Object<string, TmdlObject[]> }}
 */
export function parseTmdlModel(files) {
  const allObjects = [];
  const allErrors = [];
  const fileMap = {};

  for (const [filename, content] of Object.entries(files)) {
    const result = parseTmdl(content, filename);
    fileMap[filename] = result.objects;
    allObjects.push(...result.objects);
    allErrors.push(...result.errors.map(e => ({ ...e, file: filename })));
  }

  return { objects: allObjects, errors: allErrors, fileMap };
}

/**
 * Find all objects of a given type in the parsed results (deep search).
 */
export function findObjectsByType(objects, type) {
  const found = [];
  for (const obj of objects) {
    if (obj.type === type) found.push(obj);
    if (obj.children) found.push(...findObjectsByType(obj.children, type));
  }
  return found;
}

/**
 * Get a flat list of all objects (recursive), each annotated with its parent type/name.
 */
export function flattenObjects(objects, parentType, parentName) {
  const flat = [];
  for (const obj of objects) {
    flat.push({ ...obj, parentType, parentName });
    if (obj.children) {
      flat.push(...flattenObjects(obj.children, obj.type, obj.name));
    }
  }
  return flat;
}
