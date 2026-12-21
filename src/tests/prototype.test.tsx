// @vitest-environment jsdom
import { it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Prototype } from "@/features/simulator/components/Prototype";
import { bakery } from "@/shared/fixtures/bakery";
it("navigates a payment preview locally", () => {
  const s = bakery.simulations[0];
  render(
    <Prototype alternative={s.alternatives[1]} context={s.projectContext} />,
  );
  fireEvent.click(screen.getByText("Add to cart"));
  expect(screen.getByText("Your basket")).toBeTruthy();
  fireEvent.click(screen.getByText("Back"));
  expect(screen.getByText("Choose a cake")).toBeTruthy();
});
