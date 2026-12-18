"use client";
import { useRef } from "react";
import { X } from "lucide-react";
export function Popup({
  onClose,
  dialogRef,
  label,
  title,
  children,
}: {
  dialogRef?: React.RefObject<HTMLDialogElement | null>;
  onClose?: () => void;
  label: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  const local = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? local;
  return (
    <>
      <button onClick={() => ref.current?.showModal()}>{label}</button>
      <dialog onClose={onClose} ref={ref} aria-label={title}>
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={() => ref.current?.close()}>
            <X size={18} />
          </button>
        </div>
        {children}
      </dialog>
    </>
  );
}
