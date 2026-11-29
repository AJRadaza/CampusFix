import { ZodError } from 'zod';
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function errorHandler(error, req, res, _next) {
  if (error instanceof ZodError)
    return res
      .status(400)
      .json({ message: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
  if (error.code === 'ER_DUP_ENTRY')
    return res.status(409).json({ message: 'That record already exists. Check your entries.' });
  if (error.status)
    return res.status(error.status).json({
      message: error.status === 413 ? 'The submitted file or form is too large.' : error.message,
    });
  console.error({ requestId: req.id, errorCode: error.code || error.name });
  res
    .status(500)
    .json({ message: 'We could not complete that action. Please try again.', requestId: req.id });
}
