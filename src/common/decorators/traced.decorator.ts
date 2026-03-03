import { trace, SpanStatusCode, Span } from '@opentelemetry/api';

export function Traced(operationName: string) {
  return function (_target: object, _propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (this: unknown, ...args: unknown[]) {
      const tracer = trace.getTracer('url-shortener');

      return tracer.startActiveSpan(operationName, async (span: Span) => {
        span.setAttribute('operation.name', operationName);

        if (typeof args[0] === 'string') {
          span.setAttribute('url.short_code', args[0]);
        }

        try {
          const result = await originalMethod.apply(this, args);
          span.setStatus({ code: SpanStatusCode.OK });
          return result;
        } catch (error) {
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: error instanceof Error ? error.message : String(error),
          });
          throw error;
        } finally {
          span.end();
        }
      });
    };

    return descriptor;
  };
}
