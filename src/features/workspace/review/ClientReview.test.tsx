// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ClientReview } from "./Review";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  history.replaceState(null, "", "/");
});

it("allows retry after a stalled read and cancels outstanding reads on exit", async () => {
  vi.useFakeTimers();
  history.replaceState(null, "", "/review#demo.client");
  const signals: AbortSignal[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_: string, { signal }: { signal: AbortSignal }) => {
      signals.push(signal);
      return new Promise((_, reject) => {
        signal.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      });
    }),
  );
  const { unmount } = render(<ClientReview />);
  expect(screen.getByRole("status").textContent).toContain("Opening review");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15000);
  });
  expect(signals[0].aborted).toBe(true);
  expect(screen.getByRole("alert").textContent).toContain("too long");
  fireEvent.click(screen.getByText("Refresh review"));
  expect(signals).toHaveLength(2);
  expect(signals[1].aborted).toBe(false);
  unmount();
  expect(signals[1].aborted).toBe(true);
});
