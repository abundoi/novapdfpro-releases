import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdfjs from 'pdfjs-dist';
import { pdfEngine } from '../src/services/pdfEngine.ts';
import { NOTE_COLOR_PRESETS, calculateStampDimensions } from '../src/constants/stamps.ts';

const getDocument =
  typeof pdfjs.getDocument === 'function'
    ? pdfjs.getDocument
    : pdfjs.default?.getDocument || pdfjs.default;

test('Sticky Note PDF Export: burns readable wrapped callout card when exportNoteCard is enabled', async () => {
  const blankBytes = await pdfEngine.createBlankDocument('A4', 1);
  const modifiedBytes = await pdfEngine.applyModifications(blankBytes, {
    annotations: [
      {
        id: 'note_test_1',
        pageIndex: 0,
        type: 'note',
        rect: { x: 80, y: 120, width: 26, height: 26 },
        color: '#38bdf8',
        text: 'Please verify Q4 audit figures before final board sign-off.',
        author: 'Alvin',
        createdAt: Date.now(),
        resolved: true,
        exportNoteCard: true,
      },
    ],
  });

  const task = getDocument({ data: modifiedBytes });
  const doc = await task.promise;
  const page = await doc.getPage(1);
  const text = (await page.getTextContent()).items
    .map((i) => i.str)
    .join(' ')
    .replace(/\s+/g, ' ');

  assert.ok(text.includes('Alvin (Resolved)'), `Expected note author/resolved header in PDF text, got: ${text}`);
  assert.ok(text.includes('Q4 audit figures'), `Expected note comment text in PDF callout card, got: ${text}`);
});

test('Note & Stamp Presets: color presets and stamp dimension calculator are valid', () => {
  assert.ok(NOTE_COLOR_PRESETS.length >= 5);
  const dims = calculateStampDimensions('FINANCE APPROVED', true);
  assert.ok(dims.width >= 128 && dims.width <= 280);
  assert.equal(dims.height, 50);
});


test('getCurrentSignerName reads dynamic signer full name from localStorage', async () => {
  const { getCurrentSignerName, CERT_DEFAULTS_KEY, DEFAULT_SIGNER_NAME } = await import('../src/utils/signerProfile.ts');

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  assert.equal(getCurrentSignerName(), DEFAULT_SIGNER_NAME);

  store.set(CERT_DEFAULTS_KEY, JSON.stringify({ signerName: '  Alvin Tan  ', signerRole: 'Director' }));
  assert.equal(getCurrentSignerName(), 'Alvin Tan');

  store.set(CERT_DEFAULTS_KEY, JSON.stringify({ signerName: '   ' }));
  assert.equal(getCurrentSignerName(), DEFAULT_SIGNER_NAME);
});

test('redaction has no [REDACTED] wording and add-text uses auto-selected prompt', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const viewerSrc = fs.readFileSync(path.resolve('src/components/PDFViewer.tsx'), 'utf8');
  const engineSrc = fs.readFileSync(path.resolve('src/services/pdfEngine.ts'), 'utf8');

  assert.equal(viewerSrc.includes('[REDACTED]'), false);
  assert.equal(engineSrc.includes('[REDACTED]'), false);
  assert.equal(viewerSrc.includes("const newText = 'Add your text here...';"), true);
  assert.equal(viewerSrc.includes("e.currentTarget.select()"), true);
});
