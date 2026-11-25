import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The machine's fixed width in CSS px. The Kit says the machine keeps a fixed
 * size but names no width; 640 fits the 10-key top row at the Kit's 50px key
 * size, and leaves the side column 284px at the 980px breakpoint. site.css
 * holds the same value as --tt-device-w; e2e/layout.spec.ts checks the device
 * lays out at 640px.
 */
export const DEVICE_WIDTH = 640;

/**
 * The TTY machine (Kit TtyDevice). Children are the parts in Kit order: tape,
 * LCD, status row, keyboard well, foot. The banner slot overlays the device and
 * never resizes it (Req 4.2).
 *
 * The device always lays out at DEVICE_WIDTH. When its frame is narrower, it is
 * scaled down as one unit (a transform), so nothing inside reflows, and the
 * frame takes the scaled height.
 */
export function TtyDevice({ banner, children }: { banner?: ReactNode; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const device = useRef<HTMLElement>(null);
  const [fit, setFit] = useState<{ scale: number; height: number }>({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const f = frame.current;
    const d = device.current;
    if (!f || !d || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const scale = Math.min(1, f.clientWidth / DEVICE_WIDTH);
      const height = d.offsetHeight; // layout height, before the transform
      setFit((p) => (p.scale === scale && p.height === height ? p : { scale, height }));
    };
    const ro = new ResizeObserver(update);
    ro.observe(f);
    ro.observe(d);
    update();
    return () => ro.disconnect();
  }, []);

  const scaled = fit.scale < 1;
  return (
    <div
      className="tt-device-frame"
      ref={frame}
      data-scale={fit.scale.toFixed(3)}
      style={scaled ? { height: `${fit.height * fit.scale}px` } : undefined}
    >
      <section
        className="tt-device tt-device--fixed"
        aria-labelledby="dev-h"
        ref={device}
        style={scaled ? { transform: `scale(${fit.scale})` } : undefined}
      >
        <h2 className="tt-sr" id="dev-h">TTY</h2>
        <div className="banner-slot">{banner}</div>
        <div className="tt-device__head">
          <span className="tt-badge">Teletype <small>TT-45</small></span>
          <div className="tt-coupler" aria-hidden="true">
            <span className="tt-coupler__cup" />
            <span className="tt-coupler__cup" />
            <span className="tt-coupler__label">Acoustic coupler · PCMU</span>
          </div>
        </div>
        {children}
        <div className="tt-grille" aria-hidden="true" />
      </section>
    </div>
  );
}
