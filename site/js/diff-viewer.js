/**
 * Diff Viewer — interactive UI for comparing TMDL files
 */
import { parseTmdl } from './tmdl-parser.js';
import { diffObjects, computeStats, formatDiffAsMarkdown, formatDiffSummary } from './tmdl-differ.js';
import { initFileHandler } from './file-handler.js';

const beforeEl = document.getElementById('input-before');
const afterEl = document.getElementById('input-after');
const resultsEl = document.getElementById('diff-results');
const errorsEl = document.getElementById('diff-errors');
const compareBtn = document.getElementById('btn-compare');
const copyMdBtn = document.getElementById('btn-copy-md');

let lastMarkdown = '';

// Initialize file handling
initFileHandler(beforeEl, afterEl);

// Compare button
compareBtn.addEventListener('click', runComparison);

// Copy Markdown button
copyMdBtn.addEventListener('click', async () => {
  if (lastMarkdown) {
    try {
      await navigator.clipboard.writeText(lastMarkdown);
      copyMdBtn.textContent = 'Copied!';
      setTimeout(() => { copyMdBtn.textContent = 'Copy Summary as Markdown'; }, 2000);
    } catch {
      // Fallback for non-HTTPS
      const ta = document.createElement('textarea');
      ta.value = lastMarkdown;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      copyMdBtn.textContent = 'Copied!';
      setTimeout(() => { copyMdBtn.textContent = 'Copy Summary as Markdown'; }, 2000);
    }
  }
});

// Keyboard shortcut: Ctrl+Enter to compare
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    runComparison();
  }
});

function runComparison() {
  const beforeText = beforeEl.value;
  const afterText = afterEl.value;

  errorsEl.hidden = true;
  resultsEl.hidden = true;
  copyMdBtn.disabled = true;
  lastMarkdown = '';

  if (!beforeText.trim() && !afterText.trim()) {
    showError('Please enter TMDL content in both panels (or click "Load Sample").');
    return;
  }

  // Parse both
  const beforeResult = parseTmdl(beforeText, 'before');
  const afterResult = parseTmdl(afterText, 'after');

  // Show parse errors if any
  const allErrors = [
    ...beforeResult.errors.map(e => `Before line ${e.line}: ${e.message}`),
    ...afterResult.errors.map(e => `After line ${e.line}: ${e.message}`),
  ];
  if (allErrors.length > 0) {
    showError('Parse warnings:\n' + allErrors.join('\n'));
  }

  // Diff
  const diffs = diffObjects(beforeResult.objects, afterResult.objects);
  const stats = computeStats(diffs);

  // Build Markdown
  lastMarkdown = `## TMDL Change Summary\n\n${formatDiffSummary(stats)}\n\n${formatDiffAsMarkdown(diffs)}`;
  copyMdBtn.disabled = false;

  // Render
  renderResults(diffs, stats);
}

function showError(message) {
  errorsEl.textContent = message;
  errorsEl.hidden = false;
}

function renderResults(diffs, stats) {
  resultsEl.innerHTML = '';
  resultsEl.hidden = false;

  // Summary banner
  const summary = document.createElement('div');
  summary.className = 'diff-summary';

  if (stats.added === 0 && stats.removed === 0 && stats.modified === 0) {
    summary.innerHTML = '<span class="diff-summary__no-changes">No changes detected</span>';
  } else {
    summary.innerHTML = `
      ${statBadge(stats.added, 'added', 'Added')}
      ${statBadge(stats.modified, 'modified', 'Modified')}
      ${statBadge(stats.removed, 'removed', 'Removed')}
    `;
  }
  resultsEl.appendChild(summary);

  if (diffs.length === 0) return;

  // Group diffs by object type
  const groups = groupByType(diffs);

  for (const [type, typeDiffs] of Object.entries(groups)) {
    const group = document.createElement('div');
    group.className = 'diff-group';

    const header = document.createElement('div');
    header.className = 'diff-group__header';
    header.innerHTML = `<span class="diff-group__toggle">&#9660;</span>
      <strong>${capitalize(type)}s</strong>
      <span style="color: var(--color-text-muted); font-size: var(--font-size-xs);">(${typeDiffs.length})</span>`;
    header.addEventListener('click', () => group.classList.toggle('collapsed'));
    group.appendChild(header);

    const body = document.createElement('div');
    body.className = 'diff-group__body';

    for (const diff of typeDiffs) {
      body.appendChild(renderObjectDiff(diff));
    }

    group.appendChild(body);
    resultsEl.appendChild(group);
  }
}

function statBadge(count, type, label) {
  if (count === 0) return '';
  return `<div class="diff-summary__stat">
    <span class="diff-summary__count diff-summary__count--${type}">${count}</span>
    <span class="diff-summary__label">${label}</span>
  </div>`;
}

function groupByType(diffs) {
  const groups = {};
  for (const diff of diffs) {
    if (!groups[diff.type]) groups[diff.type] = [];
    groups[diff.type].push(diff);
  }
  return groups;
}

function renderObjectDiff(diff) {
  const el = document.createElement('div');
  el.className = 'diff-object';

  // Header
  const header = document.createElement('div');
  header.className = 'diff-object__header';
  header.innerHTML = `
    <span class="badge badge--${diff.status}">${diff.status}</span>
    <span class="diff-object__name">${escapeHtml(diff.name)}</span>
    <span class="diff-object__type">${diff.type}</span>
  `;
  el.appendChild(header);

  // Property changes
  if (diff.propertyChanges && diff.propertyChanges.length > 0) {
    const props = document.createElement('div');
    props.className = 'diff-props';
    for (const pc of diff.propertyChanges) {
      const prop = document.createElement('div');
      prop.className = `diff-prop diff-prop--${pc.status}`;
      if (pc.status === 'added') {
        prop.innerHTML = `<span class="diff-prop__key">${escapeHtml(pc.key)}</span>
          <span class="diff-prop__new">${escapeHtml(pc.newValue)}</span>`;
      } else if (pc.status === 'removed') {
        prop.innerHTML = `<span class="diff-prop__key">${escapeHtml(pc.key)}</span>
          <span class="diff-prop__old">${escapeHtml(pc.oldValue)}</span>`;
      } else {
        prop.innerHTML = `<span class="diff-prop__key">${escapeHtml(pc.key)}</span>
          <span class="diff-prop__old">${escapeHtml(pc.oldValue)}</span>
          <span class="diff-prop__arrow">&rarr;</span>
          <span class="diff-prop__new">${escapeHtml(pc.newValue)}</span>`;
      }
      props.appendChild(prop);
    }
    el.appendChild(props);
  }

  // Flag changes
  if (diff.flagChanges && diff.flagChanges.length > 0) {
    const flags = document.createElement('div');
    flags.className = 'diff-props';
    for (const fc of diff.flagChanges) {
      const flag = document.createElement('div');
      const isAdded = fc.startsWith('+');
      flag.className = `diff-prop diff-prop--${isAdded ? 'added' : 'removed'}`;
      flag.innerHTML = `<span class="diff-prop__key">${escapeHtml(fc)}</span>`;
      flags.appendChild(flag);
    }
    el.appendChild(flags);
  }

  // Expression diff
  if (diff.expressionDiff) {
    const expr = document.createElement('div');
    expr.className = 'diff-expr';
    for (const line of diff.expressionDiff.lines) {
      const lineEl = document.createElement('div');
      lineEl.className = `diff-expr__line diff-expr__line--${line.type}`;
      const prefix = line.type === 'added' ? '+ ' :
                     line.type === 'removed' ? '- ' : '  ';
      lineEl.textContent = prefix + line.text;
      expr.appendChild(lineEl);
    }
    el.appendChild(expr);
  }

  // Child diffs
  if (diff.childDiffs && diff.childDiffs.length > 0) {
    const children = document.createElement('div');
    children.className = 'diff-children';
    for (const childDiff of diff.childDiffs) {
      children.appendChild(renderObjectDiff(childDiff));
    }
    el.appendChild(children);
  }

  return el;
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
