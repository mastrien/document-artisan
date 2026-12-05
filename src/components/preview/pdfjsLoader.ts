type PdfjsModule = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfjsModule> | null = null;

// pdf.js is only needed once a PDF is actually rendered, so it stays out of the startup bundle.
export function loadPdfjs(): Promise<PdfjsModule> {
  pdfjsPromise ??= import('pdfjs-dist')
    .then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      return pdfjs;
    })
    .catch((err) => {
      // A failed chunk load must not stay cached, or every later PDF would fail too.
      pdfjsPromise = null;
      throw err;
    });
  return pdfjsPromise;
}
