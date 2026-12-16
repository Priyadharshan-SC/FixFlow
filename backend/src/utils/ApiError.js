/**
 * Standardized operational error class for HTTP API responses.
 */
export class ApiError extends Error {
  constructor(statusCode, message = 'Something went wrong', errors = undefined, isOperational = true) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.success = false;
    this.isOperational = isOperational;
    if (errors !== undefined) {
      this.errors = errors;
    }
    Error.captureStackTrace(this, this.constructor);
  }
}
