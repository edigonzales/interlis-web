const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { build } = require('esbuild');
const engine = require('playwright')[process.env.XTF_BROWSER || 'chromium'];

test('XTF 2.3 and 2.4 streaming in a dedicated WasmGC worker', { timeout: 90000 }, async (t) => {
  const root = process.env.XTF_FIXTURES || '../../interlis-explorer/testdata/reference/iox';
  const browser = await engine.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const worker = await build({ entryPoints: ['test/xtf-worker.js'], bundle: true, write: false });
  const assets = new Map([
    ['/', ['text/html', '<!doctype html>']],
    ['/worker.js', ['text/javascript', worker.outputFiles[0].text]],
    [
      '/runtime.js',
      ['text/javascript', await readFile('build/generated/teavm/wasm-gc/interlis-compiler.wasm-runtime.js')],
    ],
    ['/xtf.wasm', ['application/wasm', await readFile('build/xtf/xtf.wasm')]],
  ]);
  await page.route('http://localhost/**', (route) => {
    const asset = assets.get(new URL(route.request().url()).pathname);
    if (!asset) return route.abort();
    return route.fulfill({ contentType: asset[0], body: asset[1] });
  });
  const external = [];
  await page.route('https://**/*', (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto('http://localhost/');
  await page.evaluate(() => {
    self.worker = new Worker('/worker.js');
  });
  async function read(version, name, blockSize, change = (text) => text, options = {}) {
    const model = await readFile(root + '/ili' + version + '/Reference' + version + '.ili', 'utf8');
    const text = change(await readFile(root + '/ili' + version + '/' + name + '.xtf', 'utf8'));
    const result = await page.evaluate(
      ({ model, text, blockSize, options }) =>
        new Promise((resolve, reject) => {
          worker.onmessage = (e) => resolve(e.data);
          worker.onerror = (e) => reject(new Error(e.message));
          const bytes = new TextEncoder().encode(text);
          if (options.badUtf8) bytes[bytes.length - 3] = 255;
          worker.postMessage({ model, file: new File([bytes], 'local.xtf'), blockSize, ...options });
        }),
      { model, text, blockSize, options },
    );
    assert.ifError(result.error);
    return result;
  }
  const sql = 'SELECT * FROM sca';
  const rows = (await read(23, 'identity', 13, undefined, { sql })).events[1];
  assert.match(rows, /^scalar@14 /);
  assert.match(rows, /details.*\/1.*description=alpha/);
  assert.match(rows, /parent=parent-1\|B2:records-2\|O3:2:/);
  const values = (await read(24, 'simple', 5, undefined, { sql })).events[1];
  assert.ok(values.endsWith('=3:3:3.000000000000000000'));
  for (const [number, expected] of [
    ['9007199254740993', '9007199254740993:9007199254740993.000000000000000000'],
    ['99999999999999999999.999999999999999999', 'null:99999999999999999999.999999999999999999'],
    ['100000000000000000000', 'null:null'],
    ['0.0000000000000000001', 'null:null'],
  ]) {
    const change = (text) => text.replace('>3<', '>' + number + '<');
    const result = (await read(24, 'simple', 9, change, { sql })).events[1];
    assert.ok(result.endsWith('=' + number + ':' + expected), result);
  }
  const identity = [
    'XTF23:Reference23',
    'transfer',
    'basket:records-1',
    'object:parent-1:[]',
    'object:item-1:[same, [[zéro & \\], [alpha]], @parent-1]',
    'end:records-1',
    'basket:records-2',
    'object:item-2:[other]',
    'end:records-2',
    'done',
  ];
  const simple = [
    'XTF24:Reference24',
    'transfer',
    'basket:b1',
    'object:p1:[Parent]',
    'object:i1:[yes, 3]',
    'end:b1',
    'done',
  ];
  assert.deepEqual((await read(23, 'identity', 1)).events, identity);
  assert.deepEqual((await read(24, 'simple', 5)).events, simple);
  assert.deepEqual((await read(24, 'structures-and-link', 8192)).events, [
    ...simple.slice(0, 4),
    'object:i1:[yes, [[second], [first]], 5, [@p1, linked]]',
    'end:b1',
    'done',
  ]);
  assert.deepEqual((await read(24, 'invalid-data', 127)).events, [
    ...simple.slice(0, 3),
    'object:i1:[[[same], [same], [last]], 999]',
    'end:b1',
    'done',
  ]);
  assert.deepEqual((await read(24, 'geometry', 61)).events, [
    ...simple.slice(0, 3),
    'object:i1:[geo, MultiCoordinate, Polyline, MultiPolyline, Surface, MultiSurface]',
    'end:b1',
    'done',
  ]);
  const malformed = await read(24, 'simple', 8192, (s) => s.replace('<count>3', '<count>NaN'));
  assert.deepEqual(malformed.events, [...simple.slice(0, 4), 'object:i1:[yes, Invalid]', 'end:b1', 'done']);
  const dtd = await read(24, 'simple', 10, (s) =>
    s.replace('<i:transfer', '<!DOCTYPE i:transfer SYSTEM "https://example.invalid/external"><i:transfer'),
  );
  assert.match(dtd.events[0], /^HEADER_ERROR:/);
  assert.deepEqual(external, []);
  const truncated = await read(24, 'simple', 13, (s) => s.slice(0, -16));
  assert.match(truncated.events.at(-1), /^error:MALFORMED_XML:13:[1-9]/);
  const entity = await read(23, 'identity', 11, (s) => s.replace('zéro', '&unsafe;'));
  assert.match(entity.events.at(-1), /^error:MALFORMED_XML:14:[1-9]/);
  const invalid = await read(24, 'simple', 8, undefined, { badUtf8: true });
  assert.match(invalid.events.at(-1), /^error:MALFORMED_XML:/);
  const attributes = await read(24, 'simple', 8192, (s) =>
    s.replace(
      '<Parent ',
      '<Parent ' + Array.from({ length: 65 }, (_, i) => 'a' + i + '="1"').join(' ') + ' ',
    ),
  );
  assert.match(attributes.events.at(-1), /^error:LIMIT_EXCEEDED:/);
  const text = await read(24, 'simple', 8192, (s) => s.replace('>Parent<', '>' + 'x'.repeat(1048577) + '<'));
  assert.match(text.events.at(-1), /^error:LIMIT_EXCEEDED:/);
  const io = await read(24, 'simple', 8, undefined, { failAfter: 420 });
  assert.match(io.events.at(-1), /^error:IO:/);
  const cancel = await read(23, 'identity', 31, undefined, { cancelAt: 4 });
  assert.deepEqual(cancel.events, [...identity.slice(0, 4), 'cancelled']);
  const parents = (text) =>
    text.replace(
      /<Parent .*<\/Item>/s,
      Array.from({ length: 10000 }, (_, i) => `<Parent i:tid="p${i}"><title>row${i}</title></Parent>`).join(''),
    );
  const projected = await read(24, 'simple', 8192, parents, { sql });
  assert.equal(projected.events[1], 'rows:20002');
  const large = await read(24, 'simple', 8192, parents, { verifyRows: true });
  assert.deepEqual(large.events, [...simple.slice(0, 3), 'end:b1', 'done']);
  assert.equal(large.verified, 10000);
  const prefix = await read(
    24,
    'simple',
    8192,
    (s) => s.replace('</Data>', ' '.repeat(2000000) + '</Data>'),
    { stopAtFirst: true },
  );
  assert.deepEqual(prefix.events, simple.slice(0, 4));
  assert.equal(prefix.end, 8192);
  assert.deepEqual((await read(24, 'simple', 8192)).events, simple);
});
