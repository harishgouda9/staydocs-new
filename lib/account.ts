/**
 * Account identity helpers (T1 top bar + Account sheet). React-free + pure so the
 * profile initials are unit-testable without a browser or a Supabase session.
 */

/**
 * Up to two uppercase initials for the profile circle.
 *   "Harish Gouda"        -> "HG"  (first + last word)
 *   "Hari"                -> "H"   (single word)
 *   "Anil Kumar Sharma"   -> "AS"  (first + last, skipping the middle)
 *   "" + "ravi@x.com"     -> "R"   (falls back to the email)
 *   nothing               -> "?"
 */
export function initialsFrom(
  fullName: string | null | undefined,
  email?: string | null,
): string {
  const name = (fullName ?? "").trim();
  if (name) {
    const words = name.split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].charAt(0).toUpperCase();
    return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
  }
  const e = (email ?? "").trim();
  if (e) return e.charAt(0).toUpperCase();
  return "?";
}
