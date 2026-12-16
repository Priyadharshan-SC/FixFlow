/**
 * Wrap async Express 4 route handlers so rejected promises reach centralized error handling.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
