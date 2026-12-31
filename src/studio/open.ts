// Anywhere in the company can ask to see something in the Studio.
export type StudioRequest = {project: string; execution?: string; path?: string};
let request: StudioRequest | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(l => l());
export const studio = {
  open(next: StudioRequest) {request = next; tell()},
  done() {request = null; tell()},
  current: () => request,
  subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener)}},
};
