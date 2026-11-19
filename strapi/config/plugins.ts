import type { Core } from '@strapi/strapi';

const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv',
];

const deniedTypes = [
  'image/svg+xml',
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => {
  const uploadProvider = env(
    'UPLOAD_PROVIDER',
    env('NODE_ENV') === 'production' ? 'r2' : 'local',
  );

  if (uploadProvider !== 'local' && uploadProvider !== 'r2') {
    throw new Error('UPLOAD_PROVIDER must be either "local" or "r2".');
  }

  const uploadConfig: Record<string, unknown> = {
    provider: uploadProvider === 'r2' ? 'aws-s3' : 'local',
    security: {
      allowedTypes: allowedMediaTypes,
      deniedTypes,
    },
  };

  if (uploadProvider === 'r2') {
    const endpoint = env('R2_ENDPOINT');
    const bucket = env('R2_BUCKET');
    const publicUrl = env('R2_PUBLIC_URL');
    const accessKeyId = env('R2_ACCESS_KEY_ID');
    const secretAccessKey = env('R2_SECRET_ACCESS_KEY');

    const missing = [
      ['R2_ENDPOINT', endpoint],
      ['R2_BUCKET', bucket],
      ['R2_PUBLIC_URL', publicUrl],
      ['R2_ACCESS_KEY_ID', accessKeyId],
      ['R2_SECRET_ACCESS_KEY', secretAccessKey],
    ]
      .filter(([, value]) => !value)
      .map(([name]) => name);

    if (missing.length) {
      throw new Error(
        `Cloudflare R2 upload is enabled but required environment variables are missing: ${missing.join(', ')}`,
      );
    }

    for (const [name, value] of [
      ['R2_ENDPOINT', endpoint],
      ['R2_PUBLIC_URL', publicUrl],
    ]) {
      try {
        if (new URL(value!).protocol !== 'https:') {
          throw new Error();
        }
      } catch {
        throw new Error(`${name} must be a valid HTTPS URL.`);
      }
    }

    uploadConfig.providerOptions = {
      baseUrl: publicUrl!.replace(/\/+$/, ''),
      rootPath: 'uploads',
      s3Options: {
        endpoint,
        region: 'auto',
        forcePathStyle: true,
        credentials: {
          accessKeyId: accessKeyId!,
          secretAccessKey: secretAccessKey!,
        },
        params: {
          Bucket: bucket,
          ACL: undefined,
        },
      },
    };
    uploadConfig.actionOptions = {
      upload: {},
      uploadStream: {},
      delete: {},
    };
  }

  return {
    'users-permissions': {
      config: {
        jwtManagement: 'refresh',
        sessions: {
          httpOnly: true,
        },
      },
    },
    upload: { config: uploadConfig },
  };
};

export default config;
