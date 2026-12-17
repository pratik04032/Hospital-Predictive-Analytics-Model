import { useEffect, useRef, useState } from 'react';

interface CountUpNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  delayMs?: number;
  prefix?: string;
  suffix?: string;
  useLocale?: boolean;
  locale?: string;
}

function formatNumber(
  num: number,
  decimals: number,
  useLocale: boolean,
  locale: string,
): string {
  const fixed = num.toFixed(decimals);
  if (!useLocale) return fixed;
  const parsed = Number(fixed);
  return parsed.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function CountUpNumber({
  value,
  decimals = 0,
  durationMs = 1000,
  delayMs = 0,
  prefix = '',
  suffix = '',
  useLocale = false,
  locale = 'en-US',
}: CountUpNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return value;
    }
    return 0;
  });
  const [hasStarted, setHasStarted] = useState(false);
  const elRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplayValue(value);
      return;
    }

    const node = elRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setHasStarted(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [value]);

  useEffect(() => {
    if (!hasStarted) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const startAnimation = () => {
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - progress, 4);
        setDisplayValue(value * eased);

        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplayValue(value);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    if (delayMs > 0) {
      timeoutId = setTimeout(startAnimation, delayMs);
    } else {
      startAnimation();
    }

    return () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [hasStarted, value, durationMs, delayMs]);

  const formatted = formatNumber(displayValue, decimals, useLocale, locale);

  return (
    <span ref={elRef} className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
