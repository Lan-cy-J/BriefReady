// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
} from "@testing-library/react";
import { useProjectStore } from "@/shared/store";
import { limit } from "@/shared/contracts";
import { LandingPage } from "./LandingPage";
import { samples } from "@/shared/constants/samples";

const push = vi.fn();
it.each(Object.values(samples))(
  "offers an explicit prepared example only after unchanged live sample failure",
  async (source) => {
    const analyseRequest = vi.fn(async () => {
      useProjectStore.getState().setAnalysisError("Failed");
      return undefined;
    });
    useProjectStore.setState({ hydrated: true, analyseRequest });
    render(<LandingPage mode="live" />);
    const field = screen.getByLabelText("Client request");
    for (const value of [source + " ", source]) {
      fireEvent.change(field, { target: { value } });
      expect(screen.queryByText("Open prepared example")).toBeNull();
      fireEvent.click(screen.getByText("Analyse request"));
      expect(await screen.findByText("Retry analysis")).toBeTruthy();
      if (value !== source)
        expect(screen.queryByText("Open prepared example")).toBeNull();
    }
    fireEvent.click(screen.getByText("Open prepared example"));
    expect(useProjectStore.getState().projects[0]).toMatchObject({
      analysisMode: "mock",
      originalRequest: source,
    });
    expect(analyseRequest).toHaveBeenCalledTimes(2);
  },
);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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

it("uses the mock default and respects the server mode", () => {
  const { rerender } = render(<LandingPage />);
  fireEvent.change(screen.getByLabelText("Client request"), {
    target: { value: "Create a logo" },
  });
  expect(screen.getByText(/Demo mode uses/)).toBeTruthy();
  expect(screen.queryByText(/Groq processes/)).toBeNull();
  rerender(<LandingPage mode="live" />);
  expect(screen.queryByText(/Demo mode/)).toBeNull();
  expect(screen.getByText(/Groq processes/)).toBeTruthy();
});

it("counts down to a manual retry without changing the request", () => {
  vi.useFakeTimers();
  const analyseRequest = vi.fn().mockResolvedValue(undefined);
  useProjectStore.setState({
    hydrated: true,
    analyseRequest,
    ui: { ...useProjectStore.getState().ui, retryAt: Date.now() + 2000 },
  });
  render(<LandingPage mode="live" />);
  fireEvent.change(screen.getByLabelText("Client request"), {
    target: { value: "A small shop" },
  });
  expect(screen.getByRole("timer").textContent).toBe("Retry in 2s");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByRole("timer").textContent).toBe("Retry in 1s");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(analyseRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Analyse request"));
  expect(analyseRequest).toHaveBeenCalledWith("A small shop");
});

it("keeps greetings for editing and submits meaningful short requests", () => {
  const analyseRequest = vi.fn().mockResolvedValue(undefined);
  useProjectStore.setState({ hydrated: true, analyseRequest });
  render(<LandingPage mode="live" />);
  const input = screen.getByLabelText("Client request");
  for (const value of [
    "Hello!",
    "Design a logo.",
    "Build a portfolio website.",
    "Create a booking app.",
  ]) {
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByText("Analyse request"));
    if (value === "Hello!") {
      expect(screen.getByText(/Please describe what/)).toBeTruthy();
      expect(screen.getByDisplayValue(value)).toBeTruthy();
      expect(analyseRequest).not.toHaveBeenCalled();
    } else expect(analyseRequest).toHaveBeenCalledWith(value);
  }
});
