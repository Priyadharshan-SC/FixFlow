/**
 * Validate a request segment ('body', 'params', or 'query') against a Zod schema
 * and replace that segment with the parsed output.
 */
export function validate(schema, target = 'body') {
  return (req, res, next) => {
    const rawValue = req[target] ?? {};
    const result = schema.safeParse(rawValue);
    if (!result.success) {
      return next(result.error);
    }
    req[target] = result.data;
    return next();
  };
}
