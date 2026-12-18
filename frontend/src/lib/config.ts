// Feature flags.
//
// ACCOUNTS_ENABLED gates email sign-in, cloud backup and the research view.
// It is on only when EXPO_PUBLIC_BACKEND_URL is set at build time: a build
// without a URL (the store build) stays fully local, with no sign-in UI and
// no network calls.
export const ACCOUNTS_ENABLED = !!process.env.EXPO_PUBLIC_BACKEND_URL;

// The Google path still points at a sandbox auth host and is not production
// ready. Its code stays in AuthContext; the button is hidden until this flips.
export const GOOGLE_SIGNIN_ENABLED = false;
