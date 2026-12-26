import React, { useEffect, useRef } from 'react';

interface NativeModalProps {
  titleId: string;
  maxWidth?: number;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Shared accessible native <dialog> modal adhering to Modern Web Guidance:
 * - Opened via .showModal() for native Escape dismissal, focus trap, and top-layer backdrop.
 * - Uses closedby="any" with a pointer-position fallback for light-dismiss.
 * - Omits redundant role="dialog" / aria-modal attributes.
 */
export function NativeModal({
  titleId,
  maxWidth = 560,
  className = '',
  onClose,
  children,
}: NativeModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dlg.close();
      pressedOutside = false;
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`native-dialog${className ? ` ${className}` : ''}`}
      style={{ maxWidth: `min(${maxWidth}px, calc(100vw - 24px))` }}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
