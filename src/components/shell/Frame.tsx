"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { MotionConfig } from "motion/react";
import { useProjectStore } from "@/shared/store";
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
    error = useProjectStore((s) => s.storageError);
  useEffect(() => hydrate(), [hydrate]);
  return (
    <MotionConfig reducedMotion="user">
      {error && (
        <div role="alert">
          Browser storage unavailable or incompatible. Changes are temporary.
          Copy your work before leaving.
        </div>
      )}
      {children}
      <Toaster position="bottom-center" />
    </MotionConfig>
  );
}
