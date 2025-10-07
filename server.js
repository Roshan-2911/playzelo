import dotenv from "dotenv";
dotenv.config();
import express from "express";
import http from "http";
import { Server } from "socket.io";
import helmet from "helmet";
import cors from "cors";
import hpp from "hpp";
import morgan from "morgan";
import { StatusCodes } from "http-status-codes";
// ✅ Routes
import adminRoutes from "./src/admin/routes/admin.routes.js";
import userRoutes from "./src/common/routes/user.routes.js";
import walletRoutes from "./src/common/routes/wallet.routes.js";
import transactionRoutes from "./src/common/routes/transaction.routes.js";
import kycRoutes from "./src/common/routes/kyc.routes.js";
import connectDB from "./src/config/db.js";
// game
import ludoRoutes from "./src/ludo/routes/ludo.routes.js";
import teenPattiRoutes from "./src/teenpatii/routes/teenpatti.routes.js";
import tableRoutes from "./src/teenpatii/routes/table.routes.js"; 
import gameRoutes from "./src/ludo/routes/game.routes.js";
import lotteryRoutes from "./src/lottery/routes/lottery.routes.js";
import minesRoutes from "./src/mines/routes/mines.routes.js";
import jackpotRoutes from "./src/jackpot/routes/jackpot.routes.js";
import birdshootRoutes from "./src/birdshoot/routes/birdshoot.routes.js";
import birdRoutes from "./src/birdshoot/routes/bird.routes.js";
import stackdiceRoutes from "./src/stakedice/routes/stakedice.routes.js";
import path from "path";
// ✅ Sockets
// import matchMakingSocket from "./sockets/matchMakingSocket.js";
// import { initRedis } from "./src/testing/redis/redis.js";
// import { initTeenPattiSocket } from "./src/teenpatii/sockets/socket.js";

// import registerLudoNamespace from "./src/ludo/sockets/ludoNamespace.js";
// import registerGameSocket from "./src/ludo/sockets/gameSocket.js";

// ✅ Init App
const app = express();
const server = http.createServer(app);

import { fileURLToPath } from "url";
// ✅ Database Connection
connectDB();

const io = new Server(server, {
  cors: {
    origin:"*",
    methods: ["GET", "POST"],
  },
});

// ✅ Redis Adapter
// await initRedis(io);
// await registerLudoNamespace(io);
// await registerGameSocket(io);
// ✅ Ab yaha call karo (io ban chuka hai)
// matchMakingSocket(io);

// ✅ Security & Middleware
app.use(helmet());
app.use(hpp());
app.use(cors({origin: "*"})
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// 👇 Recreate __dirname and __filename in ES Module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(
  "/uploads",
  (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Access-Control-Allow-Origin", "*");
    next();
  },
  express.static(path.join(__dirname, "uploads"))
);

// ✅ Health Check
app.get("/health", (_req, res) =>
  res.json({ ok: true, ts: Date.now(), service: "PlayZelo API" })
);

// ✅ Routes
app.use("/api/admin", adminRoutes);
app.use("/api/user", userRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/kyc",kycRoutes);
// game routess
app.use("/api/ludo", ludoRoutes);
app.use("/api/teenpatti",teenPattiRoutes);
app.use("/api/entryteenpatti", tableRoutes);
app.use("/api/game", gameRoutes);
app.use("/api/lottery", lotteryRoutes);
app.use("/api/mines", minesRoutes);
app.use("/api/jackpot", jackpotRoutes);
app.use("/api/birdshoot", birdshootRoutes);
app.use("/api/bird", birdRoutes);
app.use("/api/stakedice", stackdiceRoutes);

// ✅ Global Error Handler
app.use((err, _req, res, _next) => {
  console.error("🔥 Error:", err.message);
  res
    .status(err.status || StatusCodes.INTERNAL_SERVER_ERROR)
    .json({
      success: false,
      message: err.message || "Internal Server Error",
    });
});

// registerLudoNamespace(io);  
// 🔥 Socket.IO Events (Demo)
// io.on("connection", (socket) => {
//   console.log(`✅ Socket connected: ${socket.id}`);

//   // Teen Patti Socket Init
//   initTeenPattiSocket(io, socket);

//   // Ludo Socket Init
//   // initLudoSocket(io, socket);
//   socket.on("disconnect", () => {
//     console.log(`❌ Socket disconnected: ${socket.id}`);
//   });
// });

// ✅ Start Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});