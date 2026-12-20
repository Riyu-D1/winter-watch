/** Read a short, human-friendly message from an unknown thrown value. */
export function getErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  return fallback;
}

/**
 * Error thrown by the browser data adapter when an API route answers with a
 * non-2xx status. Carries the status plus any structured details (for example
 * `code: "taken"` and `heldBy` on a 409 visit conflict).
 */
export class ApiRequestError extends Error {
  status: number;
  code?: string;
  heldBy?: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    details: { code?: string; heldBy?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = details.code;
    this.heldBy = details.heldBy;
    this.retryAfterSeconds = details.retryAfterSeconds;
  }
}
