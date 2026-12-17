import { preview as api, toAppError } from '#lib/api/index.ts';

type PdfJs = typeof import('pdfjs-dist');

let loading: Promise<PdfJs> | null = null;

/** pdf.js is large, so it loads the first time a PDF is previewed. */
function pdfjs(): Promise<PdfJs> {
  loading ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return loading;
}

/** Bytes pdf.js asks for at a time; only the pages shown are read. */
const RANGE_CHUNK = 256 * 1024;

export interface PdfPageSize {
  width: number;
  height: number;
}

export interface PdfDocument {
  pages: number;
  /** Size of a page (from 1) in CSS pixels at 100 %. */
  pageSize(page: number): Promise<PdfPageSize>;
  /** Draw a page into `canvas`, sharp for a box `cssWidth` pixels wide. */
  render(page: number, canvas: HTMLCanvasElement, cssWidth: number): Promise<void>;
  destroy(): void;
}

/**
 * Open a PDF from a preview URL. pdf.js asks for byte ranges as it needs them,
 * so the first page of a large PDF on S3 shows without downloading the file.
 */
export async function openPdf(url: string, size: number): Promise<PdfDocument> {
  const lib = await pdfjs();
  let failure: unknown = null;
  const transport = new lib.PDFDataRangeTransport(size, null);
  transport.requestDataRange = (begin: number, end: number) => {
    api.readRange(url, begin, end).then(
      (bytes) => transport.onDataRange(begin, bytes),
      (err: unknown) => {
        failure ??= err;
        transport.abort();
      },
    );
  };
  const task = lib.getDocument({
    range: transport,
    rangeChunkSize: RANGE_CHUNK,
    disableAutoFetch: true,
    disableStream: true,
  });
  const fail = (err: unknown) => toAppError(failure ?? err);
  const doc = await task.promise.catch((err: unknown) => {
    throw fail(err);
  });

  return {
    pages: doc.numPages,
    async pageSize(page) {
      const viewport = (await doc.getPage(page)).getViewport({ scale: 1 });
      return { width: viewport.width, height: viewport.height };
    },
    async render(page, canvas, cssWidth) {
      try {
        const p = await doc.getPage(page);
        const base = p.getViewport({ scale: 1 });
        const scale = (cssWidth / base.width) * (globalThis.devicePixelRatio || 1);
        const viewport = p.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await p.render({ canvas, viewport }).promise;
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return;
        throw fail(err);
      }
    },
    destroy() {
      void task.destroy();
    },
  };
}
