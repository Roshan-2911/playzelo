import { randomUUID } from "crypto";

export async function acquireLock(redis, key, ttl) {
  const lockId = randomUUID();
  const result = await redis.set(key, lockId, "PX", ttl, "NX");
  return result === "OK" ? lockId : null;
}

export async function releaseLock(redis, key, lockId) {
  const script = `
    if redis.call("get", KEYS[1]) == ARGV[1] then
      return redis.call("del", KEYS[1])
    else
      return 0
    end
  `;
  await redis.eval(script, 1, key, lockId);
}
