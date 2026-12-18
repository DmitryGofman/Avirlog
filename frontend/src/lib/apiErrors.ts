// Turns whatever an error response carried into one readable sentence.
// Pure and dependency-free so it can be tested with plain Node.

const GENERIC = "Something went wrong";

function titleCase(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function cleanMsg(msg: string): string {
  // Pydantic prefixes custom validator messages with "Value error, ".
  return msg.replace(/^value error,\s*/i, "").trim();
}

/**
 * FastAPI returns `detail` as a string for ordinary errors and as an array of
 * `{ loc, msg }` for 422 validation errors. Returns a message fit for the UI.
 */
export function parseErrorDetail(detail: unknown, status?: number): string {
  if (typeof detail === "string" && detail.trim()) return detail.trim();

  if (Array.isArray(detail)) {
    const parts: string[] = [];
    for (const item of detail) {
      if (!item || typeof item !== "object") continue;
      const msg = (item as { msg?: unknown }).msg;
      if (typeof msg !== "string" || !msg.trim()) continue;
      const loc = (item as { loc?: unknown }).loc;
      let field = "";
      if (Array.isArray(loc)) {
        const named = loc.filter((p) => typeof p === "string" && p !== "body" && p !== "query");
        if (named.length > 0) field = String(named[named.length - 1]).replace(/_/g, " ");
      }
      const text = cleanMsg(msg);
      parts.push(field ? `${titleCase(field)}: ${text}` : titleCase(text));
    }
    if (parts.length > 0) return parts.join(". ");
  }

  return fallbackForStatus(status);
}

export function fallbackForStatus(status?: number): string {
  if (status === 429) return "Too many attempts. Try again later.";
  if (status === 401) return "Please sign in again.";
  if (status !== undefined && status >= 500) return "The server had a problem. Try again in a moment.";
  if (status === 422) return "Please check what you entered.";
  return GENERIC;
}
