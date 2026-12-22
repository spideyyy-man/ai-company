export const skillLimit = 16_000;
type SkillFile = Pick<File, "name" | "webkitRelativePath" | "size" | "arrayBuffer">;

function folderSkill(file: SkillFile) {
  const parts = file.webkitRelativePath.split("/");
  return (parts.length === 2 || parts.length === 3)
    && parts.every(part => part && part !== "." && part !== ".." && !part.includes("\\"))
    && parts.at(-1) === file.name && file.name.toLowerCase() === "skill.md";
}

// Import snapshots only. Never resolve paths, follow includes, or interpret markup.
export async function importSkills(selection: ArrayLike<SkillFile>, folder: boolean, draft: string) {
  if (selection.length > 512) throw new Error("Choose a smaller folder or individual files (512 entries maximum).");
  const files = Array.from(selection);
  const selected = folder ? files.filter(folderSkill) : files;
  if (!selected.length) throw new Error("No SKILL.md found in this folder or its immediate subfolders.");
  if (selected.length > 16) throw new Error("Import up to 16 skills at once.");
  if (selected.some(file => !/\.(md|txt)$/i.test(file.name))) throw new Error("Choose Markdown (.md) or text (.txt) files.");
  if (selected.reduce((n, file) => n + file.size, 0) > 65536) throw new Error("Selected skills exceed 64 KiB. Choose fewer or smaller files.");
  const path = (file: SkillFile) => file.webkitRelativePath || file.name;
  selected.sort((a, b) => path(a) < path(b) ? -1 : path(a) > path(b) ? 1 : 0);
  let text = draft;
  for (const file of selected) {
    let content: string;
    try {
      const bytes = await file.arrayBuffer();
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
    } catch {
      throw new Error(`Cannot read ${path(file)}. Check access and UTF-8 encoding.`);
    }
    if (!content.trim() || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(content))
      throw new Error(`${path(file)} is empty or contains invalid control characters.`);
    text += (text ? "\n\n" : "") + content;
    if (text.length > skillLimit) throw new Error("Combined skill instructions exceed 16,000 characters. Shorten the draft or select smaller files.");
  }
  return { text, count: selected.length, skipped: files.length - selected.length };
}
