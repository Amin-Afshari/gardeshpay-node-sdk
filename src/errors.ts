import type { ProblemDetails } from "./types.js";

export class GardeshPayError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly correlationId?: string;
  readonly problem?: ProblemDetails;
  readonly bodyText?: string;

  constructor(
    message: string,
    opts: {
      status: number;
      code?: string;
      correlationId?: string;
      problem?: ProblemDetails;
      bodyText?: string;
    },
  ) {
    super(message);
    this.name = "GardeshPayError";
    this.status = opts.status;
    this.code = opts.code;
    this.correlationId = opts.correlationId;
    this.problem = opts.problem;
    this.bodyText = opts.bodyText;
  }
}
