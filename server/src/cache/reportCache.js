import { getRedisClient } from './redisClient.js';

const DEFAULT_TTL_SECONDS = 300;

export function getReportCacheKey(userId, date) {
  return `reports:${userId}:${date}`;
}

export function createReportCache({
  getClient = getRedisClient,
  ttlSeconds = DEFAULT_TTL_SECONDS,
} = {}) {
  async function ensureConnected(client) {
    if (!client) return false;
    if (client.status === 'ready') return true;
    if (client.status === 'wait') {
      await client.connect();
      return client.status === 'ready';
    }
    return false;
  }

  return {
    isEnabled() {
      return Boolean(getClient());
    },

    async get(userId, date) {
      try {
        const client = getClient();
        if (!(await ensureConnected(client))) return null;
        const raw = await client.get(getReportCacheKey(userId, date));
        return raw ? JSON.parse(raw) : null;
      } catch (error) {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('Report cache read skipped:', error.message);
        }
        return null;
      }
    },

    async set(userId, date, payload) {
      try {
        const client = getClient();
        if (!(await ensureConnected(client))) return false;
        await client.set(
          getReportCacheKey(userId, date),
          JSON.stringify(payload),
          'EX',
          ttlSeconds
        );
        return true;
      } catch (error) {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('Report cache write skipped:', error.message);
        }
        return false;
      }
    },

    async invalidateUser(userId) {
      try {
        const client = getClient();
        if (!(await ensureConnected(client))) return 0;

        const pattern = `reports:${userId}:*`;
        let cursor = '0';
        let deleted = 0;

        do {
          const [nextCursor, keys] = await client.scan(
            cursor,
            'MATCH',
            pattern,
            'COUNT',
            100
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            deleted += await client.del(...keys);
          }
        } while (cursor !== '0');

        return deleted;
      } catch (error) {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('Report cache invalidation skipped:', error.message);
        }
        return 0;
      }
    },
  };
}
