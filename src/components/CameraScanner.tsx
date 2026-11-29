import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  cropAndPreprocessVideoFrame,
  scanPriceFromCanvas,
  warmupOcrWorker,
} from '../lib/ocr';
import type { PriceCandidate } from '../lib/priceParser';

interface CameraScannerProps {
  currencyCode: string;
  onScanComplete: (candidates: PriceCandidate[]) => void;
  onFallbackManual: (notice?: string) => void;
  onClose: () => void;
}

type CameraStatus = 'starting' | 'ready' | 'reading' | 'error';

export const CameraScanner: React.FC<CameraScannerProps> = ({
  currencyCode,
  onScanComplete,
  onFallbackManual,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [status, setStatus] = useState<CameraStatus>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    warmupOcrWorker();

    async function startCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!active) return;
        setStatus('error');
        setErrorMessage('Camera is not available in this browser.');
        return;
      }

      const openStream = async (constraints: MediaStreamConstraints) =>
        navigator.mediaDevices.getUserMedia(constraints);

      try {
        let stream: MediaStream;
        try {
          stream = await openStream({
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'OverconstrainedError') {
            // Retry without resolution/facing constraints
            stream = await openStream({ audio: false, video: true });
          } else {
            throw err;
          }
        }

        if (!active) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        if (active) {
          setStatus('ready');
        }
      } catch (err) {
        if (!active) return;
        setStatus('error');
        if (err instanceof DOMException) {
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            setErrorMessage('Camera permission was denied. You can type prices manually.');
          } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            setErrorMessage('No camera was found on this device.');
          } else if (err.name === 'OverconstrainedError') {
            setErrorMessage('Rear camera could not be started on this device.');
          } else {
            setErrorMessage('Camera could not be opened. You can type prices manually.');
          }
        } else {
          setErrorMessage('Camera could not be opened. You can type prices manually.');
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      abortRef.current?.abort();
      stopStream();
    };
  }, [stopStream]);

  const handleCapture = async () => {
    if (status !== 'ready') return;
    const video = videoRef.current;
    const reticle = reticleRef.current;
    if (!video || !reticle) return;

    setStatus('reading');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const videoRect = video.getBoundingClientRect();
      const reticleRect = reticle.getBoundingClientRect();
      const canvas = cropAndPreprocessVideoFrame(video, videoRect, reticleRect);

      // Pause video visually while reading so user sees what was snapped
      video.pause();

      const result = await scanPriceFromCanvas(canvas, currencyCode, controller.signal);
      stopStream();
      onScanComplete(result.candidates);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // User cancelled scan: resume camera preview cleanly
        if (videoRef.current && streamRef.current) {
          try {
            await videoRef.current.play();
          } catch {
            // Ignore resume error
          }
          setStatus('ready');
        }
        return;
      }
      // Any unexpected OCR error falls back cleanly to manual entry
      stopStream();
      onFallbackManual('Could not read price tag. Type it below.');
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancelReading = () => {
    abortRef.current?.abort();
  };

  const handleClose = () => {
    abortRef.current?.abort();
    stopStream();
    onClose();
  };

  const handleTypeInstead = () => {
    abortRef.current?.abort();
    stopStream();
    onFallbackManual(status === 'error' ? errorMessage ?? undefined : undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131311] text-[#F2F2EC] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Scan shelf price tag"
    >
      {/* Live camera surface */}
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover ${
            status === 'error' ? 'hidden' : 'block'
          }`}
        />

        {/* Framing window overlay */}
        {status !== 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pointer-events-none">
            <p className="mb-4 text-sm font-medium text-[#F2F2EC] bg-[#131311]/75 px-3 py-1.5 rounded-[6px]">
              {status === 'starting'
                ? 'Starting camera…'
                : status === 'reading'
                  ? 'Reading price…'
                  : 'Frame the shelf price tag'}
            </p>

            {/* Horizontal shelf-tag crop window */}
            <div
              ref={reticleRef}
              className="relative w-full max-w-[340px] h-[128px] rounded-[6px] border-2 border-[#F2F2EC]"
              style={{ boxShadow: '0 0 0 9999px rgba(19, 19, 17, 0.62)' }}
            >
              <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-[#FFD60A]" />
              <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-[#FFD60A]" />
              <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-[#FFD60A]" />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-[#FFD60A]" />
            </div>
          </div>
        )}

        {/* Camera unavailable / denied fallback */}
        {status === 'error' && (
          <div className="h-full max-w-[440px] mx-auto px-6 flex flex-col items-center justify-center text-center gap-6">
            <p className="text-base text-[#F2F2EC] leading-relaxed">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={handleTypeInstead}
              className="w-full h-14 rounded-[6px] bg-accent text-on-accent font-semibold text-base cursor-pointer"
            >
              Type price instead
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[48px] px-4 text-sm text-[#A5A59B] underline underline-offset-4 cursor-pointer"
            >
              Back to cart
            </button>
          </div>
        )}
      </div>

      {/* Bottom thumb-zone controls */}
      {status !== 'error' && (
        <div className="bg-[#131311] border-t border-[#33332E]">
          <div className="max-w-[440px] mx-auto px-4 pt-4 pb-safe flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleTypeInstead}
              className="min-h-[48px] px-2 text-sm font-medium text-[#F2F2EC] underline underline-offset-4 cursor-pointer"
            >
              Type instead
            </button>

            {status === 'reading' ? (
              <button
                type="button"
                onClick={handleCancelReading}
                className="h-14 px-6 rounded-[6px] border border-[#F2F2EC] text-[#F2F2EC] font-semibold text-base cursor-pointer"
              >
                Cancel scan
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCapture}
                disabled={status !== 'ready'}
                aria-label="Take photo of price tag"
                className="w-[68px] h-[68px] rounded-full bg-accent border-4 border-[#F2F2EC] disabled:opacity-40 active:scale-95 transition-transform duration-100 cursor-pointer disabled:cursor-not-allowed"
              />
            )}

            <button
              type="button"
              onClick={handleClose}
              className="min-h-[48px] px-2 text-sm font-medium text-[#A5A59B] hover:text-[#F2F2EC] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
