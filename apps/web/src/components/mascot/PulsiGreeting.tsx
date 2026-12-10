import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import welcomeGif from '../../assets/pulsi/pulsi-welcome.gif';
import welcomeStill from '../../assets/pulsi/pulsi-welcome-still.png';
import waveGif from '../../assets/pulsi/pulsi-wave.gif';
import waveStill from '../../assets/pulsi/pulsi-wave-still.png';

const DURATION_MS = 3000;
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeToMotion(change: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}
const prefersReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;

/** A new mount is one greeting. The original GIF is never loaded while idle. */
export function PulsiGreeting({ variant }: { variant: 'chat' | 'welcome' }) {
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, () => true);
  const playbackId = useId();
  const [loaded, setLoaded] = useState(false);
  const [finished, setFinished] = useState(false);
  const [missing, setMissing] = useState(false);
  const animated = !reducedMotion && !finished;
  const gif = variant === 'chat' ? waveGif : welcomeGif;
  const still = variant === 'chat' ? waveStill : welcomeStill;

  useEffect(() => {
    // Do not restart if the preference changes back during the same greeting.
    if (reducedMotion) setFinished(true);
  }, [reducedMotion]);

  useEffect(() => {
    if (!animated || !loaded) return;
    const timer = window.setTimeout(() => setFinished(true), DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [animated, loaded]);

  if (missing) return null; // The textual greeting still works if an asset is unavailable.
  return <div
    aria-hidden="true"
    data-pulsi-greeting={variant}
    data-pulsi-state={animated ? 'animated' : 'still'}
    className={variant === 'chat'
      ? 'relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-white'
      : 'aspect-video w-full overflow-hidden rounded-xl bg-white'}
  >
    <img
      // A distinct URL on each mount prevents a cached, looping GIF resuming mid-wave.
      src={animated ? `${gif}?greeting=${encodeURIComponent(playbackId)}` : still}
      alt=""
      width={640}
      height={360}
      decoding="async"
      draggable={false}
      onLoad={() => { if (animated) setLoaded(true); }}
      onError={() => { if (animated) setFinished(true); else setMissing(true); }}
      className={variant === 'chat' ? 'block h-full w-full object-cover object-center' : 'block h-auto w-full'}
    />
  </div>;
}
