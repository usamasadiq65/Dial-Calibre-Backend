const path = require("path");

// Ensure production environment and server worker mode for Vercel
process.env.NODE_ENV = process.env.NODE_ENV || "production";
process.env.MEDUSA_WORKER_MODE = process.env.MEDUSA_WORKER_MODE || "server";

// Medusa in production resolves relative paths and assets from the generated .medusa/server directory
const serverDir = path.resolve(__dirname, ".medusa/server");
process.chdir(serverDir);

// Delegate directly to the real executable Medusa server entrypoint
const startMedusa = require("@medusajs/medusa/commands/start").default;

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 9000;
const host = process.env.HOST || "0.0.0.0";

// Start the real generated Medusa HTTP server
const serverPromise = startMedusa({
  directory: serverDir,
  port,
  host,
}).catch((err) => {
  console.error("Failed to start Medusa server:", err);
  throw err;
});

// Export request handler for Vercel Serverless / Fluid Compute execution
module.exports = async (req, res) => {
  const { server } = await serverPromise;
  server.emit("request", req, res);
};
