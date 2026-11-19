import type { Core } from '@strapi/strapi';

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const graphVersion = () => {
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION;
  if (!version || !/^v\d+\.\d+$/.test(version)) {
    throw new Error('INSTAGRAM_GRAPH_API_VERSION sozlanmagan yoki noto‘g‘ri.');
  }
  return version;
};

const graphBase = () => `https://graph.facebook.com/${graphVersion()}`;

async function graphRequest(url: URL, init?: RequestInit): Promise<JsonRecord> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const data: unknown = await response.json();
  if (!response.ok || !isRecord(data) || 'error' in data) {
    const graphError =
      isRecord(data) && isRecord(data.error) && typeof data.error.message === 'string'
        ? data.error.message
        : `HTTP ${response.status}`;
    throw new Error(`Instagram Graph API so‘rovi bajarilmadi: ${graphError}`);
  }
  return data;
}

function graphUrl(path: string, params: Record<string, string>) {
  const url = new URL(`${graphBase()}/${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

function extractMediaUrl(value: unknown): string | null {
  if (!isRecord(value) || typeof value.url !== 'string') {
    return null;
  }
  const rawUrl = value.url.startsWith('/')
    ? `${process.env.STRAPI_PUBLIC_URL?.replace(/\/+$/, '') ?? ''}${value.url}`
    : value.url;
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Instagram uchun media manzili ochiq HTTPS bo‘lishi kerak.');
  }
  return parsed.toString();
}

async function createMediaContainer(
  accountId: string,
  token: string,
  params: Record<string, string>
): Promise<string> {
  const form = new URLSearchParams({ ...params, access_token: token });
  const response = await graphRequest(new URL(`${graphBase()}/${accountId}/media`), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (typeof response.id !== 'string') {
    throw new Error('Instagram media container identifikatori qaytmadi.');
  }
  return response.id;
}

async function waitForMediaContainer(containerId: string, token: string) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await graphRequest(
      graphUrl(containerId, { fields: 'status_code,status', access_token: token })
    );
    if (response.status_code === 'FINISHED') {
      return;
    }
    if (response.status_code === 'ERROR' || response.status_code === 'EXPIRED') {
      throw new Error(
        typeof response.status === 'string'
          ? `Instagram media tayyorlanmadi: ${response.status}`
          : 'Instagram media tayyorlanmadi.'
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error('Instagram media tayyorlash vaqti tugadi.');
}

async function publishContainer(containerId: string, accountId: string, token: string) {
  const form = new URLSearchParams({
    creation_id: containerId,
    access_token: token,
  });
  const response = await graphRequest(new URL(`${graphBase()}/${accountId}/media_publish`), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (typeof response.id !== 'string') {
    throw new Error('Instagram post identifikatori qaytmadi.');
  }

  const post = await graphRequest(
    graphUrl(response.id, { fields: 'permalink', access_token: token })
  );
  return {
    id: response.id,
    permalink: typeof post.permalink === 'string' ? post.permalink : '',
  };
}

async function publishProject(
  accountId: string,
  token: string,
  project: JsonRecord
) {
  const before = extractMediaUrl(project.beforeImage);
  const after = extractMediaUrl(project.afterImage);
  if (!before || !after) {
    throw new Error('Instagram oldin/keyin carousel uchun oldin va keyin rasmlari kerak.');
  }

  const children = await Promise.all(
    [before, after].map((imageUrl) =>
      createMediaContainer(accountId, token, {
        image_url: imageUrl,
        is_carousel_item: 'true',
      })
    )
  );
  const projectHashtags = Array.isArray(project.hashtags)
    ? project.hashtags.filter((tag): tag is string => typeof tag === 'string')
    : [];
  const caption = [
    project.title,
    project.description,
    projectHashtags.join(' '),
  ]
    .filter((value) => typeof value === 'string' && value.trim())
    .join('\n\n')
    .slice(0, 2200);
  const containerId = await createMediaContainer(accountId, token, {
    media_type: 'CAROUSEL',
    children: children.join(','),
    caption,
  });
  await waitForMediaContainer(containerId, token);
  return publishContainer(containerId, accountId, token);
}

async function publishVideo(accountId: string, token: string, video: JsonRecord) {
  const mediaUrl = extractMediaUrl(video.video);
  const directUrl =
    mediaUrl ??
    (typeof video.videoUrl === 'string' ? new URL(video.videoUrl).toString() : null);
  if (!directUrl || new URL(directUrl).protocol !== 'https:') {
    throw new Error('Instagram Reels uchun ochiq HTTPS video kerak.');
  }

  const containerId = await createMediaContainer(accountId, token, {
    media_type: 'REELS',
    video_url: directUrl,
    caption: [video.title, video.description]
      .filter((value) => typeof value === 'string' && value.trim())
      .join('\n\n')
      .slice(0, 2200),
    share_to_feed: 'true',
  });
  await waitForMediaContainer(containerId, token);
  return publishContainer(containerId, accountId, token);
}

function parseHashtagConfig(value: string) {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [rawTag, rawKind] = entry.split(':');
      const tag = rawTag.replace(/^#/, '').toLowerCase();
      const kind = rawKind?.trim();
      if (!tag || !['project', 'article', 'video'].includes(kind ?? '')) {
        return null;
      }
      return { tag, kind: kind as 'project' | 'article' | 'video' };
    })
    .filter((entry): entry is { tag: string; kind: 'project' | 'article' | 'video' } =>
      Boolean(entry)
    );
}

export async function syncInstagramHashtags(strapi: Core.Strapi) {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  const configuredTags = process.env.INSTAGRAM_HASHTAGS;
  if (!token || !accountId || !configuredTags || !process.env.INSTAGRAM_GRAPH_API_VERSION) {
    return;
  }

  const tagConfig = parseHashtagConfig(configuredTags);
  if (tagConfig.length === 0) {
    strapi.log.warn('Instagram hashtag sync: INSTAGRAM_HASHTAGS da yaroqli tag topilmadi.');
    return;
  }

  for (const { tag, kind } of tagConfig) {
    try {
      const search = await graphRequest(
        graphUrl('ig_hashtag_search', {
          user_id: accountId,
          q: tag,
          access_token: token,
        })
      );
      const results = Array.isArray(search.data) ? search.data : [];
      const hashtagId = isRecord(results[0]) ? results[0].id : null;
      if (typeof hashtagId !== 'string') {
        strapi.log.warn(`Instagram hashtag sync: #${tag} uchun hashtag ID topilmadi.`);
        continue;
      }

      const mediaResponse = await graphRequest(
        graphUrl(`${hashtagId}/recent_media`, {
          user_id: accountId,
          fields:
            'id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,children{media_type,media_url,thumbnail_url}',
          limit: '25',
          access_token: token,
        })
      );
      const media = Array.isArray(mediaResponse.data) ? mediaResponse.data : [];

      for (const item of media) {
        if (!isRecord(item) || typeof item.id !== 'string') {
          continue;
        }

        const existing = await strapi.documents('api::social-post.social-post').findFirst({
          filters: { platform: 'instagram', externalId: item.id },
          status: 'published',
          fields: ['documentId'],
        });
        if (existing) {
          continue;
        }

        const children = isRecord(item.children) && Array.isArray(item.children.data)
          ? item.children.data
          : [];
        const mediaUrls = children
          .filter(isRecord)
          .map((child) =>
            typeof child.media_url === 'string' ? child.media_url : null
          )
          .filter((url): url is string => url !== null);
        const timestamp =
          typeof item.timestamp === 'string' && !Number.isNaN(Date.parse(item.timestamp))
            ? new Date(item.timestamp).toISOString()
            : null;
        const hashtags = Array.from(
          new Set(
            (typeof item.caption === 'string' ? item.caption.match(/#[\p{L}\p{N}_]+/gu) : []) ??
              [`#${tag}`]
          )
        );

        await strapi.documents('api::social-post.social-post').create({
          status: 'published',
          data: {
            platform: 'instagram',
            externalId: item.id,
            externalUrl: typeof item.permalink === 'string' ? item.permalink : null,
            caption: typeof item.caption === 'string' ? item.caption : '',
            mediaType:
              item.media_type === 'IMAGE' ||
              item.media_type === 'VIDEO' ||
              item.media_type === 'CAROUSEL_ALBUM'
                ? item.media_type
                : 'OTHER',
            mediaUrl: typeof item.media_url === 'string' ? item.media_url : null,
            mediaUrls,
            thumbnailUrl:
              typeof item.thumbnail_url === 'string' ? item.thumbnail_url : null,
            hashtags,
            contentKind: kind,
            externalPublishedAt: timestamp,
            lastSyncedAt: new Date().toISOString(),
          },
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      strapi.log.error(`Instagram hashtag sync (#${tag}) bajarilmadi: ${message}`);
    }
  }
}

export async function processInstagramPublications(strapi: Core.Strapi) {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  if (!token || !accountId || !process.env.INSTAGRAM_GRAPH_API_VERSION) {
    return;
  }

  const projectDocuments = await strapi.documents('api::project.project').findMany({
    filters: {
      publishToInstagram: true,
      instagramPublishAttempts: { $lt: 3 },
      instagramPublishStatus: { $ne: 'published' },
    },
    status: 'published',
    populate: { beforeImage: true, afterImage: true },
    pagination: { page: 1, pageSize: 10 },
  });

  for (const project of projectDocuments) {
    await strapi.documents('api::project.project').update({
      documentId: project.documentId,
      data: {
        instagramPublishAttempts: (project.instagramPublishAttempts ?? 0) + 1,
        instagramPublishStatus: 'pending',
      },
    });
    try {
      const publication = await publishProject(accountId, token, project);
      await strapi.documents('api::project.project').update({
        documentId: project.documentId,
        data: {
          instagramPublishStatus: 'published',
          instagramLastError: null,
          instagramPermalink: publication.permalink,
          socialPublishedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      strapi.log.error(`Instagram project publish failed (${project.documentId}): ${message}`);
      await strapi.documents('api::project.project').update({
        documentId: project.documentId,
        data: { instagramPublishStatus: 'failed', instagramLastError: message.slice(0, 1000) },
      });
    }
  }

  const videoDocuments = await strapi.documents('api::video.video').findMany({
    filters: {
      publishToInstagram: true,
      instagramPublishAttempts: { $lt: 3 },
      instagramPublishStatus: { $ne: 'published' },
    },
    status: 'published',
    populate: { video: true },
    pagination: { page: 1, pageSize: 10 },
  });

  for (const video of videoDocuments) {
    await strapi.documents('api::video.video').update({
      documentId: video.documentId,
      data: {
        instagramPublishAttempts: (video.instagramPublishAttempts ?? 0) + 1,
        instagramPublishStatus: 'pending',
      },
    });
    try {
      const publication = await publishVideo(accountId, token, video);
      await strapi.documents('api::video.video').update({
        documentId: video.documentId,
        data: {
          instagramPublishStatus: 'published',
          instagramLastError: null,
          instagramPermalink: publication.permalink,
          socialPublishedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      strapi.log.error(`Instagram video publish failed (${video.documentId}): ${message}`);
      await strapi.documents('api::video.video').update({
        documentId: video.documentId,
        data: { instagramPublishStatus: 'failed', instagramLastError: message.slice(0, 1000) },
      });
    }
  }
}
