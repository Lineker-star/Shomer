// Fail fast at server startup if the environment is invalid (names only, never values); report request errors.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./env");
    getEnv();
  }
}

export async function onRequestError(err: unknown, request: { path: string; method: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./lib/observability");
  // Path only (no query string): query strings can carry tokens.
  await reportError(err, { path: request.path.split("?")[0], method: request.method });
}
