import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { diffObjects, myersDiff, computeStats, formatDiffAsMarkdown, formatDiffSummary } from '../../site/js/tmdl-differ.js';
import { parseTmdl } from '../../site/js/tmdl-parser.js';

// Helper to make objects for testing
function makeObj(type, name, props = {}, expr = undefined, flags = [], children = []) {
  return {
    type, name,
    properties: props,
    expressions: {},
    flags,
    description: [],
    children,
    line: 1,
    expressionValue: expr,
  };
}

// ─── diffObjects ─── //
describe('diffObjects — basic matching', () => {
  it('returns empty array for identical objects', () => {
    const objs = [makeObj('table', 'Sales', { lineageTag: 'abc' })];
    const diffs = diffObjects(objs, objs);
    assert.equal(diffs.length, 0);
  });

  it('detects an added object', () => {
    const old = [makeObj('table', 'Sales')];
    const now = [makeObj('table', 'Sales'), makeObj('table', 'Products')];
    const diffs = diffObjects(old, now);
    assert.equal(diffs.length, 1);
    assert.equal(diffs[0].status, 'added');
    assert.equal(diffs[0].name, 'Products');
  });

  it('detects a removed object', () => {
    const old = [makeObj('table', 'Sales'), makeObj('table', 'Products')];
    const now = [makeObj('table', 'Sales')];
    const diffs = diffObjects(old, now);
    assert.equal(diffs.length, 1);
    assert.equal(diffs[0].status, 'removed');
    assert.equal(diffs[0].name, 'Products');
  });

  it('detects a modified object', () => {
    const old = [makeObj('table', 'Sales', { lineageTag: 'abc' })];
    const now = [makeObj('table', 'Sales', { lineageTag: 'xyz' })];
    const diffs = diffObjects(old, now);
    assert.equal(diffs.length, 1);
    assert.equal(diffs[0].status, 'modified');
    assert.equal(diffs[0].propertyChanges.length, 1);
  });

  it('handles multiple changes at once', () => {
    const old = [makeObj('table', 'A'), makeObj('table', 'B'), makeObj('table', 'C')];
    const now = [makeObj('table', 'B', { x: '1' }), makeObj('table', 'D')];
    const diffs = diffObjects(old, now);
    const statuses = diffs.map(d => `${d.status}:${d.name}`).sort();
    assert.deepEqual(statuses, ['added:D', 'modified:B', 'removed:A', 'removed:C']);
  });
});

describe('diffObjects — property changes', () => {
  it('detects added property', () => {
    const old = [makeObj('table', 'T', {})];
    const now = [makeObj('table', 'T', { lineageTag: 'abc' })];
    const diffs = diffObjects(old, now);
    assert.equal(diffs[0].propertyChanges[0].status, 'added');
    assert.equal(diffs[0].propertyChanges[0].key, 'lineageTag');
  });

  it('detects removed property', () => {
    const old = [makeObj('table', 'T', { lineageTag: 'abc' })];
    const now = [makeObj('table', 'T', {})];
    const diffs = diffObjects(old, now);
    assert.equal(diffs[0].propertyChanges[0].status, 'removed');
  });

  it('detects modified property', () => {
    const old = [makeObj('table', 'T', { formatString: '$#,##0' })];
    const now = [makeObj('table', 'T', { formatString: '0.0%' })];
    const diffs = diffObjects(old, now);
    assert.equal(diffs[0].propertyChanges[0].status, 'modified');
    assert.equal(diffs[0].propertyChanges[0].oldValue, '$#,##0');
    assert.equal(diffs[0].propertyChanges[0].newValue, '0.0%');
  });
});

describe('diffObjects — expression changes', () => {
  it('detects changed single-line expression', () => {
    const old = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])')];
    const now = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Revenue])')];
    const diffs = diffObjects(old, now);
    assert.ok(diffs[0].expressionDiff);
    assert.ok(diffs[0].expressionDiff.lines.length > 0);
  });

  it('returns null diff for identical expressions', () => {
    const old = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])')];
    const now = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])')];
    const diffs = diffObjects(old, now);
    assert.equal(diffs.length, 0); // no changes
  });

  it('detects added expression', () => {
    const old = [makeObj('measure', 'Rev', {}, undefined)];
    const now = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])')];
    const diffs = diffObjects(old, now);
    assert.ok(diffs[0].expressionDiff);
  });

  it('detects removed expression', () => {
    const old = [makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])')];
    const now = [makeObj('measure', 'Rev', {}, undefined)];
    const diffs = diffObjects(old, now);
    assert.ok(diffs[0].expressionDiff);
  });
});

describe('diffObjects — flag changes', () => {
  it('detects added flag', () => {
    const old = [makeObj('column', 'C', {}, undefined, [])];
    const now = [makeObj('column', 'C', {}, undefined, ['isHidden'])];
    const diffs = diffObjects(old, now);
    assert.ok(diffs[0].flagChanges.includes('+isHidden'));
  });

  it('detects removed flag', () => {
    const old = [makeObj('column', 'C', {}, undefined, ['isHidden', 'isKey'])];
    const now = [makeObj('column', 'C', {}, undefined, ['isKey'])];
    const diffs = diffObjects(old, now);
    assert.ok(diffs[0].flagChanges.includes('-isHidden'));
  });
});

describe('diffObjects — child diffs', () => {
  it('detects added child measure', () => {
    const oldTable = makeObj('table', 'Sales', {}, undefined, [], [
      makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])'),
    ]);
    const newTable = makeObj('table', 'Sales', {}, undefined, [], [
      makeObj('measure', 'Rev', {}, 'SUM(Sales[Amount])'),
      makeObj('measure', 'Count', {}, 'COUNTROWS(Sales)'),
    ]);
    const diffs = diffObjects([oldTable], [newTable]);
    assert.equal(diffs.length, 1);
    assert.equal(diffs[0].status, 'modified');
    assert.equal(diffs[0].childDiffs.length, 1);
    assert.equal(diffs[0].childDiffs[0].status, 'added');
    assert.equal(diffs[0].childDiffs[0].name, 'Count');
  });

  it('detects removed child column', () => {
    const oldTable = makeObj('table', 'Sales', {}, undefined, [], [
      makeObj('column', 'A'),
      makeObj('column', 'B'),
    ]);
    const newTable = makeObj('table', 'Sales', {}, undefined, [], [
      makeObj('column', 'A'),
    ]);
    const diffs = diffObjects([oldTable], [newTable]);
    assert.equal(diffs[0].childDiffs.length, 1);
    assert.equal(diffs[0].childDiffs[0].status, 'removed');
    assert.equal(diffs[0].childDiffs[0].name, 'B');
  });
});

// ─── Myers Diff ─── //
describe('myersDiff', () => {
  it('handles identical arrays', () => {
    const result = myersDiff(['a', 'b', 'c'], ['a', 'b', 'c']);
    assert.ok(result.every(r => r.type === 'context'));
  });

  it('handles insertion', () => {
    const result = myersDiff(['a', 'c'], ['a', 'b', 'c']);
    const added = result.filter(r => r.type === 'added');
    assert.equal(added.length, 1);
    assert.equal(added[0].text, 'b');
  });

  it('handles deletion', () => {
    const result = myersDiff(['a', 'b', 'c'], ['a', 'c']);
    const removed = result.filter(r => r.type === 'removed');
    assert.equal(removed.length, 1);
    assert.equal(removed[0].text, 'b');
  });

  it('handles replacement', () => {
    const result = myersDiff(['a', 'b'], ['a', 'c']);
    const removed = result.filter(r => r.type === 'removed');
    const added = result.filter(r => r.type === 'added');
    assert.equal(removed.length, 1);
    assert.equal(added.length, 1);
  });

  it('handles empty arrays', () => {
    assert.deepEqual(myersDiff([], []), []);
  });

  it('handles all added', () => {
    const result = myersDiff([], ['a', 'b']);
    assert.equal(result.length, 2);
    assert.ok(result.every(r => r.type === 'added'));
  });

  it('handles all removed', () => {
    const result = myersDiff(['a', 'b'], []);
    assert.equal(result.length, 2);
    assert.ok(result.every(r => r.type === 'removed'));
  });
});

// ─── Integration with parser ─── //
describe('diffObjects — parsed TMDL integration', () => {
  it('diffs two parsed table files', () => {
    const before = parseTmdl(`table Sales
\tlineageTag: abc-123

\tmeasure 'Total Revenue' = SUM(Sales[Amount])
\t\tformatString: $#,##0.00

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount
`);
    const after = parseTmdl(`table Sales
\tlineageTag: abc-123

\tmeasure 'Total Revenue' = SUM(Sales[Revenue])
\t\tformatString: $#,##0.00
\t\tdescription: "Updated measure"

\tmeasure 'Order Count' = COUNTROWS(Sales)
\t\tformatString: #,##0

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount
`);
    const diffs = diffObjects(before.objects, after.objects);
    assert.equal(diffs.length, 1); // table Sales modified
    assert.equal(diffs[0].status, 'modified');
    // Should have child diffs: measure modified + measure added
    const childStatuses = diffs[0].childDiffs.map(d => d.status);
    assert.ok(childStatuses.includes('modified')); // Total Revenue changed
    assert.ok(childStatuses.includes('added')); // Order Count added
  });
});

// ─── computeStats ─── //
describe('computeStats', () => {
  it('counts by status', () => {
    const diffs = [
      { status: 'added', childDiffs: [] },
      { status: 'removed', childDiffs: [] },
      { status: 'modified', childDiffs: [
        { status: 'added', childDiffs: [] },
      ]},
    ];
    const stats = computeStats(diffs);
    assert.equal(stats.added, 2);  // 1 top-level + 1 child
    assert.equal(stats.removed, 1);
    assert.equal(stats.modified, 1);
  });
});

// ─── formatDiffSummary ─── //
describe('formatDiffSummary', () => {
  it('formats summary with all change types', () => {
    const summary = formatDiffSummary({ added: 2, modified: 1, removed: 3, unchanged: 0 });
    assert.ok(summary.includes('2 added'));
    assert.ok(summary.includes('1 modified'));
    assert.ok(summary.includes('3 removed'));
  });

  it('returns "No changes" for empty stats', () => {
    assert.equal(formatDiffSummary({ added: 0, modified: 0, removed: 0, unchanged: 5 }), 'No changes');
  });
});

// ─── formatDiffAsMarkdown ─── //
describe('formatDiffAsMarkdown', () => {
  it('returns no-changes message for empty array', () => {
    const md = formatDiffAsMarkdown([]);
    assert.ok(md.includes('No changes'));
  });

  it('formats added object', () => {
    const diffs = [{
      status: 'added',
      type: 'measure',
      name: 'Count',
      propertyChanges: [],
      expressionDiff: null,
      flagChanges: [],
      childDiffs: [],
    }];
    const md = formatDiffAsMarkdown(diffs);
    assert.ok(md.includes('+ **measure**'));
    assert.ok(md.includes('`Count`'));
  });

  it('formats property changes', () => {
    const diffs = [{
      status: 'modified',
      type: 'column',
      name: 'Amount',
      propertyChanges: [
        { key: 'dataType', status: 'modified', oldValue: 'decimal', newValue: 'int64' },
      ],
      expressionDiff: null,
      flagChanges: [],
      childDiffs: [],
    }];
    const md = formatDiffAsMarkdown(diffs);
    assert.ok(md.includes('`decimal`'));
    assert.ok(md.includes('`int64`'));
  });
});
