import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, checkNaming, lintObjects } from '../../scripts/naming-conventions.mjs';

// ─── checkNaming ─── //
describe('checkNaming', () => {
  it('accepts PascalCase names', () => {
    assert.ok(checkNaming('Sales', 'PascalCase').valid);
    assert.ok(checkNaming('TotalRevenue', 'PascalCase').valid);
    assert.ok(checkNaming('OrderCount2', 'PascalCase').valid);
  });

  it('rejects non-PascalCase', () => {
    assert.ok(!checkNaming('sales', 'PascalCase').valid);
    assert.ok(!checkNaming('total_revenue', 'PascalCase').valid);
  });

  it('accepts camelCase names', () => {
    assert.ok(checkNaming('totalRevenue', 'camelCase').valid);
    assert.ok(checkNaming('orderCount', 'camelCase').valid);
  });

  it('rejects non-camelCase', () => {
    assert.ok(!checkNaming('TotalRevenue', 'camelCase').valid);
  });

  it('accepts snake_case names', () => {
    assert.ok(checkNaming('total_revenue', 'snake_case').valid);
    assert.ok(checkNaming('order_count', 'snake_case').valid);
  });

  it('skips names with spaces (quoted names)', () => {
    assert.ok(checkNaming('My Table', 'PascalCase').valid);
    assert.ok(checkNaming("Name with 'Quotes'", 'PascalCase').valid);
    assert.ok(checkNaming('Revenue (YTD)', 'PascalCase').valid);
  });

  it('accepts any convention', () => {
    assert.ok(checkNaming('anything_goes', 'any').valid);
  });

  it('accepts empty name', () => {
    assert.ok(checkNaming('', 'PascalCase').valid);
  });
});

// ─── lintObjects ─── //
describe('lintObjects', () => {
  const config = {
    naming: { table: 'PascalCase', measure: 'PascalCase', column: 'PascalCase' },
    rules: {
      'require-measure-descriptions': true,
      'require-column-descriptions': false,
      'max-measure-length': 20,
    },
  };

  it('flags naming violations', () => {
    const objects = [{
      type: 'table', name: 'sales', properties: {}, expressions: {},
      flags: [], description: [], children: [], line: 1,
    }];
    const issues = lintObjects(objects, config, 'test.tmdl');
    assert.ok(issues.some(i => i.message.includes('PascalCase')));
  });

  it('flags missing measure descriptions', () => {
    const objects = [{
      type: 'measure', name: 'Total', properties: {},
      expressions: {}, flags: [], description: [], children: [],
      line: 5, expressionValue: 'SUM(X)',
    }];
    const issues = lintObjects(objects, config, 'test.tmdl');
    assert.ok(issues.some(i => i.message.includes('missing a description')));
  });

  it('flags oversized measure expressions', () => {
    const objects = [{
      type: 'measure', name: 'Total', properties: { description: '"x"' },
      expressions: {}, flags: [], description: [], children: [],
      line: 5, expressionValue: 'A'.repeat(50),
    }];
    const issues = lintObjects(objects, config, 'test.tmdl');
    assert.ok(issues.some(i => i.message.includes('exceeds')));
  });

  it('passes valid objects', () => {
    const objects = [{
      type: 'table', name: 'Sales', properties: {}, expressions: {},
      flags: [], description: [], children: [{
        type: 'measure', name: 'Total', properties: { description: '"x"' },
        expressions: {}, flags: [], description: [], children: [],
        line: 3, expressionValue: 'SUM(X)',
      }], line: 1,
    }];
    const issues = lintObjects(objects, config, 'test.tmdl');
    assert.equal(issues.length, 0);
  });

  it('lints children recursively', () => {
    const objects = [{
      type: 'table', name: 'Sales', properties: {}, expressions: {},
      flags: [], description: [], line: 1,
      children: [{
        type: 'measure', name: 'bad_name', properties: {},
        expressions: {}, flags: [], description: [], children: [],
        line: 3, expressionValue: 'SUM(X)',
      }],
    }];
    const issues = lintObjects(objects, config, 'test.tmdl');
    assert.ok(issues.some(i => i.message.includes('PascalCase')));
    assert.ok(issues.some(i => i.message.includes('missing a description')));
  });
});

// ─── loadConfig ─── //
describe('loadConfig', () => {
  it('returns defaults for nonexistent config', () => {
    const config = loadConfig('/nonexistent/path');
    assert.ok(config.naming.table === 'PascalCase');
    assert.ok(config.rules['require-measure-descriptions'] === false);
  });
});
