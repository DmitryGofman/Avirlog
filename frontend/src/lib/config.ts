// Feature flags.
//
// ACCOUNTS_ENABLED gates email sign-in and cloud backup.
// It is on only when EXPO_PUBLIC_BACKEND_URL is set at build time: a build
// without a URL (the store build) stays fully local, with no sign-in UI and
// no network calls.
export const ACCOUNTS_ENABLED = !!process.env.EXPO_PUBLIC_BACKEND_URL;

// Collecting logs for research needs approval from an independent ethics board
// before Apple allows it (App Review Guideline 5.1.3). Until there is one, no
// screen mentions it. The server has the same switch, RESEARCH_ENABLED.
export const RESEARCH_ENABLED = ACCOUNTS_ENABLED && process.env.EXPO_PUBLIC_RESEARCH === "1";

// Where people get help. The page is built from SUPPORT.md by deploy-web.yml.
export const SUPPORT_URL = "https://dmitrygofman.github.io/Avirlog/support/";

// The Google path still points at a sandbox auth host and is not production
// ready. Its code stays in AuthContext; the button is hidden until this flips.
export const GOOGLE_SIGNIN_ENABLED = false;
