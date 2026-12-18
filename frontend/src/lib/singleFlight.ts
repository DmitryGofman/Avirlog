// Wraps an async function so concurrent callers share one in-flight run.
// Used for token refresh: refresh tokens are single-use, so two parallel
// refreshes would burn the token and sign the user out.
export function singleFlight<T>(fn: () => Promise<T>): () => Promise<T> {
  let inflight: Promise<T> | null = null;
  return () => {
    if (!inflight) {
      inflight = fn().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}
