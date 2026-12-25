import Redis from 'ioredis';

let sharedClient = null;

export function getRedisClient() {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  if (!sharedClient) {
    sharedClient = new Redis(url, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      enableOfflineQueue: false,
    });

    sharedClient.on('error', (error) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('Redis cache warning:', error.message);
      }
    });
  }

  return sharedClient;
}

export async function closeRedisClient() {
  if (sharedClient) {
    await sharedClient.quit().catch(() => {});
    sharedClient = null;
  }
}
