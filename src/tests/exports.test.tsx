// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { Workspace } from "@/features/workspace";
import { useProjectStore } from "@/shared/store";
import { fixtures } from "@/shared/fixtures";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "clipboard");
  useProjectStore.setState(useProjectStore.getInitialState(), true);
});
it("prints and copies bakery exclusions without exporting the dormant checklist row", () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  const s = useProjectStore.getState();
  const id = s.createProject(fixtures[0]);
  s.updateDeliverable("D-02", "Edited cake checklist");
  s.excludeRequirement("R-02", "Out of scope");
  useProjectStore.setState({ hydrated: true });
  const { container } = render(<Workspace id={id} />);
  expect(screen.queryByLabelText("Complete Edited cake checklist")).toBeNull();
  const printed = container.querySelector(".print")!.textContent;
  expect(printed).toContain("Excluded scope");
  expect(printed).toContain("Cake catalogue");
  expect(printed).not.toContain("Edited cake checklist");
  fireEvent.click(screen.getByRole("button", { name: "Copy brief" }));
  expect(writeText.mock.calls[0][0]).toContain("Cake catalogue");
  expect(writeText.mock.calls[0][0]).not.toContain("Edited cake checklist");
});
