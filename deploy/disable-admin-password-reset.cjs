const fs = require("node:fs")
const path = require("node:path")

const dashboardEntry = require.resolve("@medusajs/dashboard")
const dashboardDist = path.dirname(dashboardEntry)

function findSingleFile(globPrefix, predicate, description) {
  const matches = fs
    .readdirSync(dashboardDist)
    .filter((file) => file.startsWith(globPrefix) && file.endsWith(".mjs"))
    .filter((file) => predicate(fs.readFileSync(path.join(dashboardDist, file), "utf8")))

  if (matches.length !== 1) {
    throw new Error(
      `Expected one Medusa dashboard module for ${description}; found ${matches.length}.`
    )
  }

  return path.join(dashboardDist, matches[0])
}

function replaceOnce(source, pattern, replacement, description) {
  const updated = source.replace(pattern, replacement)
  if (updated === source) {
    throw new Error(`Could not disable admin password reset: ${description} was not found.`)
  }
  return updated
}

const loginMarker = "/* admin-password-reset-link-removed */"
const loginPath = findSingleFile(
  "login-",
  () => true,
  "the login reset link"
)
let login = fs.readFileSync(loginPath, "utf8")
if (!login.includes(loginMarker)) {
  if (login.includes("login.forgotPassword")) {
    login = replaceOnce(
      login,
      /    \/\* @__PURE__ \*\/ jsx\d*\("span", \{ className: "text-ui-fg-muted txt-small my-6", children: \/\* @__PURE__ \*\/ jsx\d*\([\s\S]*?i18nKey: "login\.forgotPassword"[\s\S]*?\n    \) \}\)/,
      `    ${loginMarker}\n    null,`,
      "the login reset link"
    )
    fs.writeFileSync(loginPath, login)
  } else if (!login.includes("reset-password-link")) {
    login += `\n${loginMarker}\n`
    fs.writeFileSync(loginPath, login)
  } else {
    throw new Error("Could not disable admin password reset: unexpected login module structure.")
  }
}

const routeMarker = "/* admin-password-reset-route-removed */"
const routesPath = findSingleFile(
  "chunk-",
  (source) =>
    source.includes('path: "/reset-password"') ||
    source.includes(routeMarker) ||
    (source.includes('path: "/invite"') && source.includes('path: "/login"')),
  "the reset-password route"
)
let routes = fs.readFileSync(routesPath, "utf8")
if (!routes.includes(routeMarker)) {
  if (routes.includes('path: "/reset-password"')) {
    routes = replaceOnce(
      routes,
      /            \{\n              path: "\/reset-password",\n              lazy: \(\) => import\("\.\/reset-password-[^"]+\.mjs"\),\n              handle: \{\n                breadcrumb: \(\) => t\("resetPassword\.title"\)\n              \}\n            \},\n/,
      `            ${routeMarker}\n`,
      "the reset-password route"
    )
  } else {
    routes += `\n${routeMarker}\n`
  }
  fs.writeFileSync(routesPath, routes)
}

console.log("Removed the Medusa admin password reset link and route from the dashboard build.")
