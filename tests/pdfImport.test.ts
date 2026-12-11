/**
 * Pages imported from a PDF: the virtual page records that name the PDF page under each page.
 */
import { unzlibSync, unzipSync, zipSync } from 'fflate';
import { degrees, PDFDict, PDFDocument, PDFName, PDFRawStream, type PDFPage } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { FormatError, readNote, type Note } from '../src/lib/format/note';
import { scenesToPdf } from '../src/lib/render/pdf';
import type { PageScene } from '../src/lib/render/scene';
import { bytesField, joinRepeatedMessages } from '../src/lib/format/protobufEdit';
import { concat, noteArchive, utf8 } from './noteFixture';

const DOCUMENT = 'd0c00000-0000-4000-8000-000000000001';
const PDF_PATH = 'resource/content/book.pdf';

function virtualPage(pageId: string, contentType: string, extra: Uint8Array[] = []): Uint8Array {
  return concat([
    bytesField(1, utf8.encode(pageId)),
    bytesField(9, utf8.encode(contentType)),
    ...extra,
  ]);
}

function pdfRecord(pageId: string, reference: unknown, path = `document/${DOCUMENT}/${PDF_PATH}`) {
  return virtualPage(pageId, 'import_pdf', [
    bytesField(10, utf8.encode(path)),
    bytesField(11, utf8.encode(JSON.stringify(reference))),
  ]);
}

/**
 * A note with the given pages and their virtual page records. Pages in `unopened` are left out of
 * `pageInfoMap`, as the app leaves pages it has not shown yet.
 */
function noteWith(pageIds: string[], records: Uint8Array[], unopened: string[] = []): Uint8Array {
  const entries: Record<string, Uint8Array> = unzipSync(
    noteArchive(
      DOCUMENT,
      pageIds.map((id) => ({ id, objects: [], opened: !unopened.includes(id) })),
    ),
  );
  entries[`${DOCUMENT}/virtual/page/pb/${DOCUMENT}`] = joinRepeatedMessages(records);
  entries[`${DOCUMENT}/virtual/doc/pb/${DOCUMENT}`] = bytesField(
    9,
    utf8.encode(JSON.stringify({ colorTheme: 0 })),
  );
  entries[`${DOCUMENT}/${PDF_PATH}`] = utf8.encode('%PDF-1.7');
  return zipSync(entries);
}

describe('PDF import', () => {
  it('reads the PDF page under each imported page, relative to the document root', () => {
    const note = readNote(
      noteWith(
        ['page-a', 'page-b', 'page-c'],
        [
          pdfRecord('page-a', { pageIndex: 0, pageReferenceId: 'pdf-1' }),
          pdfRecord('page-b', { pageIndex: 1, pageReferenceId: 'pdf-1' }),
          virtualPage('page-c', 'geo_layout'),
        ],
      ),
    );
    expect(note.pages.map((page) => page.pdf)).toEqual([
      { path: PDF_PATH, pageIndex: 0 },
      { path: PDF_PATH, pageIndex: 1 },
      null,
    ]);
    expect(note.files.has(PDF_PATH)).toBe(true);
  });

  it('sizes a page not opened yet by its page rect, not the PDF size in points', () => {
    const rect = (right: number, bottom: number) =>
      utf8.encode(JSON.stringify({ left: 0, top: 0, right, bottom }));
    const record = concat([
      pdfRecord('page-a', { pageIndex: 0 }),
      bytesField(6, rect(2198.166, 3293.3389)),
      bytesField(8, rect(432.306, 647.69)),
    ]);
    const note = readNote(noteWith(['page-a'], [record], ['page-a']));
    // Rounded up, as the app's pageInfoMap stores it once the page is opened.
    expect([note.pages[0].width, note.pages[0].height]).toEqual([2199, 3294]);
  });

  it('leaves pages without a virtual page record on plain paper', () => {
    const note = readNote(noteWith(['page-a'], []));
    expect(note.pages[0].pdf).toBeNull();
  });

  it('rejects an imported page without a valid page index', () => {
    for (const reference of [{ pageReferenceId: 'pdf-1' }, { pageIndex: -1 }, { pageIndex: 1.5 }]) {
      const source = noteWith(['page-a'], [pdfRecord('page-a', reference)]);
      expect(() => readNote(source)).toThrow(FormatError);
    }
  });
});

describe('PDF export of imported pages', () => {
  /** A two-page PDF of 300 × 400 pt pages; the second is shown turned a quarter clockwise. */
  async function sourcePdf(): Promise<Uint8Array> {
    const source = await PDFDocument.create();
    for (let index = 0; index < 2; index++) {
      const page = source.addPage([300, 400]);
      page.drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
      if (index === 1) page.setRotation(degrees(90));
    }
    return source.save();
  }

  function sceneOf(pageIndex: number, right: number, bottom: number): PageScene {
    const rect = { left: 0, top: 0, right, bottom };
    return {
      width: right,
      height: bottom,
      viewport: rect,
      ops: [{ kind: 'pdfPage', path: PDF_PATH, pageIndex, rect }],
      missingFonts: [],
    };
  }

  function rawStream(object: unknown): PDFRawStream {
    if (!(object instanceof PDFRawStream)) throw new Error('expected a stream');
    return object;
  }

  function contentOf(document: PDFDocument, page: PDFPage): string {
    const stream = rawStream(document.context.lookup(page.node.get(PDFName.of('Contents'))));
    return new TextDecoder().decode(unzlibSync(stream.contents));
  }

  function formsOf(page: PDFPage): PDFDict[] {
    const xObjects = page.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    return xObjects.keys().map((name) => rawStream(xObjects.lookup(name)).dict);
  }

  it('embeds each PDF page once as vectors, fitted and turned into the page', async () => {
    const note = { title: 'book', files: new Map([[PDF_PATH, await sourcePdf()]]) } as Note;
    const bytes = await scenesToPdf(
      [
        { scene: sceneOf(0, 2100, 2800), note, noteKey: 'n' },
        { scene: sceneOf(0, 2100, 2800), note, noteKey: 'n' },
        { scene: sceneOf(1, 2800, 2100), note, noteKey: 'n' },
      ],
      'test',
    );
    const document = await PDFDocument.load(bytes);
    const pages = document.getPages();
    const forms = pages.map((page) => formsOf(page));
    for (const pageForms of forms) {
      expect(pageForms).toHaveLength(1);
      expect(pageForms[0].get(PDFName.of('Subtype'))).toBe(PDFName.of('Form'));
    }
    expect(forms[0][0]).toBe(forms[1][0]);
    expect(forms[2][0]).not.toBe(forms[0][0]);
    // 2100 / 300 = 7 and 2800 / 400 = 7 units per point; the form's y-up space is flipped.
    expect(contentOf(document, pages[0])).toContain('7 0 0 -7 0 2800 cm');
    // The PDF page draws in its own default black, not in the colour set before it.
    expect(contentOf(document, pages[0])).toMatch(/0 g 0 G 1 w[^\n]*\n[^\n]* cm\n\/X-?\d+ Do/);
    // Turned: the form's left edge runs along the page's top.
    expect(contentOf(document, pages[2])).toContain('0 7 7 0 0 0 cm');
  });

  it.each([
    ['listed in the page', false],
    ['listed in an array the page refers to', true],
  ])(
    'joins a PDF page drawn by several content streams into one form (%s)',
    async (_, isIndirect) => {
      const source = await PDFDocument.create();
      const page = source.addPage([300, 400]);
      page.drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
      const second = source.context.flateStream('0 0 1 rg 100 100 20 20 re f');
      page.node.addContentStream(source.context.register(second));
      if (isIndirect) {
        const contents = page.node.get(PDFName.of('Contents'));
        page.node.set(PDFName.of('Contents'), source.context.register(contents!));
      }
      const note = { title: 'book', files: new Map([[PDF_PATH, await source.save()]]) } as Note;
      const bytes = await scenesToPdf(
        [{ scene: sceneOf(0, 2100, 2800), note, noteKey: 'n' }],
        'test',
      );
      const document = await PDFDocument.load(bytes);
      const [form] = formsOf(document.getPage(0));
      const formStream = document.context
        .enumerateIndirectObjects()
        .map(([, object]) => object)
        .find((object) => object instanceof PDFRawStream && object.dict === form) as PDFRawStream;
      const drawn = new TextDecoder().decode(unzlibSync(formStream.contents));
      expect(drawn).toContain(' re');
      expect(drawn).toContain('100 100 20 20 re f');
      // The copied streams are not also kept on their own.
      const holdingSecond = document.context
        .enumerateIndirectObjects()
        .map(([, object]) => object)
        .filter((object): object is PDFRawStream => object instanceof PDFRawStream)
        .filter((stream) => {
          const text = new TextDecoder('latin1').decode(unzlibSync(stream.contents));
          return text.includes('100 100 20 20 re f');
        });
      expect(holdingSecond).toEqual([formStream]);
    },
  );

  it('fails when the PDF is missing from the note', async () => {
    const note = { title: 'book', files: new Map() } as unknown as Note;
    await expect(
      scenesToPdf([{ scene: sceneOf(0, 2100, 2800), note, noteKey: 'n' }], 'test'),
    ).rejects.toThrow('missing');
  });
});
