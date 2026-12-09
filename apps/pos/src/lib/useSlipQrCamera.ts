"use client";

import { readSlipQrFromFrame } from "@merch/ui";
import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Scans the rear camera for a slip QR (1.7) and calls `onRead` with the payload, exactly as read.
 * Stops while `paused` (a sale is being saved). `error` is set when there is no camera:
 * browsers allow it only on HTTPS (or localhost) and after the user's permission.
 */
export function useSlipQrCamera(video: RefObject<HTMLVideoElement | null>, onRead: (data: string) => void, paused: boolean) {
  const [error, setError] = useState(false);
  const read = useRef(onRead);
  useEffect(() => {
    read.current = onRead;
  });

  useEffect(() => {
    if (paused) return;
    const el = video.current;
    if (!el) return;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    // No navigator.mediaDevices at all (plain HTTP) fails the same way as a refused permission.
    (navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } }) ?? Promise.reject(new Error("no camera"))).then(
      async (s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        el.srcObject = s;
        await el.play().catch(() => {});
        timer = window.setInterval(() => {
          if (!ctx || el.videoWidth === 0) return;
          canvas.width = el.videoWidth;
          canvas.height = el.videoHeight;
          ctx.drawImage(el, 0, 0);
          const data = readSlipQrFromFrame(ctx.getImageData(0, 0, canvas.width, canvas.height));
          if (data) read.current(data);
        }, 250);
      },
      () => setError(true),
    );
    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [video, paused]);

  return error;
}
