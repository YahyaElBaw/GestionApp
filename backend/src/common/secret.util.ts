import { ConfigService } from '@nestjs/config';

const DEV_FALLBACK_JWT_SECRET = 'dev-gestion-secret-key-change-in-prod-2026';

export function resolveJwtSecret(configService?: ConfigService): string {
  const configured = configService?.get<string>('JWT_SECRET')?.trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!configured || configured.length < 16 || configured === DEV_FALLBACK_JWT_SECRET) {
      throw new Error('JWT_SECRET must be set to a strong secret (>= 16 chars) in production');
    }
    return configured;
  }

  return configured || DEV_FALLBACK_JWT_SECRET;
}
