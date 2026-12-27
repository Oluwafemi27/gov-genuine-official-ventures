import { useEffect, useRef, useState } from 'react';

interface CounterProps {
  readonly value: number;
  readonly suffix?: string;
  readonly duration?: number;
  readonly className?: string;
}

/**
 * Counts up to `value` when it scrolls into view.
 *
 * Ported from the Empirea template's `animateCounter` helper, rewritten as a
 * typed React component that only runs while the number is actually visible.
 */
export function Counter({ value, suffix = '', duration = 1800, className }: CounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || started) return;

    if (typeof IntersectionObserver === 'undefined') {
      setDisplay(value);
      setStarted(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setStarted(true);

        const start = performance.now();
        const step = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - (1 - progress) ** 3;
          setDisplay(Math.round(eased * value));
          if (progress < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [value, duration, started]);

  return (
    <span ref={ref} className={className}>
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}
