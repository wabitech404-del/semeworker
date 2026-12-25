/** Read non-secret application configuration. Validate service secrets when their stages are implemented. */
export const appConfig = {
  env: process.env.APP_ENV ?? process.env.NODE_ENV ?? 'development',
  url: process.env.APP_URL ?? 'http://localhost:3000',
} as const;

export function isProduction(): boolean {
  return appConfig.env === 'production';
}
