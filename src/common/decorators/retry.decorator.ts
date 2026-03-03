import { Logger } from '@nestjs/common';

export interface RetryOptions {
  maxAttempts?: number;
  baseDelay?: number;
}

function isRetryable(error: unknown): boolean {
  if (error instanceof Error) {
    const name = error.name || '';
    const message = error.message || '';
    if (name === 'ProvisionedThroughputExceededException') return true;
    if (name === 'RequestLimitExceeded') return true;
    if (name === 'ThrottlingException') return true;
    if (name === 'InternalServerError') return true;
    if (message.includes('ECONNRESET') || message.includes('ETIMEDOUT')) return true;
    if (message.includes('ECONNREFUSED')) return true;
    if (message.includes('429') || message.includes('Too Many Requests')) return true;
    if (/50[0-9]/.test(message)) return true;
  }
  return false;
}

export function WithRetry(options: RetryOptions = {}) {
  const { maxAttempts = 3, baseDelay = 0.1 } = options;
  const logger = new Logger('WithRetry');

  return function (_target: object, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (this: unknown, ...args: unknown[]) {
      let lastError: unknown;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await originalMethod.apply(this, args);
        } catch (error) {
          lastError = error;

          if (!isRetryable(error) || attempt === maxAttempts) {
            throw error;
          }

          const delay = baseDelay * Math.pow(2, attempt - 1) + Math.random() * baseDelay;
          logger.warn(
            `${propertyKey} attempt ${attempt}/${maxAttempts} failed, retrying in ${delay.toFixed(2)}s`,
          );
          await new Promise((resolve) => setTimeout(resolve, delay * 1000));
        }
      }

      throw lastError;
    };

    return descriptor;
  };
}
