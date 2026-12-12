import type { FastifyError, FastifyInstance } from 'fastify';

export type ErrorCode = 'VALIDATION_FAILED' | 'NOT_FOUND' | 'INTERNAL_ERROR';

export class HttpError extends Error {
  statusCode: number;
  code: ErrorCode;

  constructor(statusCode: number, code: ErrorCode, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function badRequest(message: string): HttpError {
  return new HttpError(400, 'VALIDATION_FAILED', message);
}

export function notFound(message: string): HttpError {
  return new HttpError(404, 'NOT_FOUND', message);
}

/** Every error leaves through one shape, so no handler can invent its own. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'No such endpoint.' } }),
  );

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error.validation) {
      const first = error.validation[0];
      const field = first?.instancePath.replace(/^\//, '') ?? '';
      const where = field === '' ? (error.validationContext ?? 'request') : field;
      // The message names the field and the rule, never the value sent (SEC-5).
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_FAILED',
          message: `${where} ${first?.message ?? 'is invalid'}`,
        },
      });
    }

    if (error instanceof HttpError) {
      return reply
        .code(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }

    // Fastify's own client errors, such as a body over the limit.
    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return reply
        .code(status)
        .send({ error: { code: 'VALIDATION_FAILED', message: error.message } });
    }

    // Nothing internal reaches the client: the stack stays in the log (SEC-33).
    request.log.error({ err: error }, 'unhandled error');
    return reply
      .code(500)
      .send({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  });
}
