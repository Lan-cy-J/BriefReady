// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { intelligenceClient } from "@/shared/services/intelligenceClient";
vi.mock("server-only", () => ({}));
import { bakery } from "@/shared/fixtures/bakery";
import { locate } from "@/shared/contracts";
import { useProjectStore, activeProject } from "@/shared/store";
import { Workspace } from "./Workspace";
import { EvidenceText } from "./components/EvidenceText";
import { brief, clientMessage } from "./format";

afterEach(() => {
  cleanup();
  useProjectStore.setState(useProjectStore.getInitialState());
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function open() {
  vi.stubEnv("AI_MODE", "mock");
  useProjectStore.setState({ hydrated: true });
  const id = useProjectStore.getState().createProject(bakery);
  render(<Workspace id={id} />);
}
const current = () => activeProject(useProjectStore.getState())!;
const click = (name: string) =>
  fireEvent.click(
    screen.queryByLabelText(name) ??
      screen.getByText(name, { selector: "button" }),
  );
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("renders repeated and overlapping quotes once without changing source offsets", () => {
  const source = "🍰 cake cake\nplease";
  const { container } = render(
    <EvidenceText
      source={source}
      evidence={[
        locate(source, "please"),
        locate(source, "cake", 1),
        locate(source, "ake", 1),
      ]}
    />,
  );
  expect(container.textContent).toBe(source);
  expect(
    [...container.querySelectorAll("mark")].map((x) => x.textContent),
  ).toEqual(["cake", "please"]);
});
it("retains drafts while skipped and commits only on approval", () => {
  open();
  change("Your answer", "Next month");
  click("Skip");
  expect(clientMessage(current())).toContain(
    "When does the site need to go live?",
  );
  change("Review questions", "Q-06");
  click("Reopen question");
  expect(screen.getByDisplayValue("Next month")).toBeTruthy();
  click("Flexible launch");
  expect(current().decisions).toHaveLength(0);
  click("Approve answer");
  expect(current().decisions[0].selectedValue).toBe("Flexible launch");
  expect(clientMessage(current())).not.toContain(
    "When does the site need to go live?",
  );
});
it("excludes with a reason and restores the unanswered question", () => {
  open();
  click("Exclude R-06");
  change("Reason to exclude R-06", "  ");
  expect(
    screen
      .getByText("Exclude", { selector: "button" })
      .hasAttribute("disabled"),
  ).toBe(true);
  change("Reason to exclude R-06", "Separate phase");
  click("Exclude");
  expect(brief(current())).toContain("Separate phase");
  expect(clientMessage(current())).not.toContain("go live");
  click("Restore");
  expect(clientMessage(current())).toContain("go live");
});
it("copies saved checklist edits alongside unresolved questions", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  open();
  click("Edit Cake catalogue");
  change("Cake catalogue", "Cake menu");
  click("Save");
  fireEvent.click(screen.getByLabelText("Complete Cake menu"));
  click("Copy brief");
  await waitFor(() =>
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("[x] Cake menu"),
    ),
  );
  expect(writeText.mock.calls[0][0]).toContain(
    "How should customers pay for cakes?",
  );
});

it.each(["I'm not sure yet.", "Maybe next month"])(
  "keeps %s out of approved scope",
  async (text) => {
    open();
    click("Flexible launch");
    change("Your answer", text);
    const before = brief(current());
    click("Review answer");
    await screen.findByText("Save note");
    expect(brief(current())).toBe(before);
    expect(screen.queryByText("Approve proposal")).toBeNull();
    click("Save note");
    expect(current().questions.find((q) => q.id === "Q-06")?.status).toBe(
      "pending",
    );
    expect(brief(current())).toBe(before);
    expect(screen.getByText("Saved notes (1)")).toBeTruthy();
  },
);

it("keeps a failed draft, retries, rejects and only opens a follow-up on approval", async () => {
  open();
  vi.spyOn(intelligenceClient, "clarifyRequirement").mockRejectedValueOnce(
    Error(),
  );
  change("Review questions", "Q-07");
  change("Your answer", "UPI after approval");
  click("Review answer");
  expect(screen.getByText("Cancel review")).toBeTruthy();
  fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText("Suggested follow-up questions");
  expect(brief(current())).not.toContain("UPI");
  click("Reject proposal");
  expect(screen.getByDisplayValue("UPI after approval")).toBeTruthy();
  expect(current().revision).toBe(1);
  click("Review answer");
  fireEvent.click(await screen.findByText("Approve proposal"));
  expect(current().revision).toBe(2);
  expect(useProjectStore.getState().ui.activeQuestionId).toBe(
    current().questions.at(-1)?.id,
  );
  expect(clientMessage(current())).toContain("verify the UPI payment");
});

it.each(["R-06", "R-05"])(
  "guards replacement for conflicts on %s",
  async (requirementId) => {
    open();
    click("Flexible launch");
    click("Approve answer");
    const original = intelligenceClient.clarifyRequirement;
    vi.spyOn(intelligenceClient, "clarifyRequirement").mockImplementation(
      async (input) => {
        const result = await original(input);
        result.proposal!.resolutionStatus = "contradictory";
        result.proposal!.contradictions = [
          {
            requirementId,
            earlier: "Flexible launch",
            conflicting: input.answer,
            reason: "Date change",
            question: "Which date?",
          },
        ];
        return result;
      },
    );
    change("Your answer", "End of February");
    click("Review answer");
    await screen.findByText("Which date?");
    expect(screen.queryByText("Approve proposal")).toBeNull();
    expect(current().decisions).toHaveLength(1);
    if (requirementId === "R-06") {
      click("Replace previous decision");
      expect(current().decisions.at(-1)?.previousValue).toBe("Flexible launch");
    } else {
      expect(screen.queryByText("Replace previous decision")).toBeNull();
      click("Reject proposal");
      expect(current().decisions).toHaveLength(1);
    }
  },
);

it("previews only explicitly selected deliverables before adding them to scope", async () => {
  open();
  const original = intelligenceClient.clarifyRequirement;
  vi.spyOn(intelligenceClient, "clarifyRequirement").mockImplementation(
    async (input) => {
      const result = await original(input);
      result.proposedDeliverables = ["Launch report", "Staff training"].map(
        (title, i) => ({
          ...bakery.deliverables[0],
          id: "optional-" + i,
          title,
          origin: "system_proposal",
          relatedRequirementIds: [input.requirementId],
          includedInScope: false,
        }),
      );
      return result;
    },
  );
  change("Your answer", "September");
  click("Review answer");
  const option = await screen.findByLabelText("Launch report");
  expect((option as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByText("Added to scope")).toBeNull();
  fireEvent.click(option);
  expect(screen.getByText("Added to scope")).toBeTruthy();
  expect(brief(current())).not.toContain("Launch report");
  click("Approve proposal");
  expect(brief(current())).toContain("[ ] Launch report");
  expect(brief(current())).not.toContain("Staff training");
});

it("lets the reviewer cancel a pending request and keep the draft", async () => {
  open();
  vi.spyOn(intelligenceClient, "clarifyRequirement").mockImplementation(
    () => new Promise(() => {}),
  );
  change("Your answer", "Waiting for the client");
  click("Review answer");
  expect(screen.queryByText("Review answer")).toBeNull();
  click("Cancel review");
  expect(screen.getByDisplayValue("Waiting for the client")).toBeTruthy();
  expect(current().revision).toBe(1);
});
