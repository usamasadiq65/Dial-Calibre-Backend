import { loadEnv, defineConfig } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

const isProduction = process.env.NODE_ENV === "production"

if (isProduction) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET === "supersecret") {
    throw new Error(
      "[Production Security Error] JWT_SECRET must be set to a secure string of at least 32 characters in production."
    )
  }
  if (!process.env.COOKIE_SECRET || process.env.COOKIE_SECRET.length < 32 || process.env.COOKIE_SECRET === "supersecret") {
    throw new Error(
      "[Production Security Error] COOKIE_SECRET must be set to a secure string of at least 32 characters in production."
    )
  }
}

const storeCors = process.env.STORE_CORS || "http://localhost:8000"
const adminCors = process.env.ADMIN_CORS || "http://localhost:5173,http://localhost:9000"
const authCors = process.env.AUTH_CORS || `${adminCors},${storeCors}`

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: process.env.REDIS_URL,
    workerMode: (process.env.MEDUSA_WORKER_MODE as "shared" | "worker" | "server") || "shared",
    databaseDriverOptions: {
      connection: {
        ssl: !isProduction && process.env.DATABASE_SSL === "false"
          ? false
          : { rejectUnauthorized: false },
      },
      pool: {
        min: 2,
        max: 10,
        idleTimeoutMillis: 30000,
      },
    },
    http: {
      storeCors,
      adminCors,
      authCors,
      jwtSecret: process.env.JWT_SECRET || "development-temporary-jwt-secret-dial-calibre-local",
      cookieSecret: process.env.COOKIE_SECRET || "development-temporary-cookie-secret-dial-calibre-local",
    }
  },
  modules: [
    {
      resolve: "@medusajs/medusa/event-bus-redis",
      options: {
        redisUrl: process.env.REDIS_URL,
      },
    },
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-s3",
            id: "s3",
            options: {
              file_url: process.env.S3_FILE_URL,
              access_key_id: process.env.S3_ACCESS_KEY_ID,
              secret_access_key: process.env.S3_SECRET_ACCESS_KEY,
              region: process.env.S3_REGION,
              bucket: process.env.S3_BUCKET,
              endpoint: process.env.S3_ENDPOINT,
              prefix: process.env.S3_PREFIX,
              cache_control: process.env.S3_CACHE_CONTROL,
              additional_client_config: {
                forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
              },
            },
          },
        ],
      },
    },
    {
      resolve: "./src/modules/wishlist",
    },
    {
      resolve: "./src/modules/appointment",
    },
  ],
})
