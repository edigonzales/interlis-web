import { SaxesParser } from 'saxes';

// StAX event numbers. Each feed is bounded by the SDK's borrowed input stream.
export function xtfParser(maxDepth, maxName) {
  const xml = new SaxesParser({ xmlns: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let depth = 0,
    attributes = 0,
    namespaces = 0;
  let started = false,
    finished = false;
  let queue = [],
    index = 0;
  function push(type, data = {}) {
    if (!started && type !== 7) push(7);
    started = true;
    queue.push({ type, line: xml.line, column: xml.column + 1, ...data });
  }
  const exceeded = new Error('XML structure exceeds reader limits');
  function limit() {
    throw exceeded;
  }
  xml.on('xmldecl', ({ version, encoding }) => push(7, { version, encoding }));
  xml.on('doctype', () => {
    push(11);
    throw new Error('Forbidden DTD');
  });
  xml.on('opentagstart', (tag) => {
    if (++depth > maxDepth || tag.name.length > maxName) limit();
    attributes = namespaces = 0;
  });
  xml.on('attribute', (attr) => {
    if (attr.name.length > maxName) limit();
    if (attr.name === 'xmlns' || attr.prefix === 'xmlns') {
      if (++namespaces > 64) limit();
    } else if (++attributes > 64) limit();
  });
  xml.on('opentag', ({ local, prefix, uri, attributes, ns }) => {
    const attrs = Object.values(attributes).filter((a) => a.name !== 'xmlns' && a.prefix !== 'xmlns');
    const bindings = Object.entries(ns).map(([prefix, uri]) => ({ prefix, uri }));
    push(1, { local, prefix, uri, attrs, ns: bindings, attrCount: attrs.length, nsCount: bindings.length });
  });
  xml.on('closetag', ({ local, prefix, uri }) => {
    depth--;
    push(2, { local, prefix, uri });
  });
  xml.on('text', (text) => push(4, { text }));
  xml.on('comment', (text) => push(5, { text }));
  xml.on('cdata', (text) => push(12, { text }));
  xml.on('processinginstruction', ({ target, body }) => push(3, { target, text: body }));
  xml.on('end', () => push(8));
  return {
    take() {
      return queue[index++] ?? null;
    },
    feed(bytes, count) {
      queue = [];
      index = 0;
      if (finished) throw new Error('XML cursor exhausted');
      try {
        if (count < 0) {
          finished = true;
          xml.write(decoder.decode()).close();
        } else {
          const text = decoder.decode(new Uint8Array(bytes).subarray(0, count), { stream: true });
          if (text) xml.write(text);
        }
      } catch (error) {
        finished = true;
        push(error === exceeded ? -2 : -1, { error: error.message });
      }
    },
  };
}

// Dedicated workers only. Keep the file on disk and never assemble a DOM.
export function fileSource(blob, blockSize = 8192) {
  if (!Number.isSafeInteger(blockSize) || blockSize < 1) throw new RangeError('Invalid block size');
  const reader = new FileReaderSync();
  return {
    read(offset, length) {
      try {
        return new Int8Array(
          reader.readAsArrayBuffer(blob.slice(offset, offset + Math.min(blockSize, length))),
        );
      } catch {
        return null;
      }
    },
  };
}
