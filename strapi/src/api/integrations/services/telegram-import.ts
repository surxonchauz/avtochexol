import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import type { Core } from '@strapi/strapi';

type JsonRecord = Record<string, unknown>;

type PendingImport = {
  documentId: string;
  externalId: string;
  externalUrl?: string | null;
  caption?: string | null;
  contentKind?: 'article' | 'project' | 'video' | null;
  mediaGroupId?: string | null;
  mediaType?: string | null;
  telegramFileId?: string | null;
  telegramFileName?: string | null;
  telegramFileMimeType?: string | null;
  telegramThumbnailFileId?: string | null;
  lastSyncedAt?: string | null;
  externalPublishedAt?: string | null;
};

type UploadedMedia = { id: number; url: string };
type UploadService = {
  upload(input: {
    data: { fileInfo: { name: string; alternativeText: string } };
    files: Array<{
      filepath: string;
      originalFilename: string;
      mimetype: string;
      size: number;
    }>;
  }): Promise<UploadedMedia[]>;
};

const maxTelegramFileSize = 20 * 1024 * 1024;
const settleMilliseconds = 20_000;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function telegramHashtags(text: string) {
  return Array.from(new Set(text.match(/#[\p{L}\p{N}_]+/gu) ?? []));
}

function cleanCaption(caption: string) {
  return caption.replace(/#[\p{L}\p{N}_]+/gu, '').trim();
}

export function telegramContentKind(
  hashtags: string[],
): 'article' | 'project' | 'video' | null {
  const mappings = [
    ['SOCIAL_ARTICLE_HASHTAG', 'article'],
    ['SOCIAL_PROJECT_HASHTAG', 'project'],
    ['SOCIAL_VIDEO_HASHTAG', 'video'],
  ] as const;

  for (const [environmentKey, kind] of mappings) {
    const configured = process.env[environmentKey]?.replace(/^#/, '').toLowerCase();
    if (configured && hashtags.some((tag) => tag.slice(1).toLowerCase() === configured)) {
      return kind;
    }
  }
  return null;
}

function contentTitle(caption: string, fallback: string) {
  const title = cleanCaption(caption).split('\n')[0]?.trim().slice(0, 140);
  return title || fallback;
}

function contentDescription(caption: string) {
  return cleanCaption(caption).split('\n').slice(1).join('\n').trim();
}

function slugFor(entry: PendingImport) {
  const suffix = entry.externalId.replace(/^telegram-/, '').replace(/[^a-zA-Z0-9-]/g, '-');
  return `telegram-${suffix}`.slice(0, 200);
}

async function telegramFilePath(token: string, fileId: string) {
  const response = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ file_id: fileId }),
    signal: AbortSignal.timeout(20_000),
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    !isRecord(result) ||
    result.ok !== true ||
    !isRecord(result.result) ||
    typeof result.result.file_path !== 'string'
  ) {
    throw new Error('Telegram fayl manzilini olishda xato yuz berdi.');
  }
  if (
    typeof result.result.file_size === 'number' &&
    result.result.file_size > maxTelegramFileSize
  ) {
    throw new Error('Telegram orqali yuklanadigan fayl 20 MB dan oshmasligi kerak.');
  }
  return result.result.file_path;
}

async function uploadTelegramFile(
  strapi: Core.Strapi,
  token: string,
  fileId: string,
  originalName: string | null | undefined,
  mimeType: string | null | undefined,
  alternativeText: string,
): Promise<UploadedMedia> {
  const filePath = await telegramFilePath(token, fileId);
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Telegram media faylini yuklab bo‘lmadi (HTTP ${response.status}).`);
  }
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length === 0 || data.length > maxTelegramFileSize) {
    throw new Error('Telegram media faylining hajmi yaroqsiz yoki 20 MB dan katta.');
  }

  const responseType = response.headers.get('content-type')?.split(';')[0];
  const safeMimeType = mimeType || responseType || 'application/octet-stream';
  const allowedMimeType = safeMimeType.startsWith('image/')
    ? safeMimeType !== 'image/svg+xml'
    : safeMimeType.startsWith('video/');
  if (!allowedMimeType) {
    throw new Error(`Telegram media turi saytga yuklash uchun qo‘llanmaydi: ${safeMimeType}.`);
  }

  const sourceName = basename(originalName || filePath);
  const extension = extname(sourceName) || (safeMimeType.startsWith('video/') ? '.mp4' : '.jpg');
  const baseName = sourceName.slice(0, sourceName.length - extname(sourceName).length);
  const fileName = `${Date.now()}-${baseName.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
  const workDirectory = await mkdtemp(join(tmpdir(), 'telegram-media-'));
  const filepath = join(workDirectory, `${fileName}${extension}`);

  try {
    await writeFile(filepath, data);
    const fileStats = await stat(filepath);
    const uploadService = strapi.plugin('upload').service('upload') as UploadService;
    const [uploaded] = await uploadService.upload({
      data: {
        fileInfo: {
          name: fileName,
          alternativeText,
        },
      },
      files: [{
        filepath,
        originalFilename: `${fileName}${extension}`,
        mimetype: safeMimeType,
        size: fileStats.size,
      }],
    });
    if (!uploaded) {
      throw new Error('Telegram media faylini Strapi kutubxonasiga yuklab bo‘lmadi.');
    }
    return uploaded;
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}

function isReady(entry: PendingImport, cutoff: number) {
  const timestamp = entry.lastSyncedAt ? Date.parse(entry.lastSyncedAt) : Number.NaN;
  return Number.isFinite(timestamp) && timestamp <= cutoff;
}

async function processImportGroup(strapi: Core.Strapi, entries: PendingImport[]) {
  const ordered = [...entries].sort((a, b) => {
    const aId = Number(a.externalId.split('-').at(-1));
    const bId = Number(b.externalId.split('-').at(-1));
    return aId - bId;
  });
  const captionEntry = ordered.find((entry) => entry.caption?.trim());
  const caption = captionEntry?.caption?.trim() ?? '';
  const kind = telegramContentKind(telegramHashtags(caption)) ??
    ordered.find((entry) => entry.contentKind)?.contentKind;
  if (!kind) {
    await Promise.all(ordered.map((entry) =>
      strapi.documents('api::social-post.social-post').update({
        documentId: entry.documentId,
        data: { telegramImportStatus: 'ignored' },
      })
    ));
    return;
  }

  await Promise.all(ordered.map((entry) =>
    strapi.documents('api::social-post.social-post').update({
      documentId: entry.documentId,
      data: { telegramImportStatus: 'processing', contentKind: kind },
    })
  ));

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN sozlanmagan.');
  }

  const uploaded = new Map<string, UploadedMedia>();
  for (const entry of ordered) {
    if (!entry.telegramFileId || uploaded.has(entry.telegramFileId)) continue;
    const mimeType = entry.telegramFileMimeType || null;
    const file = await uploadTelegramFile(
      strapi,
      token,
      entry.telegramFileId,
      entry.telegramFileName,
      mimeType,
      contentTitle(caption, 'Telegram media'),
    );
    uploaded.set(entry.telegramFileId, file);
  }

  const publishedAt = captionEntry?.externalPublishedAt || new Date().toISOString();
  const title = contentTitle(caption, `Telegram ${kind} ${publishedAt.slice(0, 10)}`);
  const description = contentDescription(caption);
  const documentSlug = slugFor(ordered[0]);
  const firstUrl = captionEntry?.externalUrl || ordered[0].externalUrl || null;
  let createdDocumentId: string;

  if (kind === 'article') {
    const cover = ordered.find((entry) =>
      entry.telegramFileId &&
      (entry.telegramFileMimeType?.startsWith('image/') || entry.mediaType === 'IMAGE')
    );
    const coverId = cover?.telegramFileId ? uploaded.get(cover.telegramFileId)?.id : undefined;
    const article = await strapi.documents('api::article.article').create({
      status: 'published',
      data: {
        title,
        slug: documentSlug,
        excerpt: (description || cleanCaption(caption)).slice(0, 300),
        body: description || title,
        ...(coverId ? { cover: coverId } : {}),
        hashtags: telegramHashtags(caption),
        publishToTelegram: false,
        telegramPermalink: firstUrl,
      },
    });
    createdDocumentId = article.documentId;
  } else if (kind === 'project') {
    const images = ordered.filter((entry) =>
      entry.telegramFileId &&
      (entry.telegramFileMimeType?.startsWith('image/') ||
        entry.mediaType === 'IMAGE')
    );
    const imageIds = images
      .map((entry) => entry.telegramFileId ? uploaded.get(entry.telegramFileId)?.id : undefined)
      .filter((id): id is number => id !== undefined);
    if (imageIds.length === 0) {
      throw new Error('Loyiha uchun kamida bitta rasm yuboring.');
    }
    const project = await strapi.documents('api::project.project').create({
      status: 'published',
      data: {
        title,
        slug: documentSlug,
        description: description || cleanCaption(caption),
        ...(imageIds.length > 1 ? { beforeImage: imageIds[0] } : {}),
        afterImage: imageIds.length > 1 ? imageIds[1] : imageIds[0],
        ...(imageIds.length > 2 ? { gallery: imageIds.slice(2) } : {}),
        hashtags: telegramHashtags(caption),
      },
    });
    createdDocumentId = project.documentId;
  } else {
    const videoEntry = ordered.find((entry) =>
      entry.telegramFileId &&
      (entry.telegramFileMimeType?.startsWith('video/') || entry.mediaType === 'VIDEO')
    );
    if (!videoEntry?.telegramFileId) {
      throw new Error('Video bo‘limi uchun Telegram postida video fayl bo‘lishi kerak.');
    }
    const video = uploaded.get(videoEntry.telegramFileId);
    if (!video) {
      throw new Error('Telegram videosi Strapi kutubxanasiga yuklanmadi.');
    }
    const thumbnailEntry = ordered.find((entry) =>
      entry.telegramThumbnailFileId && entry.telegramThumbnailFileId !== videoEntry.telegramFileId
    );
    let thumbnailId: number | undefined;
    if (thumbnailEntry?.telegramThumbnailFileId) {
      const thumbnail = await uploadTelegramFile(
        strapi,
        token,
        thumbnailEntry.telegramThumbnailFileId,
        null,
        'image/jpeg',
        `${title} muqova`,
      );
      thumbnailId = thumbnail.id;
    }
    const videoDocument = await strapi.documents('api::video.video').create({
      status: 'published',
      data: {
        title,
        slug: documentSlug,
        description: description || cleanCaption(caption),
        video: video.id,
        ...(thumbnailId ? { thumbnail: thumbnailId } : {}),
      },
    });
    createdDocumentId = videoDocument.documentId;
  }

  await Promise.all(ordered.map((entry) => {
    const file = entry.telegramFileId ? uploaded.get(entry.telegramFileId) : undefined;
    return strapi.documents('api::social-post.social-post').update({
      documentId: entry.documentId,
      data: {
        telegramImportStatus: 'imported',
        telegramImportedDocumentId: createdDocumentId,
        ...(file ? { mediaUrl: file.url } : {}),
        ...(captionEntry ? { caption } : {}),
        lastSyncedAt: new Date().toISOString(),
      },
    });
  }));
  strapi.log.info(`Telegram ${kind} imported (${createdDocumentId}).`);
}

export async function processTelegramImports(strapi: Core.Strapi) {
  const cutoff = Date.now() - settleMilliseconds;
  const candidates = await strapi.documents('api::social-post.social-post').findMany({
    filters: {
      platform: 'telegram',
      telegramImportStatus: 'pending',
      lastSyncedAt: { $lt: new Date(cutoff).toISOString() },
    },
    status: 'published',
    fields: [
      'documentId',
      'externalId',
      'externalUrl',
      'caption',
      'contentKind',
      'mediaGroupId',
      'mediaType',
      'telegramFileId',
      'telegramFileName',
      'telegramFileMimeType',
      'telegramThumbnailFileId',
      'lastSyncedAt',
      'externalPublishedAt',
    ],
    pagination: { page: 1, pageSize: 50 },
  }) as PendingImport[];

  const processed = new Set<string>();
  for (const candidate of candidates) {
    const key = candidate.mediaGroupId
      ? `group:${candidate.mediaGroupId}`
      : `item:${candidate.documentId}`;
    if (processed.has(key)) continue;
    processed.add(key);

    const group = candidate.mediaGroupId
      ? await strapi.documents('api::social-post.social-post').findMany({
          filters: {
            platform: 'telegram',
            mediaGroupId: candidate.mediaGroupId,
            telegramImportStatus: 'pending',
          },
          status: 'published',
          fields: [
            'documentId',
            'externalId',
            'externalUrl',
            'caption',
            'contentKind',
            'mediaGroupId',
            'mediaType',
            'telegramFileId',
            'telegramFileName',
            'telegramFileMimeType',
            'telegramThumbnailFileId',
            'lastSyncedAt',
            'externalPublishedAt',
          ],
          pagination: { page: 1, pageSize: 20 },
        }) as PendingImport[]
      : [candidate];

    if (!group.length || group.some((entry) => !isReady(entry, cutoff))) continue;
    try {
      await processImportGroup(strapi, group);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      await Promise.all(group.map((entry) =>
        strapi.documents('api::social-post.social-post').update({
          documentId: entry.documentId,
          data: {
            telegramImportStatus: 'failed',
            telegramImportError: message.slice(0, 1000),
          },
        })
      ));
      strapi.log.error(`Telegram content import failed (${candidate.externalId}): ${message}`);
    }
  }
}
