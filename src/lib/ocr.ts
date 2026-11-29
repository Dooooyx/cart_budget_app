import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { OcrToken, parsePriceCandidates, PriceCandidate } from './priceParser';

let workerPromise: Promise<Worker> | null = null;
let workerInstance: Worker | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (workerInstance) {
    return workerInstance;
  }
  if (!workerPromise) {
    workerPromise = (async () => {
      const origin = window.location.origin;
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: `${origin}/tesseract/worker.min.js`,
        corePath: `${origin}/tesseract/tesseract-core-lstm.wasm.js`,
        langPath: `${origin}/tesseract`,
        workerBlobURL: false,
        gzip: true,
      });

      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: '0123456789.,$€£¥₱P/%gkmLl ',
        preserve_interword_spaces: '1',
      });

      workerInstance = worker;
      return worker;
    })().catch((err) => {
      workerPromise = null;
      workerInstance = null;
      throw err;
    });
  }
  return workerPromise;
}

/**
 * Warms up the bundled OCR worker lazily when the camera scanner opens.
 */
export function warmupOcrWorker(): void {
  void getOcrWorker().catch(() => {
    // Errors are surfaced cleanly if a scan is attempted
  });
}

export async function resetOcrWorker(): Promise<void> {
  const existing = workerInstance;
  workerInstance = null;
  workerPromise = null;
  if (existing) {
    try {
      await existing.terminate();
    } catch {
      // Ignore terminate errors
    }
  }
}

export interface CropRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Maps a DOM reticle rect onto the underlying <video> stream pixels accounting for
 * CSS `object-fit: cover`, crops the region, converts to grayscale, and stretches contrast.
 */
export function cropAndPreprocessVideoFrame(
  video: HTMLVideoElement,
  videoRect: CropRect,
  reticleRect: CropRect
): HTMLCanvasElement {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh || !videoRect.width || !videoRect.height) {
    throw new Error('Camera frame not ready.');
  }

  // Compute object-fit: cover scale and offset in display pixels
  const scale = Math.max(videoRect.width / vw, videoRect.height / vh);
  const renderedW = vw * scale;
  const renderedH = vh * scale;
  const offsetX = (renderedW - videoRect.width) / 2;
  const offsetY = (renderedH - videoRect.height) / 2;

  // Map reticle relative to video element into source pixel coordinates
  const relLeft = reticleRect.left - videoRect.left;
  const relTop = reticleRect.top - videoRect.top;

  let sx = Math.round((relLeft + offsetX) / scale);
  let sy = Math.round((relTop + offsetY) / scale);
  let sw = Math.round(reticleRect.width / scale);
  let sh = Math.round(reticleRect.height / scale);

  sx = Math.max(0, Math.min(vw - 1, sx));
  sy = Math.max(0, Math.min(vh - 1, sy));
  sw = Math.max(1, Math.min(vw - sx, sw));
  sh = Math.max(1, Math.min(vh - sy, sh));

  // Normalize width for reliable, fast OCR (target ~960px wide max)
  const targetScale = sw > 960 ? 960 / sw : sw < 480 ? Math.min(2, 640 / sw) : 1;
  const outW = Math.max(1, Math.round(sw * targetScale));
  const outH = Math.max(1, Math.round(sh * targetScale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Unable to prepare image canvas.');
  }

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);

  // Convert to grayscale and apply percentile contrast stretch
  const imageData = ctx.getImageData(0, 0, outW, outH);
  const data = imageData.data;
  const pixelCount = outW * outH;
  const gray = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    gray[p] = lum;
    hist[lum]++;
  }

  // Find 3rd and 97th percentile bounds for glare-resilient contrast stretching
  const lowTarget = Math.floor(pixelCount * 0.03);
  const highTarget = Math.floor(pixelCount * 0.97);
  let low = 0;
  let high = 255;
  let acc = 0;

  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowTarget) {
      low = v;
      break;
    }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= highTarget) {
      high = v;
      break;
    }
  }

  const range = Math.max(16, high - low);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let val = Math.round(((gray[p] - low) * 255) / range);
    if (val < 0) val = 0;
    if (val > 255) val = 255;
    // Gentle S-curve contrast push without losing thin digits
    if (val < 115) {
      val = Math.max(0, Math.round(val * 0.8));
    } else if (val > 145) {
      val = Math.min(255, Math.round(145 + (val - 145) * 1.15));
    }
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export interface ScanPriceResult {
  candidates: PriceCandidate[];
  rawText: string;
  durationMs: number;
}

export async function scanPriceFromCanvas(
  canvas: HTMLCanvasElement,
  currencyCode: string,
  signal?: AbortSignal
): Promise<ScanPriceResult> {
  const start = performance.now();

  if (signal?.aborted) {
    throw new DOMException('Scan cancelled', 'AbortError');
  }

  const worker = await getOcrWorker();

  if (signal?.aborted) {
    throw new DOMException('Scan cancelled', 'AbortError');
  }

  const recognizePromise = worker.recognize(canvas, {}, { text: true, blocks: true });

  const result = await new Promise<Awaited<typeof recognizePromise>>((resolve, reject) => {
    const onAbort = () => {
      void resetOcrWorker();
      reject(new DOMException('Scan cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    recognizePromise
      .then((res) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(res);
      })
      .catch((err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      });
  });

  const tokens: OcrToken[] = [];
  const blocks = result.data.blocks ?? [];
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        const lineText = line.text?.trim();
        if (!lineText) continue;
        const height = line.bbox ? Math.max(0, line.bbox.y1 - line.bbox.y0) : undefined;
        tokens.push({
          text: lineText,
          bboxHeight: height,
          confidence: line.confidence,
        });
      }
    }
  }

  const candidates =
    tokens.length > 0
      ? parsePriceCandidates(tokens, currencyCode)
      : parsePriceCandidates(result.data.text ?? '', currencyCode);

  return {
    candidates,
    rawText: (result.data.text ?? '').trim(),
    durationMs: Math.round(performance.now() - start),
  };
}
