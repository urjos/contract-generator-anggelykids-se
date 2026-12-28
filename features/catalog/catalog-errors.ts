type SupabaseErrorLike = {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
  details?: string;
};

const MESSAGES: Record<string, string> = {
  invalid_input: 'Revisa los datos del paquete e inténtalo de nuevo.',
  PGRST116: 'El paquete ya no está disponible.',
  '23514': 'Revisa el precio, la duración y el orden del paquete.',
  '23505':
    'Ya existe un paquete con ese nombre en la categoría seleccionada.',
  '23502': 'Falta un dato obligatorio del paquete.',
};

export class CatalogError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'CatalogError';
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

export function toCatalogError(error: unknown): CatalogError {
  if (error instanceof CatalogError) {
    return error;
  }

  if (!isSupabaseErrorLike(error)) {
    return new CatalogError('No pudimos guardar el paquete. Inténtalo de nuevo.');
  }

  const token = [error.message, error.details].find(
    (value): value is string => typeof value === 'string' && value in MESSAGES,
  );

  if (token) {
    return new CatalogError(MESSAGES[token]!, token);
  }

  if (error.code === '42501') {
    return new CatalogError(
      'No tienes permiso para realizar esta operación.',
      error.code,
    );
  }

  if (error.code && MESSAGES[error.code]) {
    return new CatalogError(MESSAGES[error.code]!, error.code);
  }

  if (error.status === 0 || error.name === 'AuthRetryableFetchError') {
    return new CatalogError(
      'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.',
      error.code,
    );
  }

  return new CatalogError(
    'No pudimos guardar el paquete. Inténtalo de nuevo.',
    error.code,
  );
}
