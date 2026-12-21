"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="empty">
      <h1>Unable to display this page.</h1>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
