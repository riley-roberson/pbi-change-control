import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTmdl, parseTmdlModel, unquoteName, findObjectsByType, flattenObjects } from '../../site/js/tmdl-parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(join(__dirname, 'fixtures', name), 'utf-8');

// ─── unquoteName ─── //
describe('unquoteName', () => {
  it('returns plain names unchanged', () => {
    assert.equal(unquoteName('Sales'), 'Sales');
  });
  it('removes surrounding single quotes', () => {
    assert.equal(unquoteName("'My Table'"), 'My Table');
  });
  it('unescapes doubled single quotes', () => {
    assert.equal(unquoteName("'Name with ''Quotes'''"), "Name with 'Quotes'");
  });
  it('handles empty string', () => {
    assert.equal(unquoteName(''), '');
  });
  it('handles whitespace', () => {
    assert.equal(unquoteName('  Sales  '), 'Sales');
  });
});

// ─── Minimal table ─── //
describe('minimal table', () => {
  const result = parseTmdl(fixture('minimal-table.tmdl'));

  it('parses one table object', () => {
    assert.equal(result.objects.length, 1);
    assert.equal(result.objects[0].type, 'table');
    assert.equal(result.objects[0].name, 'Sales');
  });
  it('captures lineageTag property', () => {
    assert.equal(result.objects[0].properties.lineageTag, 'abc-123');
  });
  it('produces no errors', () => {
    assert.equal(result.errors.length, 0);
  });
});

// ─── Complex table ─── //
describe('complex table', () => {
  const result = parseTmdl(fixture('complex-table.tmdl'));
  const table = result.objects[0];

  it('parses the table', () => {
    assert.equal(table.type, 'table');
    assert.equal(table.name, 'Sales');
  });
  it('has description property', () => {
    assert.equal(table.properties.description, '"Main sales fact table"');
  });
  it('has measures as children', () => {
    const measures = table.children.filter(c => c.type === 'measure');
    assert.equal(measures.length, 2);
    assert.equal(measures[0].name, 'Total Revenue');
    assert.equal(measures[1].name, 'Order Count');
  });
  it('measure has expression value', () => {
    const m = table.children.find(c => c.name === 'Total Revenue');
    assert.equal(m.expressionValue, 'SUM(Sales[Amount])');
  });
  it('measure has formatString', () => {
    const m = table.children.find(c => c.name === 'Total Revenue');
    assert.equal(m.properties.formatString, '$#,##0.00');
  });
  it('has columns as children', () => {
    const cols = table.children.filter(c => c.type === 'column');
    assert.equal(cols.length, 3);
  });
  it('column has properties', () => {
    const col = table.children.find(c => c.name === 'Amount');
    assert.equal(col.properties.dataType, 'decimal');
    assert.equal(col.properties.sourceColumn, 'Amount');
  });
  it('has partition as child', () => {
    const partitions = table.children.filter(c => c.type === 'partition');
    assert.equal(partitions.length, 1);
    assert.equal(partitions[0].name, 'Sales');
  });
  it('produces no errors', () => {
    assert.equal(result.errors.length, 0);
  });
});

// ─── Multiline DAX ─── //
describe('multiline DAX expressions', () => {
  const result = parseTmdl(fixture('multiline-dax.tmdl'));
  const table = result.objects[0];

  it('parses the table', () => {
    assert.equal(table.name, 'Metrics');
  });
  it('has two measures', () => {
    const measures = table.children.filter(c => c.type === 'measure');
    assert.equal(measures.length, 2);
  });
  it('captures multiline expression', () => {
    const m = table.children.find(c => c.name === 'Year Over Year Growth');
    assert.ok(m.expressionValue, 'should have expressionValue');
    assert.ok(m.expressionValue.includes('VAR CurrentYear'), 'should contain VAR CurrentYear');
    assert.ok(m.expressionValue.includes('DIVIDE('), 'should contain DIVIDE(');
    assert.ok(m.expressionValue.includes('BLANK()'), 'should contain BLANK()');
  });
  it('multiline measure has properties after expression', () => {
    const m = table.children.find(c => c.name === 'Year Over Year Growth');
    assert.equal(m.properties.formatString, '0.0%');
  });
  it('simple measure still works alongside multiline', () => {
    const m = table.children.find(c => c.name === 'Simple Measure');
    assert.equal(m.expressionValue, 'SUM(Sales[Amount])');
  });
});

// ─── Backtick expressions ─── //
describe('backtick-enclosed expressions', () => {
  const result = parseTmdl(fixture('backtick-expression.tmdl'));
  const table = result.objects[0];

  it('parses the table', () => {
    assert.equal(table.name, 'Calculations');
  });
  it('captures backtick expression', () => {
    const m = table.children.find(c => c.name === 'Complex Calc');
    assert.ok(m.expressionValue, 'should have expressionValue');
    assert.ok(m.expressionValue.includes('DIVIDE(x, y, 0)'), 'should contain DIVIDE');
  });
  it('has properties after backtick block', () => {
    const m = table.children.find(c => c.name === 'Complex Calc');
    assert.equal(m.properties.formatString, '$#,##0.00');
  });
});

// ─── Relationships ─── //
describe('relationships', () => {
  const result = parseTmdl(fixture('relationships.tmdl'));

  it('parses two relationships', () => {
    assert.equal(result.objects.length, 2);
    assert.equal(result.objects[0].type, 'relationship');
    assert.equal(result.objects[1].type, 'relationship');
  });
  it('has fromColumn and toColumn', () => {
    const r = result.objects[0];
    assert.equal(r.properties.fromColumn, 'Sales.ProductID');
    assert.equal(r.properties.toColumn, 'Products.ProductID');
  });
  it('captures crossFilteringBehavior', () => {
    assert.equal(result.objects[0].properties.crossFilteringBehavior, 'oneDirection');
    assert.equal(result.objects[1].properties.crossFilteringBehavior, 'bothDirections');
  });
  it('captures boolean-like property isActive', () => {
    // isActive: true is a property, not a flag
    assert.equal(result.objects[1].properties.isActive, 'true');
  });
});

// ─── Roles ─── //
describe('roles', () => {
  const result = parseTmdl(fixture('roles.tmdl'));

  it('parses two roles', () => {
    assert.equal(result.objects.length, 2);
    assert.equal(result.objects[0].type, 'role');
  });
  it('quoted role name', () => {
    assert.equal(result.objects[0].name, 'Sales Manager');
  });
  it('role has modelPermission', () => {
    assert.equal(result.objects[0].properties.modelPermission, 'read');
  });
  it('role has tablePermission child', () => {
    const perms = result.objects[0].children.filter(c => c.type === 'tablePermission');
    assert.equal(perms.length, 1);
    assert.equal(perms[0].name, 'Sales');
  });
  it('simple role without children', () => {
    assert.equal(result.objects[1].name, 'Admin');
    assert.equal(result.objects[1].properties.modelPermission, 'administrator');
  });
});

// ─── Expressions (shared M parameters) ─── //
describe('expressions', () => {
  const result = parseTmdl(fixture('expressions.tmdl'));

  it('parses two expression objects', () => {
    assert.equal(result.objects.length, 2);
    assert.equal(result.objects[0].type, 'expression');
  });
  it('expression has name and value', () => {
    assert.equal(result.objects[0].name, 'ServerName');
    assert.ok(
      result.objects[0].expressionValue.includes('"sql-prod-01"'),
      'should contain server name value'
    );
  });
});

// ─── Perspectives ─── //
describe('perspectives', () => {
  const result = parseTmdl(fixture('perspectives.tmdl'));

  it('parses one perspective', () => {
    assert.equal(result.objects.length, 1);
    assert.equal(result.objects[0].type, 'perspective');
    assert.equal(result.objects[0].name, 'Sales View');
  });
  it('perspective has children', () => {
    assert.ok(result.objects[0].children.length > 0);
    const pTable = result.objects[0].children.find(c => c.type === 'perspectiveTable');
    assert.ok(pTable, 'should have perspectiveTable child');
    assert.equal(pTable.name, 'Sales');
  });
});

// ─── Database ─── //
describe('database', () => {
  const result = parseTmdl(fixture('database.tmdl'));

  it('parses database object', () => {
    assert.equal(result.objects.length, 1);
    assert.equal(result.objects[0].type, 'database');
    assert.equal(result.objects[0].name, 'Sales_Model');
  });
  it('has compatibilityLevel', () => {
    assert.equal(result.objects[0].properties.compatibilityLevel, '1604');
  });
  it('has culture property', () => {
    assert.equal(result.objects[0].properties.culture, 'en-US');
  });
});

// ─── Quoted names ─── //
describe('quoted names', () => {
  const result = parseTmdl(fixture('quoted-names.tmdl'));
  const table = result.objects[0];

  it('table has quoted name', () => {
    assert.equal(table.name, 'My Special Table');
  });
  it('measure with parentheses in name', () => {
    const m = table.children.find(c => c.name === 'Revenue (YTD)');
    assert.ok(m, 'should find measure with parens');
  });
  it('measure with escaped quotes in name', () => {
    const m = table.children.find(c => c.name === "Name with 'Quotes'");
    assert.ok(m, 'should find measure with escaped quotes');
  });
  it('column with spaces', () => {
    const c = table.children.find(c => c.name === 'Column With Spaces');
    assert.ok(c, 'should find column with spaces');
  });
});

// ─── Boolean flags ─── //
describe('boolean flags', () => {
  const result = parseTmdl(fixture('boolean-flags.tmdl'));
  const table = result.objects[0];

  it('table has isHidden flag', () => {
    assert.ok(table.flags.includes('isHidden'));
  });
  it('table has isPrivate flag', () => {
    assert.ok(table.flags.includes('isPrivate'));
  });
  it('column has flags', () => {
    const col = table.children.find(c => c.name === 'InternalID');
    assert.ok(col.flags.includes('isHidden'));
    assert.ok(col.flags.includes('isKey'));
  });
  it('measure has isHidden', () => {
    const m = table.children.find(c => c.name === 'Hidden Measure');
    assert.ok(m.flags.includes('isHidden'));
  });
});

// ─── Description blocks ─── //
describe('/// description blocks', () => {
  const result = parseTmdl(fixture('descriptions.tmdl'));
  const table = result.objects[0];

  it('table has multi-line description', () => {
    assert.ok(table.description.length >= 2);
    assert.ok(table.description[0].includes('product master data'));
  });
  it('column has description', () => {
    const col = table.children.find(c => c.name === 'ProductName');
    assert.ok(col.description.length > 0);
    assert.ok(col.description[0].includes('display name'));
  });
  it('measure has multi-line description', () => {
    const m = table.children.find(c => c.name === 'Avg Price');
    assert.ok(m.description.length >= 2);
  });
});

// ─── Ref declarations ─── //
describe('ref declarations', () => {
  const result = parseTmdl(fixture('ref-declarations.tmdl'));

  it('parses the table', () => {
    assert.equal(result.objects[0].type, 'table');
    assert.equal(result.objects[0].name, 'Sales');
  });
  it('does not create extra objects from ref lines', () => {
    // ref lines should be stored as metadata, not as separate objects
    const types = result.objects.map(o => o.type);
    assert.ok(!types.includes('ref'));
  });
});

// ─── Edge cases ─── //
describe('edge cases', () => {
  const result = parseTmdl(fixture('edge-cases.tmdl'));
  const table = result.objects[0];

  it('table has quoted name with spaces', () => {
    assert.equal(table.name, 'Edge Cases');
  });
  it('empty expression is captured', () => {
    const m = table.children.find(c => c.name === 'Empty Expression');
    assert.ok(m, 'should find Empty Expression');
  });
  it('column with = in name is parsed', () => {
    const col = table.children.find(c => c.name === 'Column=Equals');
    assert.ok(col, 'should find column with = in quoted name');
  });
  it('column with summarizeBy property', () => {
    const col = table.children.find(c => c.name === 'SimpleCol');
    assert.equal(col.properties.summarizeBy, 'none');
  });
});

// ─── Empty / invalid input ─── //
describe('empty and edge inputs', () => {
  it('handles empty string', () => {
    const result = parseTmdl('');
    assert.equal(result.objects.length, 0);
    assert.equal(result.errors.length, 0);
  });
  it('handles blank lines only', () => {
    const result = parseTmdl('\n\n\n');
    assert.equal(result.objects.length, 0);
  });
  it('handles Windows line endings', () => {
    const result = parseTmdl('table Sales\r\n\tlineageTag: abc\r\n');
    assert.equal(result.objects[0].name, 'Sales');
    assert.equal(result.objects[0].properties.lineageTag, 'abc');
  });
});

// ─── parseTmdlModel ─── //
describe('parseTmdlModel', () => {
  it('combines objects from multiple files', () => {
    const files = {
      'database.tmdl': fixture('database.tmdl'),
      'tables/Sales.tmdl': fixture('minimal-table.tmdl'),
      'relationships.tmdl': fixture('relationships.tmdl'),
    };
    const result = parseTmdlModel(files);
    assert.equal(result.objects.length, 4); // 1 database + 1 table + 2 relationships
    assert.ok(result.fileMap['database.tmdl'].length > 0);
  });
});

// ─── findObjectsByType ─── //
describe('findObjectsByType', () => {
  it('finds nested measures', () => {
    const result = parseTmdl(fixture('complex-table.tmdl'));
    const measures = findObjectsByType(result.objects, 'measure');
    assert.equal(measures.length, 2);
  });
  it('finds top-level objects', () => {
    const result = parseTmdl(fixture('relationships.tmdl'));
    const rels = findObjectsByType(result.objects, 'relationship');
    assert.equal(rels.length, 2);
  });
});

// ─── flattenObjects ─── //
describe('flattenObjects', () => {
  it('flattens nested objects with parent info', () => {
    const result = parseTmdl(fixture('complex-table.tmdl'));
    const flat = flattenObjects(result.objects);
    assert.ok(flat.length > 5); // table + measures + columns + partition
    const measure = flat.find(o => o.name === 'Total Revenue');
    assert.equal(measure.parentType, 'table');
    assert.equal(measure.parentName, 'Sales');
  });
});
