import type {World} from "./WorldDetails";

export const settingsFields = ["name", "description", "profile", "accent"] as const;
export type SettingsField = typeof settingsFields[number];
export type Profile = Pick<World, SettingsField>;
export type Draft = {base: World; value: Profile};

export function normalizeProfile(value: Profile): Profile {
  return {
    name: value.name.trim(), description: value.description.trim(),
    profile: value.profile.trim(), accent: value.accent.toLowerCase(),
  };
}

export function validateProfile(value: Profile) {
  const profile = normalizeProfile(value);
  const issues: Partial<Record<SettingsField,string>> = {};
  if (!profile.name) issues.name = "Enter a company name.";
  else if (Array.from(profile.name).length > 100 || /\p{Cc}/u.test(profile.name))
    issues.name = "Use up to 100 characters without control characters.";
  for (const key of ["profile","description"] as const) {
    if (Array.from(profile[key]).length > 1000 || profile[key].includes("\0"))
      issues[key] = "Use up to 1,000 characters without null characters.";
  }
  if (!/^#[a-f0-9]{6}$/.test(profile.accent))
    issues.accent = "Enter # followed by six hexadecimal digits.";
  return issues;
}

export function changedFields({base,value}: Draft) {
  const previous = normalizeProfile(base), next = normalizeProfile(value);
  return settingsFields.filter(field => previous[field] !== next[field]);
}

// A conscious rebase retains only the user's edits, never an outdated copy of the other fields.
export function rebaseDraft(draft: Draft, saved: World): Draft {
  if (saved.archived || saved.id !== draft.base.id || saved.revision < draft.base.revision)
    throw new Error("Cannot apply these edits to that version.");
  const value = normalizeProfile(saved);
  for (const key of changedFields(draft)) value[key] = draft.value[key];
  return {base: saved, value};
}

export function latestCompany(base: World, active: World[], archived: World[]) {
  const current = active.concat(archived).filter(row => row.id === base.id)
    .sort((a,b) => b.revision - a.revision)[0];
  if (!current || current.revision < base.revision)
    throw new Error("The latest company record is unavailable. Try reloading again.");
  return current;
}
