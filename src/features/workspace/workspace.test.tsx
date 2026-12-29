// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import {
  AnalysisFailure,
  intelligenceClient,
} from "@/shared/services/intelligenceClient";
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function open(project = bakery) {
  vi.stubEnv("AI_MODE", "mock");
  useProjectStore.setState({ hydrated: true });
  const id = useProjectStore.getState().createProject(project);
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
it("advances on approval with the next draft and evidence selection intact", () => {
  open();
  change("Review questions", "Q-07");
  change("Your answer", "Draft payment instructions");
  change("Review questions", "Q-06");
  click("Flexible launch");
  click("Approve answer");
  expect(useProjectStore.getState().ui).toMatchObject({
    activeQuestionId: "Q-07",
    selectedRequirementId: "R-07",
  });
  expect(screen.getByDisplayValue("Draft payment instructions")).toBeTruthy();
  change("Review questions", "Q-06");
  click("Flexible launch");
  click("Approve answer");
  expect(useProjectStore.getState().ui.activeQuestionId).toBe("Q-06");
  expect(current().decisions).toHaveLength(1);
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
    change("Review questions", "Q-06");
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
  expect(useProjectStore.getState().ui.activeQuestionId).toBe("Q-07");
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

it("keeps original exclusions pending until explicit agreement on new scope", () => {
  const project = structuredClone(bakery);
  const phrase = "No delivery.";
  project.originalRequest += " " + phrase;
  project.requirements.push({
    ...project.requirements[0],
    id: "delivery",
    title: "No delivery",
    status: "excluded",
    exclusionReason: phrase,
    evidence: [locate(project.originalRequest, phrase)],
  });
  open(project);
  expect(screen.queryByText("Restore")).toBeNull();
  click("Reconsider");
  expect(screen.getByLabelText("Agreed new scope")).toHaveProperty("value", "");
  expect(clientMessage(current())).toContain(phrase);
  expect(screen.queryByText("Review answer")).toBeNull();
  click("Cancel reconsideration");
  expect(clientMessage(current())).not.toContain(phrase);
  click("Reconsider");
  change("Review questions", "Q-06");
  click("Review exclusion");
  change("Agreed new scope", "Maybe");
  const agree = "The client has agreed to this revised scope.";
  fireEvent.click(screen.getByLabelText(agree));
  click("Approve revised scope");
  expect(current().requirements.at(-1)?.status).toBe("excluded");
  change("Agreed new scope", "Local delivery");
  expect(screen.getByLabelText(agree)).toHaveProperty("checked", false);
  fireEvent.click(screen.getByLabelText(agree));
  click("Approve revised scope");
  expect(current().requirements.at(-1)?.status).toBe("approved");
  expect(brief(current())).toContain("Local delivery");
  expect(clientMessage(current())).not.toContain(phrase);
});

it("preserves an edited answer during the countdown without retrying automatically", async () => {
  open();
  vi.useFakeTimers();
  const send = vi
    .spyOn(intelligenceClient, "clarifyRequirement")
    .mockRejectedValueOnce(new AnalysisFailure("Please wait", 2000));
  change("Your answer", "Late August");
  await act(async () => {
    click("Review answer");
  });
  act(() => {
    vi.advanceTimersByTime(0);
  });
  expect(screen.getByRole("timer").textContent).toBe("Retry in 2s");
  change("Your answer", "September");
  expect(screen.getByRole("timer").closest("button")?.disabled).toBe(true);
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => {
    click("Review answer");
  });
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ answer: "September" }),
  );
});

it("labels a deferred option as a note and leaves the question open", () => {
  const project = structuredClone(bakery);
  const q = project.questions.find((item) => item.id === "Q-06")!;
  q.suggestedAnswers.push({
    id: "defer",
    label: "Confirm later",
    description: "",
    resolutionStatus: "unresolved",
  });
  open(project);
  click("Confirm later");
  click("Save note");
  expect(current().questions.find((item) => item.id === q.id)?.status).toBe(
    "pending",
  );
  expect(current().decisions.at(-1)?.resolutionStatus).toBe("unresolved");
});

it("exports readable IDs, exact evidence and the original request", () => {
  const p = structuredClone(bakery);
  const q = p.questions[0];
  q.id = crypto.randomUUID();
  const output = brief(p);
  expect(output).toContain(p.originalRequest);
  expect(output).toContain(p.requirements[0].evidence[0].quote);
  expect(output).toContain("Q-01 · " + q.requirementId);
  expect(output).not.toContain(q.id);
});

it("keeps an explicitly reconciled objective in the printed and copied brief", () => {
  open();
  const s = useProjectStore.getState();
  act(() => {
    s.updateObjective("Reviewer summary");
    s.updateRequirement("R-02", "Browse by author");
  });
  expect(brief(current())).not.toContain("Reviewer summary");
  click("Keep my edited objective");
  expect(brief(current())).toContain("Reviewer summary");
  expect(document.querySelector(".print")?.textContent).toContain(
    "Reviewer summary",
  );
  act(() => s.updateRequirement("R-02", "Browse by title"));
  click("Use current scope as objective");
  expect(brief(current())).not.toContain("Reviewer summary");
  expect(brief(current())).toContain("Browse by title");
});
it("syncs only a derived checklist title, preserving checks and independent edits", () => {
  open();
  const s = useProjectStore.getState();
  const item = current().deliverables.find((d) => d.id === "D-02")!;
  act(() => {
    s.addDeliverable({ ...item, id: "manual", origin: "reviewer" });
    s.addDeliverable({
      ...item,
      id: "multi",
      relatedRequirementIds: ["R-01", "R-02"],
    });
    s.toggleDeliverable(item.id);
    s.updateRequirement("R-02", "Browse by author");
  });
  expect(brief(current())).toContain("[x] Browse by author");
  expect(document.querySelector(".print")?.textContent).toContain(
    "[x] Browse by author",
  );
  expect(
    current()
      .deliverables.slice(-2)
      .map((d) => d.title),
  ).toEqual([item.title, item.title]);
  act(() => {
    s.updateDeliverable(item.id, "Custom checklist");
    s.updateRequirement("R-02", "Custom checklist");
    s.updateRequirement("R-02", "New title");
    s.excludeRequirement("R-02", "Out");
    s.restoreRequirement("R-02");
  });
  expect(brief(current())).toContain("[x] Custom checklist");
});
it("prevents a rename draft overwriting a more recent project name", () => {
  open();
  click("Edit Project title");
  change("Project title", "Older draft");
  act(() => useProjectStore.getState().updateProjectTitle("Other tab"));
  expect(screen.getByDisplayValue("Older draft")).toBeTruthy();
  expect(screen.getByText("Save").hasAttribute("disabled")).toBe(true);
  expect(current().title).toBe("Other tab");
});
