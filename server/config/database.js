const mongoose = require("mongoose");
const { validateEnvironment } = require("./env");

async function connectDatabase() {
  const config = validateEnvironment();
  if (!config.mongodbUri) throw new Error("MONGODB_URI is required");

  mongoose.set("strictQuery", true);
  mongoose.set("bufferCommands", false);

  await mongoose.connect(config.mongodbUri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: config.production ? 30 : 10,
    minPoolSize: 0,
    maxIdleTimeMS: 30000,
    autoIndex: !config.production,
    autoCreate: !config.production,
    ...(config.production ? { tls: true } : {})
  });

  process.stdout.write(JSON.stringify({
    level: "info",
    event: "database.connected",
    environment: config.nodeEnv
  }) + "\n");
}

module.exports = { connectDatabase };
