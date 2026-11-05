import { describe, expect, it } from "vitest";
import { brandSuffix, getGuides, guideTitle } from "./guides";

describe("guide SERP metadata", () => {
  for (const guide of getGuides()) {
    it(`${guide.slug} fits search result limits`, () => {
      const title = guideTitle(guide);
      const rendered = typeof title === "string" ? title + brandSuffix : title.absolute;
      expect(rendered.length).toBeLessThanOrEqual(60);
      expect((guide.seoDescription ?? guide.description).length).toBeLessThanOrEqual(160);
    });
  }
});
