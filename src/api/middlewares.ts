import {
  defineMiddlewares,
  authenticate,
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http"

interface RateLimitRecord {
  timestamps: number[]
}

const authIpRateMap = new Map<string, RateLimitRecord>()

const isProd = process.env.NODE_ENV === "production"
const AUTH_LIMIT = isProd ? 15 : 100
const AUTH_WINDOW_MS = 5 * 60 * 1000

function authRateLimiter(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  const ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "127.0.0.1"

  const now = Date.now()
  let record = authIpRateMap.get(ip)

  if (!record) {
    record = { timestamps: [now] }
    authIpRateMap.set(ip, record)
    return next()
  }

  record.timestamps = record.timestamps.filter((ts: number) => now - ts < AUTH_WINDOW_MS)

  if (record.timestamps.length >= AUTH_LIMIT) {
    res.setHeader("Retry-After", Math.ceil(AUTH_WINDOW_MS / 1000))
    return res.status(429).json({
      message: "Too many authentication requests from this IP. Please try again later.",
    })
  }

  record.timestamps.push(now)
  authIpRateMap.set(ip, record)
  next()
}

export default defineMiddlewares({
  routes: [
    {
      matcher: "/auth/*",
      middlewares: [authRateLimiter],
    },
    {
      matcher: "/store/wishlists*",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      matcher: "/store/orders/*/cancel",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
  ],
})
