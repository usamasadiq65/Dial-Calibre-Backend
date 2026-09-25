const path = require("path");

// Load .env if present (e.g. in local/staging runs) before directory change
try {
  require("dotenv").config({ path: path.resolve(__dirname, ".env") });
} catch (_) {}

// Ensure production environment and server worker mode for Vercel
process.env.NODE_ENV = process.env.NODE_ENV || "production";
process.env.MEDUSA_WORKER_MODE = process.env.MEDUSA_WORKER_MODE || "server";

// Medusa in production resolves relative paths and assets from the generated .medusa/server directory
const serverDir = path.resolve(__dirname, ".medusa/server");
process.chdir(serverDir);

const express = require("express");
const loaders = require("@medusajs/medusa/loaders/index").default;

const app = express();

const appPromise = (async () => {
  await loaders({ directory: serverDir, expressApp: app });
  app.get("/health", (_, res) => res.status(200).send("OK"));
  return app;
})().catch((err) => {
  console.error("Failed to load Medusa application:", err);
  throw err;
});

// Standalone execution (local testing or container)
if (require.main === module) {
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 9000;
  const host = process.env.HOST || "0.0.0.0";
  appPromise.then((initializedApp) => {
    initializedApp.listen(port, host, () => {
      console.log(`Medusa server ready on port: ${port}`);
    });
  });
}

// Export request handler for Vercel Node/Fluid execution
module.exports = async (req, res) => {
  const initializedApp = await appPromise;
  return initializedApp(req, res);
};
