// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { useProjectStore } from "@/shared/store";
import { limit } from "@/shared/contracts";
import { LandingPage } from "./LandingPage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
});

it("blocks oversized input and retries the unmodified request after an error", async () => {
  const analyseRequest = vi
    .fn()
    .mockImplementationOnce(async () => {
      useProjectStore.getState().setAnalysisError("Try again");
    })
    .mockResolvedValueOnce("new-id");
  useProjectStore.setState({ hydrated: true, analyseRequest });
  render(<LandingPage />);
  const field = screen.getByLabelText("Client request");
  fireEvent.change(field, { target: { value: "x".repeat(limit + 1) } });
  expect(screen.getByText("Analyse request").hasAttribute("disabled")).toBe(
    true,
  );
  const value = "  A manual request\n";
  fireEvent.change(field, { target: { value } });
  fireEvent.click(screen.getByText("Analyse request"));
  fireEvent.click(await screen.findByText("Retry analysis"));
  expect(analyseRequest.mock.calls).toEqual([[value], [value]]);
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/project/new-id"));
});

it("only shows demo guidance when the server explicitly selects mock mode", () => {
  const { rerender } = render(<LandingPage />);
  fireEvent.change(screen.getByLabelText("Client request"), {
    target: { value: "Create a logo" },
  });
  expect(screen.queryByText(/Demo mode/)).toBeNull();
  expect(screen.getByText(/Groq processes/)).toBeTruthy();
  rerender(<LandingPage mode="mock" />);
  expect(screen.getByText(/Demo mode only/)).toBeTruthy();
  rerender(<LandingPage mode="live" />);
  expect(screen.queryByText(/Demo mode/)).toBeNull();
  expect(screen.getByText(/Groq processes/)).toBeTruthy();
});
