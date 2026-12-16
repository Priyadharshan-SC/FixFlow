/**
 * Standardized API response wrapper matching FixFlow JSON contract.
 */
export class ApiResponse {
  constructor(statusCode, data = null, message = 'Request successful') {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
  }

  toJSON() {
    return {
      success: this.success,
      message: this.message,
      data: this.data,
    };
  }
}
