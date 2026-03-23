import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseTmdl } from '../../site/js/tmdl-parser.js';
import { diffObjects, computeStats, formatDiffAsMarkdown, formatDiffSummary } from '../../site/js/tmdl-differ.js';

// Tests for the PR summary generation logic (without git dependency)
describe('PR summary generation logic', () => {
  it('produces a meaningful summary for table changes', () => {
    const before = parseTmdl(`table Sales
\tlineageTag: abc

\tmeasure Revenue = SUM(Sales[Amount])
\t\tformatString: $#,##0

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount
`);
    const after = parseTmdl(`table Sales
\tlineageTag: abc

\tmeasure Revenue = SUM(Sales[Amount])
\t\tformatString: $#,##0.00

\tmeasure 'Order Count' = COUNTROWS(Sales)
\t\tformatString: #,##0

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount
`);
    const diffs = diffObjects(before.objects, after.objects);
    const stats = computeStats(diffs);
    const summary = formatDiffSummary(stats);
    const markdown = formatDiffAsMarkdown(diffs);

    assert.ok(summary.includes('added'));
    assert.ok(summary.includes('modified'));
    assert.ok(markdown.includes('Order Count'));
    assert.ok(markdown.includes('formatString'));
  });

  it('handles removed table', () => {
    const before = parseTmdl(`table Sales
\tlineageTag: abc
`);
    const after = parseTmdl('');

    const diffs = diffObjects(before.objects, after.objects);
    const stats = computeStats(diffs);
    assert.equal(stats.removed, 1);
  });

  it('handles added table', () => {
    const before = parseTmdl('');
    const after = parseTmdl(`table Products
\tlineageTag: prod-001

\tcolumn Name
\t\tdataType: string
\t\tsourceColumn: Name
`);
    const diffs = diffObjects(before.objects, after.objects);
    const stats = computeStats(diffs);
    assert.equal(stats.added, 1);
  });

  it('handles no changes', () => {
    const same = parseTmdl(`table Sales
\tlineageTag: abc
`);
    const diffs = diffObjects(same.objects, same.objects);
    const stats = computeStats(diffs);
    assert.equal(stats.added, 0);
    assert.equal(stats.removed, 0);
    assert.equal(stats.modified, 0);
    const summary = formatDiffSummary(stats);
    assert.equal(summary, 'No changes');
  });

  it('produces valid markdown for complex changes', () => {
    const before = parseTmdl(`table Sales
\tlineageTag: abc

\tmeasure Revenue = SUM(Sales[Amount])

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount

\tcolumn Region
\t\tdataType: string
\t\tsourceColumn: Region
`);
    const after = parseTmdl(`table Sales
\tlineageTag: abc

\tmeasure Revenue =
\t\tVAR x = SUM(Sales[Amount])
\t\tRETURN x * 1.1

\tcolumn Amount
\t\tdataType: int64
\t\tsourceColumn: Amount
`);
    const diffs = diffObjects(before.objects, after.objects);
    const md = formatDiffAsMarkdown(diffs);

    // Should contain markdown formatting
    assert.ok(md.includes('**'));
    assert.ok(md.includes('`'));
    // Should mention the changes
    assert.ok(md.includes('Revenue') || md.includes('measure'));
  });
});
