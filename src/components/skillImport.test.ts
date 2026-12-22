import { expect, it, vi } from "vitest";
import { importSkills } from "./skillImport";

function file(path: string, body: string | Uint8Array) {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  return {
    name: path.split("/").at(-1)!,
    webkitRelativePath: path.includes("/") ? path : "",
    size: bytes.length,
    arrayBuffer: vi.fn(async () => Uint8Array.from(bytes).buffer),
  };
}

it("appends explicit text files in stable order and keeps markup inert", async () => {
  const result = await importSkills([file("b.TXT", "B"), file("a.md", "\uFEFF# Header\r\n<script>test</script>")], false, "prior");
  expect(result.text).toBe("prior\n\n# Header\n<script>test</script>\n\nB");
});

it("reads only root and immediate child SKILL.md files in a selected folder", async () => {
  const ignored = ["tools/run.cmd", "secret.txt", "nested/x/SKILL.md", "../SKILL.md"].map(path => file("skills/" + path, "ignore"));
  const files = [...ignored, file("skills/b/skill.md", "child"), file("skills/SKILL.md", "root")];
  expect(await importSkills(files, true, "")).toEqual({ text: "root\n\nchild", count: 2, skipped: 4 });
  for (const entry of ignored) expect(entry.arrayBuffer).not.toHaveBeenCalled();
  await expect(importSkills(ignored, true, "")).rejects.toThrow("No SKILL.md");
});

it("rejects unsupported selections and oversized batches before reading", async () => {
  const big = file("big.md", "a".repeat(33000));
  await expect(importSkills([big, file("run.exe", "test")], false, "")).rejects.toThrow("Markdown");
  await expect(importSkills([big, big], false, "")).rejects.toThrow("64 KiB");
  await expect(importSkills(Array(17).fill(big), false, "")).rejects.toThrow("16 skills");
  await expect(importSkills(Array(513).fill(big), true, "")).rejects.toThrow("512 entries");
  expect(big.arrayBuffer).not.toHaveBeenCalled();
});

it("rejects invalid input without returning a partial draft", async () => {
  for (const body of [" ", "test\0", new Uint8Array([255])]) {
    await expect(importSkills([file("a.md", "good"), file("b.md", body)], false, "draft")).rejects.toThrow("b.md");
  }
  const changed = file("changed.md", "example");
  changed.arrayBuffer.mockRejectedValue(new Error("denied"));
  await expect(importSkills([changed], false, "")).rejects.toThrow("Check access");
});

it("includes existing text and separators in the draft limit", async () => {
  const draft = "x".repeat(15997);
  expect((await importSkills([file("a.md", "a")], false, draft)).text).toHaveLength(16000);
  await expect(importSkills([file("a.md", "ab")], false, draft)).rejects.toThrow("16,000");
});
