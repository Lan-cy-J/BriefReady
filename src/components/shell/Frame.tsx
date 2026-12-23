"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { MotionConfig } from "motion/react";
import { useProjectStore, listenForChanges } from "@/shared/store";
export function Brand() {
  return (
    <Link href="/" className="brand">
      <svg
        width="35"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        stroke="var(--blue)"
        strokeWidth="2.7"
        aria-hidden
      >
        <path d="M2 9 18 2l16 7-16 7zM2 16l16 7 16-7M2 23l16 8 16-8" />
        <path d="M3 10v13m30-13v13M18 16v15" />
      </svg>
      BriefReady
    </Link>
  );
}
export function Frame({ children }: { children: React.ReactNode }) {
  const hydrate = useProjectStore((s) => s.hydrate),
    conflict = useProjectStore((s) => s.conflict),
    error = useProjectStore((s) => s.storageError);
  useEffect(() => {
    hydrate();
    return listenForChanges();
  }, [hydrate]);
  return (
    <MotionConfig reducedMotion="user">
      {error && (
        <div role="alert">
          {conflict
            ? "Another tab changed or deleted this project. Saving is paused in this tab. Copy any unsaved edits, then reload to see the latest projects."
            : "Browser storage unavailable or incompatible. Changes are temporary."}
          Copy your work before leaving.
        </div>
      )}
      {children}
      <Toaster position="bottom-center" />
    </MotionConfig>
  );
}
