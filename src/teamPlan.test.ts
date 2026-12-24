import {expect, test} from "vitest";
import {parsePlan, planPrompt} from "./teamPlan";

const team = [{id: "a", name: "Asha", role: "Writer"}, {id: "b", name: "Ben", role: "Designer"}];

test("reads a plan wrapped in chatter and drops strangers and blanks", () => {
  const reply = 'Here you go:\n[{"assignee":"asha","title":"Copy","brief":"Write it"},{"assignee":"Zed","title":"x","brief":"y"},{"assignee":"Ben","title":" ","brief":"y"},null]';
  expect(parsePlan(reply, team)).toEqual([{employeeId: "a", title: "Copy", brief: "Write it"}]);
  expect(parsePlan("no plan here", team)).toEqual([]);
  expect(parsePlan('{"assignee":"Asha"}', team)).toEqual([]);
});

test("asks for no more tasks than there are teammates", () => {
  expect(planPrompt("Welcome note", team)).toContain("at most 2 tasks");
});
