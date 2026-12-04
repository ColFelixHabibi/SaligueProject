'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { useAutoplay } from '@/lib/data-saver';
import { cn } from '@/lib/utils';

type Props = React.VideoHTMLAttributes<HTMLVideoElement> & { wrapperClassName?: string };

/**
 * A video that behaves like TikTok's everywhere it is shown (item pages, chats, replays): it starts by itself, muted,
 * once most of it is on screen and stops when it leaves, and starts again from the beginning when it reaches the end; a tap pauses or plays it, and a big ▶ shows while it is
 * paused. With autoplay off in Settings (or Data saver on) it waits for that tap. The feed and lessons have their
 * own players with the same rules (feed-slide.tsx, lesson-slide.tsx).
 */
export const AutoVideo = forwardRef<HTMLVideoElement, Props>(function AutoVideo({ wrapperClassName, className, onClick, ...props }, ref) {
  const video = useRef<HTMLVideoElement>(null);
  useImperativeHandle(ref, () => video.current as HTMLVideoElement);
  const auto = useAutoplay();
  const [paused, setPaused] = useState(true);
  // Paused by the person (a tap, or the control bar): scrolling back to it does not start it again against their wish.
  const heldByTap = useRef(false);
  const onScreen = useRef(false);
  // With its own control bar the browser already pauses and plays on a tap, so only bare videos get the tap and the ▶.
  const bare = !props.controls;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.intersectionRatio >= 0.6;
      if (onScreen.current) {
        if (auto && !heldByTap.current) v.play().catch(() => {});
      } else v.pause();
    }, { threshold: [0, 0.6] });
    observer.observe(v);
    return () => observer.disconnect();
  }, [auto]);

  const toggle = (event: React.MouseEvent<HTMLVideoElement>) => {
    const v = event.currentTarget;
    if (v.paused) {
      heldByTap.current = false;
      v.play().catch(() => {});
    } else {
      heldByTap.current = true;
      v.pause();
    }
    onClick?.(event);
  };

  return (
    <div className={cn('relative', wrapperClassName)}>
      <video ref={video} muted loop playsInline {...props} preload={auto ? props.preload ?? 'metadata' : 'none'}
        onPlay={(e) => { setPaused(false); heldByTap.current = false; props.onPlay?.(e); }}
        onPause={(e) => { setPaused(true); if (onScreen.current) heldByTap.current = true; props.onPause?.(e); }}
        onClick={bare ? toggle : onClick} className={className} />
      {paused && bare && (
        <button type="button" onClick={() => { heldByTap.current = false; video.current?.play().catch(() => {}); }}
          className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"
          aria-label="Play video" title="Play video">
          <Play className="h-7 w-7 fill-white" />
        </button>
      )}
    </div>
  );
});
