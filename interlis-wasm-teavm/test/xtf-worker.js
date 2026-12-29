import { xtfParser, fileSource } from '../src/xtf/xml.js';
self.xtfParser = xtfParser;
importScripts('/runtime.js');
const ready = self.TeaVM.wasmGC.load('/xtf.wasm');

self.onmessage = async ({ data }) => {
  try {
    const { exports: api } = await ready;
    const source = fileSource(data.file, data.blockSize);
    let end = 0,
      verified = 0;
    const observed = {
      read(offset, length) {
        if (offset >= data.failAfter) return null;
        const bytes = source.read(offset, length);
        if (bytes) end = Math.max(end, offset + bytes.length);
        return bytes;
      },
    };
    try {
      const header = api.open(observed, data.model);
      const events = [header];
      if (data.sql) {
        events.push(api.project(data.sql));
      } else if (header.startsWith('XTF')) {
        while (true) {
          const event = api.next(events.length === data.cancelAt);
          if (data.verifyRows && event.startsWith('object:')) {
            if (event !== `object:p${verified}:[row${verified}]`)
              throw new Error('Unexpected object ' + event);
            verified++;
            continue;
          }
          events.push(event);
          if (event === 'done' || event === 'cancelled' || event.startsWith('error:')) break;
          if (data.stopAtFirst && event.startsWith('object:')) break;
        }
      }
      self.postMessage({ events, end, verified });
    } finally {
      api.close();
    }
  } catch (e) {
    self.postMessage({ error: String(e), stack: e.stack });
  }
};
