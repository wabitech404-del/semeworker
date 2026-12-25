export type AppEnvironment = 'development' | 'staging' | 'production';

export type Result<T, E = { message: string }> =
  | { ok: true; data: T }
  | { ok: false; error: E };
