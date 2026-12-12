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
