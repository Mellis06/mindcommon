require("dotenv").config();

const mongoose = require("mongoose");
const { connectDatabase } = require("./server/config/database");
const { validateEnvironment } = require("./server/config/env");
const { createApp } = require("./server/app");

async function start() {
  const config = validateEnvironment();
  await connectDatabase();

  const app = createApp();
  const server = app.listen(config.port, () => {
    process.stdout.write(JSON.stringify({
      level: "info",
      event: "http.server_started",
      port: config.port,
      environment: config.nodeEnv
    }) + "\n");
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;

    process.stdout.write(JSON.stringify({
      level: "info",
      event: "http.server_shutdown_started",
      signal
    }) + "\n");

    const forceClose = setTimeout(() => {
      server.closeAllConnections?.();
      process.exit(1);
    }, 10000);
    forceClose.unref();

    server.close(async () => {
      clearTimeout(forceClose);
      try {
        await mongoose.disconnect();
        process.exitCode = 0;
      } catch {
        process.exitCode = 1;
      }
    });
    server.closeIdleConnections?.();
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

start().catch((error) => {
  // Do not emit connection strings, exception messages or environment values.
  process.stderr.write(JSON.stringify({
    level: "fatal",
    event: "application.startup_failed",
    errorType: String(error.name || "Error").slice(0, 80)
  }) + "\n");
  process.exit(1);
});
