import { describe, expect, it } from "vitest";
import { teamUsesEstimation } from "./estimation-visibility";

const team = (workflowTemplate: string | null | undefined) => ({ id: "t1", workflowTemplate });
describe("teamUsesEstimation", () => {
  it("keeps estimation for engineering workflows and teams without a recorded template", () => {
    expect(teamUsesEstimation(team("default"), [])).toBe(true);
    expect(teamUsesEstimation(team("enterprise-cr"), [])).toBe(true);
    expect(teamUsesEstimation(team(null), [])).toBe(true);
    expect(teamUsesEstimation(team(undefined), [])).toBe(true);
    expect(teamUsesEstimation(undefined, [])).toBe(true);
  });
  it("hides it for other use cases until the team creates a sprint", () => {
    expect(teamUsesEstimation(team("marketing"), [])).toBe(false);
    expect(teamUsesEstimation(team("marketing"), [{ teamId: "other" }])).toBe(false);
    expect(teamUsesEstimation(team("marketing"), [{ teamId: "t1" }])).toBe(true);
  });
});
