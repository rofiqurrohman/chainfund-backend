import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { prettyJSON } from "hono/pretty-json";
import dotenv from "dotenv";

import { authMiddleware } from "./middleware/auth.js";
import usersRoutes from "./routes/users.js";
import fundingsRoutes from "./routes/fundings.js";
import investmentsRoutes from "./routes/investments.js";
import dashboardRoutes from "./routes/dashboard.js";
import blockchainRoutes from "./routes/blockchain.js";
import { initEventListeners, logBlockchainConfig } from "./blockchain/index.js";

// Load environment variables
dotenv.config();

// Create Hono app
const app = new Hono();

// Global middleware
app.use("*", logger());
app.use("*", prettyJSON());
app.use(
  "*",
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

// Auth middleware for all /api routes
app.use("/api/*", authMiddleware);

// Health check
app.get("/", (c) => {
  return c.json({
    name: "ChainFund API",
    version: "1.0.0",
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.route("/api/users", usersRoutes);
app.route("/api/fundings", fundingsRoutes);
app.route("/api/investments", investmentsRoutes);
app.route("/api/dashboard", dashboardRoutes);
app.route("/api/blockchain", blockchainRoutes);

// 404 handler
app.notFound((c) => {
  return c.json({ error: "Not Found" }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error("❌ Server error:", err);
  return c.json(
    {
      error: "Internal Server Error",
      message: process.env.NODE_ENV === "development" ? err.message : undefined,
    },
    500,
  );
});

// Start server
const port = parseInt(process.env.PORT || "3001");

console.log(`
🚀 ChainFund API Server
━━━━━━━━━━━━━━━━━━━━━━━
📡 Port: ${port}
🌍 CORS: ${process.env.FRONTEND_URL || "http://localhost:5173"}
⏰ Started: ${new Date().toISOString()}
━━━━━━━━━━━━━━━━━━━━━━━
`);

// Log blockchain configuration
logBlockchainConfig();

// Initialize blockchain event listeners
initEventListeners().catch((err) => {
  console.error("❌ Failed to initialize event listeners:", err);
});

serve({
  fetch: app.fetch,
  port,
});

export default app;
