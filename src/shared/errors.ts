export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'AppError';
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      retryable: this.retryable,
    };
  }
}

export class RpcError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, message, details);
    this.name = 'RpcError';
  }
}

export class AuthError extends AppError {
  constructor(message = 'Unauthorized', details?: unknown) {
    super('AUTH_ERROR', message, details);
    this.name = 'AuthError';
  }
}

export class ConfigError extends AppError {
  constructor(message: string, details?: unknown) {
    super('CONFIG_ERROR', message, details);
    this.name = 'ConfigError';
  }
}

export class ProviderError extends AppError {
  constructor(message: string, details?: unknown) {
    super('PROVIDER_ERROR', message, details, true);
    this.name = 'ProviderError';
  }
}

export class SessionError extends AppError {
  constructor(message: string, details?: unknown) {
    super('SESSION_ERROR', message, details);
    this.name = 'SessionError';
  }
}

export function toErrorShape(err: unknown): { code: string; message: string; details?: unknown; retryable?: boolean } {
  if (err instanceof AppError) return err.toJSON();
  if (err instanceof Error) return { code: 'INTERNAL_ERROR', message: err.message };
  return { code: 'INTERNAL_ERROR', message: String(err) };
}
