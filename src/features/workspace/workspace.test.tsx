// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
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
});

function open() {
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
