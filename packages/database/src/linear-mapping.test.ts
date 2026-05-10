import { describe, expect, it } from "vitest";
import {
  mapLinearPriority,
  mapLinearProjectStatus,
  mapLinearStateType,
} from "./linear-mapping";

describe("Linear import mapping", () => {
  it("maps workflow state types into local status types", () => {
    expect(mapLinearStateType("completed")).toBe("completed");
    expect(mapLinearStateType("canceled")).toBe("cancelled");
    expect(mapLinearStateType("started")).toBe("started");
    expect(mapLinearStateType("triage")).toBe("backlog");
  });

  it("maps project status values into local project statuses", () => {
    expect(mapLinearProjectStatus("completed")).toBe("Completed");
    expect(mapLinearProjectStatus("cancelled")).toBe("Cancelled");
    expect(mapLinearProjectStatus("started")).toBe("In Progress");
    expect(mapLinearProjectStatus(null)).toBe("Planned");
  });

  it("maps unknown priorities to no priority", () => {
    expect(mapLinearPriority("Urgent")).toBe("Urgent");
    expect(mapLinearPriority("High")).toBe("High");
    expect(mapLinearPriority("unknown")).toBe("No Priority");
  });
});
