import { useEffect, useState } from "react";

interface Props {
  show: boolean;
  /** Auto-dismiss after this many ms even if parent forgets to flip `show`. */
  maxDurationMs?: number;
}

/**
 * Full-screen splash. Renders an SVG logo with a subtle fade+scale and a
 * thin progress bar. Non-blocking: caller decides when to hide it. A safety
 * timeout guarantees it never traps the user if init hangs.
 */
export const SplashScreen = ({ show, maxDurationMs = 4000 }: Props) => {
  const [forceHide, setForceHide] = useState(false);
  const [mounted, setMounted] = useState(show);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setForceHide(true), maxDurationMs);
    return () => clearTimeout(t);
  }, [show, maxDurationMs]);

  useEffect(() => {
    const visible = show && !forceHide;
    if (visible) {
      setMounted(true);
      setLeaving(false);
    } else if (mounted) {
      setLeaving(true);
      const t = setTimeout(() => setMounted(false), 350);
      return () => clearTimeout(t);
    }
  }, [show, forceHide, mounted]);

  if (!mounted) return null;

  return (
    <div
      role="status"
      aria-label="Loading Society Hub"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background transition-opacity duration-300 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-6 animate-[splash-in_500ms_ease-out]">
        <svg
          width="84"
          height="84"
          viewBox="0 0 84 84"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="80" height="80" rx="18" className="fill-primary" />
          <path
            d="M26 54c0-8 6-12 16-12s16 4 16 12"
            stroke="hsl(var(--primary-foreground))"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="42" cy="32" r="8" stroke="hsl(var(--primary-foreground))" strokeWidth="3.5" />
        </svg>
        <div className="text-center">
          <div className="font-display text-2xl font-semibold text-foreground">Society Hub</div>
          <div className="text-xs text-muted-foreground mt-1">University society management</div>
        </div>
        <div className="w-40 h-1 bg-muted rounded-full overflow-hidden">
          <div className="h-full w-1/3 bg-primary rounded-full animate-[splash-bar_1.2s_ease-in-out_infinite]" />
        </div>
      </div>
      <style>{`
        @keyframes splash-in {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes splash-bar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
      `}</style>
    </div>
  );
};
