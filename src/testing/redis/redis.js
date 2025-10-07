import { createClient } from "redis";
import { createAdapter } from "@socket.io/redis-adapter";

let redis, pubClient, subClient;

export async function initRedis(io) {
  try {
    if (!redis) {
      redis = createClient({
        url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
        socket: {
    family: 4, // force IPv4
    reconnectStrategy: retries => Math.min(retries * 50, 2000),
  }
      });

      redis.on("error", (err) => console.error("❌ Redis Client Error:", err.message));
      redis.on("connect", () => console.log("🔗 Redis connected"));
      redis.on("reconnecting", () => console.log("♻️ Redis reconnecting..."));

      await redis.connect();
    }

    // Ensure pub/sub clients exist
    if (!pubClient || !subClient) {
      pubClient = redis.duplicate();
      subClient = redis.duplicate();

      pubClient.on("error", (err) => console.error("❌ PubClient Error:", err));
      subClient.on("error", (err) => console.error("❌ SubClient Error:", err));

      await Promise.all([pubClient.connect(), subClient.connect()]);
    }

    // Attach adapter once
    io.adapter(createAdapter(pubClient, subClient));

    console.log("✅ Redis + Socket.IO adapter ready");
  } catch (err) {
    console.error("🚨 Redis init failed:", err);
    process.exit(1);
  }
}

export { redis, pubClient, subClient };
export default redis;
