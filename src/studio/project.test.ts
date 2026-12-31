import {expect, test} from "vitest";
import {localAddress, matches, pageAddress, runPlan} from "./project";

test("Run starts the project's own server, installing first when needed, or shows its page", () => {
  const pkg = JSON.stringify({scripts: {build: "x", start: "y", dev: "z"}});
  expect(runPlan(pkg, ["node_modules"])).toEqual({command: "npm.cmd install; npm.cmd run dev"});
  expect(runPlan(pkg, ["pnpm-lock.yaml"])).toEqual({command: "pnpm.cmd install; if ($?) { pnpm.cmd run dev }"});
  expect(runPlan(null, ["about.html", "index.html"])).toEqual({page: "index.html"});
  expect(runPlan("{broken", ["page.htm"])).toEqual({page: "page.htm"});
  expect(runPlan(JSON.stringify({scripts: {test: "x"}}), ["notes.md"])).toBeNull();
});

test("finds the address a server prints, through colours, and only on this computer", () => {
  expect(localAddress("  \x1b[32m➜\x1b[39m  Local:   \x1b[36mhttp://localhost:\x1b[1m5173\x1b[22m/\x1b[39m\r\n")).toBe("http://localhost:5173/");
  expect(localAddress("Serving on http://0.0.0.0:8000 (press")).toBe("http://localhost:8000/");
  // A Windows console may move the cursor instead of ending the line.
  expect(localAddress("Local: http://localhost:3000/\x1b[K\x1b[8;1H")).toBe("http://localhost:3000/");
  // Half an address may still be arriving.
  expect(localAddress("http://localhost:51")).toBeNull();
  expect(localAddress("see https://example.com:443/ now")).toBeNull();
});

test("only pages on this computer can be shown", () => {
  expect(pageAddress("localhost:3000/a?b=1")).toBe("http://localhost:3000/a?b=1");
  for (const bad of ["https://example.com", "localhost", "http://localhost:1@evil.com:80/", "http://a@localhost:3000", "file:///c:/", "javascript:alert(1)", ""]) expect(pageAddress(bad)).toBeNull();
});

test("typing part of a name finds the file first", () => {
  const files = ["src/app/main.ts", "main.css", "docs/domain.md", "src/mail.ts", "readme.md"];
  expect(matches("main", files, f => f)).toEqual(["main.css", "src/app/main.ts", "docs/domain.md"]);
  expect(matches("sml", files, f => f)).toEqual(["src/mail.ts"]);
  expect(matches("zzz", files, f => f)).toEqual([]);
  expect(matches("", files, f => f, 2)).toHaveLength(2);
});
