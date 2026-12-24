import {expect, test} from "vitest";
import {teamTemplates, unusedTemplates} from "./RoomSetup";

test("offers only teams the company does not have yet, ignoring case and spaces", () => {
  const left = unusedTemplates([{name: " engineering "}, {name: "Sales"}]).map(([name]) => name);
  expect(left).not.toContain("Engineering");
  expect(left).not.toContain("Sales");
  expect(left).toHaveLength(teamTemplates.length - 2);
});
