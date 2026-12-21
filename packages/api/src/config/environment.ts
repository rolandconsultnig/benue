/** Fail fast on unsafe or incomplete production configuration. */
export function validateEnvironment(config: Record<string, unknown>) {
  if (config.NODE_ENV !== 'production') return config;

  const required = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'MEDIA_SIGNING_SECRET',
    'CHANNEL_API_KEY',
    'MINIO_ENDPOINT',
    'MINIO_ACCESS_KEY',
    'MINIO_SECRET_KEY',
    'MINIO_BUCKET',
    'MINIO_PUBLIC_ENDPOINT',
    'PUBLIC_API_URL',
    'CORS_ORIGIN',
    'SOCKETIO_CORS_ORIGIN',
  ];
  const missing = required.filter((key) => typeof config[key] !== 'string' || !(config[key] as string).trim());
  if (missing.length) throw new Error(`Missing production configuration: ${missing.join(', ')}`);

  for (const key of ['JWT_ACCESS_SECRET', 'MEDIA_SIGNING_SECRET', 'CHANNEL_API_KEY', 'MINIO_SECRET_KEY']) {
    const value = String(config[key]);
    if (value.length < 32 || /change|replace|development|dev_|super_secret|generate/i.test(value)) {
      throw new Error(`${key} must be a unique, non-placeholder secret of at least 32 characters`);
    }
  }
  if (config.MEDIA_STORAGE_DRIVER !== 'minio') throw new Error('MEDIA_STORAGE_DRIVER must be minio in production');
  if (String(config.DATABASE_URL).includes('localhost')) throw new Error('DATABASE_URL must not use localhost in production');
  if (String(config.MINIO_ENDPOINT).includes('localhost')) throw new Error('MINIO_ENDPOINT must not use localhost in production');
  if (String(config.MINIO_PUBLIC_ENDPOINT).includes('localhost')) throw new Error('MINIO_PUBLIC_ENDPOINT must not use localhost in production');

  for (const key of ['PUBLIC_API_URL', 'CORS_ORIGIN', 'SOCKETIO_CORS_ORIGIN']) {
    const values = String(config[key]).split(',');
    for (const value of values) {
      const url = new URL(value);
      if (url.protocol !== 'https:') throw new Error(`${key} must use HTTPS in production`);
    }
  }
  return config;
}
