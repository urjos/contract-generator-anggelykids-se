type SupabaseErrorLike = {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
  details?: string;
};

const MESSAGES: Record<string, string> = {
  invalid_input: 'Revisa las condiciones e inténtalo de nuevo.',
  contract_forbidden: 'Inicia sesión nuevamente para modificar la plantilla.',
  contract_template_immutable: 'Las versiones emitidas no se pueden modificar.',
  immutable_table: 'Las versiones emitidas no se pueden eliminar.',
  '42501': 'No tienes permiso para realizar esta operación.',
  '22023': 'Revisa las condiciones e inténtalo de nuevo.',
  '23505': 'Ya existe una versión de plantilla con esos datos.',
  '23503': 'No se puede completar porque hay datos relacionados en uso.',
};

export class TemplateError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'TemplateError';
    this.code = code;
  }
}

function isSupabaseErrorLike(error: unknown): error is SupabaseErrorLike {
  return (
    typeof error === 'object' &&
    error !== null &&
    ('code' in error || 'message' in error || 'status' in error || 'name' in error)
  );
}

export function toTemplateError(error: unknown): TemplateError {
  if (error instanceof TemplateError) {
    return error;
  }

  if (!isSupabaseErrorLike(error)) {
    return new TemplateError(
      'No pudimos actualizar la plantilla. Inténtalo de nuevo.',
    );
  }

  const token = [error.message, error.details].find(
    (value): value is string => typeof value === 'string' && value in MESSAGES,
  );

  if (token) {
    return new TemplateError(MESSAGES[token]!, token);
  }

  if (error.code === '42501') {
    return new TemplateError(MESSAGES['42501']!, error.code);
  }

  if (error.code && MESSAGES[error.code]) {
    return new TemplateError(MESSAGES[error.code]!, error.code);
  }

  if (error.status === 0 || error.name === 'AuthRetryableFetchError') {
    return new TemplateError(
      'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.',
      error.code,
    );
  }

  return new TemplateError(
    'No pudimos actualizar la plantilla. Inténtalo de nuevo.',
    error.code,
  );
}
