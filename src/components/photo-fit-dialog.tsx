'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/lib/i18n';
import { LOGO_FILL, findLogo } from '@/lib/logo-fit.mjs';

const VIEW = 256; // the circle on screen, in CSS pixels
const OUT = 512; // the saved photo: small enough to load fast everywhere it is shown

/** Looks for a logo on a plain background, on a small copy (quick on any phone); sizes come back in the photo's pixels. */
function logoIn(image: HTMLImageElement) {
  const small = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * small));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * small));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const logo = findLogo(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  return logo && { colour: `rgb(${logo.bg.join(',')})`, cx: logo.cx / small, cy: logo.cy / small, reach: logo.reach / small };
}

/**
 * Fits a profile photo in its circle. It opens already fitted: a logo whole and centred, a portrait with the head in.
 * Then drag it, zoom it, or zoom all the way out to keep the whole picture on its own background colour. The photo
 * used to be cut to its middle square without asking, which took heads off portraits and the ends off wide logos.
 */
export function PhotoFitDialog({ image, busy, onCancel, onSave }: { image: HTMLImageElement | null; busy: boolean; onCancel: () => void; onSave: (photo: string) => void }) {
  const t = useT();
  const [scale, setScale] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const w = image?.naturalWidth || 1;
  const h = image?.naturalHeight || 1;
  // Zoomed all the way out, even the corners are inside the circle: a wide logo touching its edges looked cut.
  const whole = VIEW / Math.hypot(w, h);
  const cover = VIEW / Math.min(w, h);
  const logo = useMemo(() => (image ? logoIn(image) : null), [image]);
  const paper = logo?.colour ?? '#ffffff';
  useEffect(() => {
    if (logo) {
      const s = Math.min(cover * 3, Math.max(whole / 2, (LOGO_FILL * VIEW) / 2 / logo.reach));
      setScale(s);
      setAt({ x: (w / 2 - logo.cx) * s, y: (h / 2 - logo.cy) * s });
    } else {
      // A tall photo shows its upper part, where the face is.
      setScale(cover);
      setAt({ x: 0, y: ((h * cover - VIEW) / 2) * 0.88 });
    }
  }, [logo, cover, whole, w, h]);
  const least = logo ? whole / 2 : whole;

  // The photo can be moved only as far as its own edge reaches the edge of the square.
  const keep = (p: { x: number; y: number }, s: number) => {
    // On a plain background it may go further: what shows behind it is the same colour.
    const mx = Math.abs(w * s - VIEW) / 2 + (logo ? (w * s) / 2 : 0);
    const my = Math.abs(h * s - VIEW) / 2 + (logo ? (h * s) / 2 : 0);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  };
  const zoom = (next: number) => {
    const s = Math.min(cover * 3, Math.max(least, next));
    setAt((p) => keep({ x: (p.x * s) / scale, y: (p.y * s) / scale }, s));
    setScale(s);
  };
  const move = (dx: number, dy: number) => setAt((p) => keep({ x: p.x + dx, y: p.y + dy }, scale));

  const save = () => {
    if (!image) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = OUT;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.imageSmoothingQuality = 'high';
    const k = OUT / VIEW;
    ctx.drawImage(image, ((VIEW - w * scale) / 2 + at.x) * k, ((VIEW - h * scale) / 2 + at.y) * k, w * scale * k, h * scale * k);
    onSave(canvas.toDataURL('image/jpeg', 0.88));
  };

  return (
    <Dialog open={!!image} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="w-[92vw] max-w-sm rounded-2xl bg-background p-5" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{t('Fit your photo')}</DialogTitle></DialogHeader>
        <div
          role="group" tabIndex={0} aria-label={t('Drag the photo to move it')}
          className="relative mx-auto cursor-grab touch-none select-none overflow-hidden rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
          style={{ width: VIEW, height: VIEW, background: paper }}
          onPointerDown={(e) => {
            if (drag.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            move(e.clientX - d.x, e.clientY - d.y);
            drag.current = { id: d.id, x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onKeyDown={(e) => {
            const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
            if (!step) return;
            e.preventDefault();
            move(step[0], step[1]);
          }}
        >
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.src} alt="" draggable={false} className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{ width: w * scale, height: h * scale, transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))` }} />
          )}
          {/* What falls outside the circle is dimmed: the circle is what everyone will see. */}
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_200px_rgba(0,0,0,0.55)] ring-2 ring-white" />
        </div>
        <div className="mx-auto flex w-64 items-center gap-3 text-muted-foreground">
          <ZoomOut className="h-5 w-5 shrink-0" />
          <input type="range" min={0} max={1000} aria-label={t('Zoom')} className="h-11 w-full accent-primary"
            value={Math.round((1000 * Math.log(scale / least)) / Math.log((cover * 3) / least))}
            onChange={(e) => zoom(least * ((cover * 3) / least) ** (Number(e.target.value) / 1000))} />
          <ZoomIn className="h-5 w-5 shrink-0" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={onCancel}>{t('Cancel')}</Button>
          <Button type="button" className="h-11" disabled={busy || !image} onClick={save}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t('Save photo')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
