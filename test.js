import { createServer } from "http";
import { Server } from "socket.io";
import { initRedis, redis } from "./src/testing/redis/redis.js"; // adjust path

const httpServer = createServer();
const io = new Server(httpServer, { cors: { origin: "*" } });

async function testRedis() {
  try {
    // Initialize Redis & adapter
    await initRedis(io);

    // At this point, redis is defined and connected
    console.log("🔗 Redis connected ✅");

    // Use the redis client
    await redis.set("test-key", "hello world");
    const value = await redis.get("test-key");
    console.log("✅ Redis test-key value:", value);

    // Simple Socket.IO test
    io.on("connection", (socket) => {
      console.log("🔌 Client connected:", socket.id);

      socket.on("ping-server", (msg) => {
        console.log("📨 Message from client:", msg);
        socket.emit("pong-server", "PONG!");
      });
    });

    httpServer.listen(5000, () => console.log("🚀 Server running on http://localhost:5000"));
  } catch (err) {
    console.error("❌ Redis test error:", err);
  }
}

testRedis();
