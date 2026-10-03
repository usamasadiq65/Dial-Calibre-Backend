const fs = require("node:fs")
const path = require("node:path")
const { spawn } = require("node:child_process")

const localEnv = path.resolve(__dirname, "../.env.development.local")
if (!fs.existsSync(localEnv)) {
  throw new Error("Create .env.development.local from .env.development.template before using local development.")
}
process.loadEnvFile(localEnv)
const database = new URL(process.env.DATABASE_URL || "")
if (!["127.0.0.1", "localhost", "[::1]"].includes(database.hostname)) {
  throw new Error("Local Medusa commands require a localhost database URL.")
}
process.env.NODE_ENV = "development"
const cli = require.resolve("@medusajs/cli/cli.js")
const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
})
child.on("exit", (code) => process.exit(code ?? 1))
