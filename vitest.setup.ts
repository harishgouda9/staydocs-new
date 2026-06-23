import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { configure } from "@testing-library/react";

// Give async queries (waitFor / findBy) a little more headroom so timing-sensitive
// render tests don't flake under the full suite's parallel CPU contention — but
// kept well under testTimeout (vitest.config) so a slow query can't consume the
// whole per-test budget.
configure({ asyncUtilTimeout: 3000 });

// Deterministic in-memory Web Storage for tests. The runtime otherwise picks up
// Node's experimental, file-backed localStorage (the "--localstorage-file without
// a valid path" warning), which doesn't persist writes — so anything that relies
// on localStorage (the demo store, the calendar view toggle) would silently fail.
// One fresh instance per test file (setupFiles runs per file), matching the old
// per-jsdom isolation; tests still reset their own keys in beforeEach.
class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

for (const name of ["localStorage", "sessionStorage"] as const) {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
  if (typeof window !== "undefined") {
    Object.defineProperty(window, name, { value: storage, configurable: true, writable: true });
  }
}

// Now that the demo store persists to localStorage, wipe both stores after every
// test so state can't leak between tests (or files sharing the worker's global).
// Runs after the test body, so it never clears a test's own beforeEach setup.
afterEach(() => {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // ignore
  }
});
