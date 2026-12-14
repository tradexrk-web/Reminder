import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { sendError } from "../utils/apiResponse";

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode);
  }

  console.error("Unhandled error:", err.message);
  if (env.NODE_ENV === "development") {
    console.error(err.stack);
  }

  return sendError(
    res,
    env.NODE_ENV === "production" ? "Internal server error" : err.message,
    500
  );
}
