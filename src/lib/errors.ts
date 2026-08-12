/**
 * Application error with structured code/message/context for API responses.
 */
export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly context?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    context?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    if (context !== undefined) {
      this.context = context;
    }
  }
}

/**
 * Formats an unknown error into the API error body shape.
 * @param err - Unknown thrown value
 * @returns Structured error payload
 */
export function formatError(err: unknown): {
  code: string;
  message: string;
  context?: Record<string, unknown>;
  statusCode: number;
} {
  if (err instanceof AppError) {
    return {
      code: err.code,
      message: err.message,
      statusCode: err.statusCode,
      ...(err.context !== undefined ? { context: err.context } : {}),
    };
  }

  if (err instanceof Error) {
    return {
      code: "internal_error",
      message: err.message,
      statusCode: 500,
    };
  }

  return {
    code: "internal_error",
    message: "An unexpected error occurred",
    statusCode: 500,
  };
}
