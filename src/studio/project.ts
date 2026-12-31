/** What pressing Run does for this project: a command for the terminal, a page to show, or nothing yet. */
export type RunPlan = {command: string} | {page: string} | null;

export function runPlan(packageJson: string | null, names: string[]): RunPlan {
  let scripts: Record<string, unknown> = {};
  try {scripts = JSON.parse(packageJson ?? "{}")?.scripts ?? {}} catch {/* an unfinished package.json has no scripts to run */}
  const script = ["dev", "start", "serve", "preview"].find(s => typeof scripts[s] === "string");
  if (script) {
    const has = (name: string) => names.includes(name);
    const manager = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lock") || has("bun.lockb") ? "bun" : "npm";
    // PowerShell may refuse npm.ps1; npm.cmd always runs. Bun is a real program.
    const program = manager === "bun" ? "bun" : manager + ".cmd";
    const start = program + " run " + script;
    // Always installed first: an employee without permission to run commands can still add a package.
    // Offline that fails, which is no reason not to start what was installed before.
    return {command: program + (has("node_modules") ? " install; " + start : " install; if ($?) { " + start + " }")};
  }
  const page = names.find(n => /^index\.html?$/i.test(n)) ?? names.find(n => /\.html?$/i.test(n));
  return page ? {page} : null;
}

// Colours and cursor moves arrive between the characters a person reads as one address.
export const plainText = (text: string) => text.replace(/\x1b\[[0-9;]*[ABEFHJKf]/g, "\n").replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");

/** The address a development server printed, on this computer only. */
export function localAddress(output: string) {
  const found = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})(\/[^\s"'<>]*)?(?=\s)/.exec(plainText(output));
  return found && found[0].startsWith("http://") ? "http://localhost:" + found[1] + (found[2] ?? "/") : null;
}

/** Only pages on this computer can be shown. */
export function pageAddress(typed: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : "http://" + typed.trim());
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.port && !url.username && !url.password ? url.href : null;
  } catch {return null}
}

/** Letters in order, best first: the file's name counts more than its folders, and unbroken matches most of all. */
export function matches<T>(query: string, items: T[], text: (item: T) => string, limit = 50): T[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return items.slice(0, limit);
  const scored: [number, T][] = [];
  for (const item of items) {
    const whole = text(item).toLowerCase(), name = whole.slice(whole.lastIndexOf("/") + 1);
    let score = name.startsWith(wanted) ? 0 : name.includes(wanted) ? 1 : whole.includes(wanted) ? 2 : 3;
    if (score === 3) {
      let at = -1;
      for (const letter of wanted.replace(/\s+/g, "")) if ((at = whole.indexOf(letter, at + 1)) < 0) break;
      if (at < 0) continue;
    }
    scored.push([score * 1000 + Math.min(whole.length, 999), item]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, item]) => item);
}

export const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
/** Saved folders use Windows' long form; people know the short one. */
export const shortFolder = (path: string) => path.replace(/^\\\\\?\\/, "");
