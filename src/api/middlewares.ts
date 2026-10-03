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
const appointmentIpRateMap = new Map<string, RateLimitRecord>()

const isProd = process.env.NODE_ENV === "production"
const AUTH_LIMIT = isProd ? 15 : 100
const AUTH_WINDOW_MS = 5 * 60 * 1000

function authRateLimiter(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
  records = authIpRateMap,
  limit = AUTH_LIMIT,
  windowMs = AUTH_WINDOW_MS,
  message = "Too many authentication requests from this IP. Please try again later."
) {
  const ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "127.0.0.1"

  const now = Date.now()
  let record = records.get(ip)

  if (!record) {
    record = { timestamps: [now] }
    records.set(ip, record)
    return next()
  }

  record.timestamps = record.timestamps.filter((ts: number) => now - ts < windowMs)

  if (record.timestamps.length >= limit) {
    res.setHeader("Retry-After", Math.ceil(windowMs / 1000))
    return res.status(429).json({
      message,
    })
  }

  record.timestamps.push(now)
  records.set(ip, record)
  next()
}

export default defineMiddlewares({
  routes: [
    {
      matcher: "/store/appointments",
      middlewares: [(req, res, next) => authRateLimiter(
        req, res, next, appointmentIpRateMap, isProd ? 5 : 50, 10 * 60 * 1000,
        "Too many appointment requests. Please try again later."
      )],
    },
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
