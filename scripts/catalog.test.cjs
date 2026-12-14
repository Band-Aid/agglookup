const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { loadCatalog, buildCatalog, getSource, hoverText } = require('../out/tableLoader.js');

const root = path.join(__dirname, '..');

test('built-in sources use the correct field names and distinguish event and object definitions', () => {
    const catalog = loadCatalog(root);
    assert.equal(catalog.length, 17);
    assert.equal(getSource(catalog, ' Visitors ').kind, 'object');
    assert.equal(getSource(catalog, 'pageEvents').kind, 'event');
    assert.deepEqual(getSource(catalog, 'emailEvents').fields, []);
    assert.equal(getSource(catalog, 'toString'), undefined);
    for (const source of catalog.filter(source => source.fields.includes('visitorId'))) {
        assert(!source.fields.includes('visitorld'));
    }
    const text = hoverText(getSource(catalog, 'visitors'));
    assert.match(text, /\bvisitorId\b/);
    assert.match(text, /more in Agg Lookup/);
    assert.ok(getSource(catalog, 'visitors').fields.includes('metadata.auto_*.*'));
    assert.equal(getSource(catalog, 'pageEvents').starter, undefined);
});

test('existing fields and metadata are preserved and new definitions can distinguish a stage', () => {
    const catalog = buildCatalog(
        { visitors: ['visitorId', 'metadata.custom.*'] },
        { visitors: { kind: 'object', description: 'People' } },
        { visitors: { fields: ['visitorId', 'metadata.custom.plan', null, '<bad>'] },
            exampleStage: { kind: 'stage', parameters: ['limit'], starter: 'PIPELINE\n| exampleStage {}' } },
    );
    assert.deepEqual(getSource(catalog, 'visitors').fields, ['visitorId', 'metadata.custom.*', 'metadata.custom.plan']);
    assert.equal(getSource(catalog, 'visitors').description, 'People');
    assert.equal(getSource(catalog, 'exampleStage').kind, 'stage');
    assert.deepEqual(getSource(catalog, 'exampleStage').parameters, ['limit']);
});

test('adds a local file without replacing built-ins; invalid file falls back to defaults', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'agglookup-catalog-'));
    try {
        const file = path.join(temp, 'my-schema.json');
        fs.writeFileSync(file, JSON.stringify({ demoInput: { kind: 'event', fields: ['visitorId'] } }));
        assert.equal(getSource(loadCatalog(root, file), 'demoInput').kind, 'event');
        fs.writeFileSync(file, '{bad');
        const errors = [];
        assert.deepEqual(loadCatalog(root, file, error => errors.push(error)), loadCatalog(root));
        assert.equal(errors.length, 1);
        assert.deepEqual(loadCatalog(root, 'relative.json', error => errors.push(error)), loadCatalog(root));
        assert.equal(errors.length, 2);
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});
