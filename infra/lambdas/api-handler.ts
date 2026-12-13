/**
 * Synth-safe API Lambda placeholder.
 * The real Hono app in services/api is wired at deploy packaging time.
 */
export const handler = async () => ({
  statusCode: 501,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    error: {
      code: "NOT_IMPLEMENTED",
      message: "API handler packaging lands with deploy; local mode uses services/api",
    },
  }),
});
