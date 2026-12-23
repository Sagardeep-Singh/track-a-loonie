'use client';

import { useEffect } from 'react';
import { m } from 'framer-motion';
import { exitTransition, spring } from '@/lib/motion/tokens';

/** Animates out only when the caller renders it inside `AnimatePresence`. */
export const Toast = ({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo?: () => void;
  onDismiss: () => void;
}): React.ReactElement => {
  useEffect(() => {
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <div
      // the wrapper centres it, so the motion transform below stays free
      className="pointer-events-none fixed inset-x-4 bottom-[calc(60px+env(safe-area-inset-bottom)+76px)] z-30 flex justify-center lg:bottom-7 lg:left-60"
    >
      <m.div
        role="status"
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, transition: exitTransition }}
        transition={spring.bouncy}
        className="bg-ink text-on-ink shadow-overlay pointer-events-auto flex items-center gap-3 rounded-[14px] py-1.5 pr-2 pl-4.5"
      >
        <span className="py-2 text-sm">{message}</span>
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="rounded-control min-h-11 cursor-pointer px-3 text-sm font-semibold underline underline-offset-[3px] lg:min-h-9"
          >
            Undo
          </button>
        )}
      </m.div>
    </div>
  );
};
