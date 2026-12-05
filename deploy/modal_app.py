"""Run the Medusa backend as a Modal web server.

Only values from apps/backend/.env are eligible for the production runtime
secret. Local, development, test, and preview env files are never read.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

import modal


REMOTE_ROOT = "/opt/medusa"
APP_DIR = (
    Path(__file__).resolve().parent.parent
    if modal.is_local()
    else Path(f"{REMOTE_ROOT}/apps/backend")
)
MONOREPO_DIR = APP_DIR.parents[1]
PRODUCTION_ENV_FILE = APP_DIR / ".env"
PORT = 9000
TEMPORARY_STOREFRONT_ORIGIN = (
    "https://f-mulbscs-065--dialcalibre-store.us-east.modal.run"
)

PRODUCTION_SECRET_KEYS = (
    "DATABASE_URL",
    "REDIS_URL",
    "JWT_SECRET",
    "COOKIE_SECRET",
    "STORE_CORS",
    "ADMIN_CORS",
    "AUTH_CORS",
    "STORE_URL",
    "S3_FILE_URL",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "S3_REGION",
    "S3_BUCKET",
    "S3_ENDPOINT",
    "S3_PREFIX",
    "S3_CACHE_CONTROL",
    "S3_FORCE_PATH_STYLE",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "SMTP_FROM",
)
REQUIRED_SECRET_KEYS = (
    "DATABASE_URL",
    "REDIS_URL",
    "JWT_SECRET",
    "COOKIE_SECRET",
    "STORE_CORS",
    "ADMIN_CORS",
    "AUTH_CORS",
)


def load_production_secret() -> modal.Secret:
    from dotenv import dotenv_values

    if not PRODUCTION_ENV_FILE.is_file():
        raise RuntimeError(
            f"Missing production env file: {PRODUCTION_ENV_FILE}. "
            "Create it from the production configuration before deploying."
        )

    values = dotenv_values(PRODUCTION_ENV_FILE)
    missing = [key for key in REQUIRED_SECRET_KEYS if not values.get(key)]
    if missing:
        raise RuntimeError(
            "Production env file is missing required keys: " + ", ".join(missing)
        )

    for key in ("JWT_SECRET", "COOKIE_SECRET"):
        value = values[key] or ""
        if len(value) < 32 or value == "supersecret":
            raise RuntimeError(
                f"Production env file has an invalid {key}; use a unique value "
                "with at least 32 characters."
            )

    secret_values = {
        key: values[key]
        for key in PRODUCTION_SECRET_KEYS
        if values.get(key) is not None and values[key] != ""
    }
    store_origins = [
        origin.strip()
        for origin in (secret_values.get("STORE_CORS") or "").split(",")
        if origin.strip()
    ]
    if TEMPORARY_STOREFRONT_ORIGIN not in store_origins:
        store_origins.append(TEMPORARY_STOREFRONT_ORIGIN)
    secret_values["STORE_CORS"] = ",".join(store_origins)
    return modal.Secret.from_dict(secret_values)


if modal.is_local():
    production_secret = load_production_secret()
    custom_domain = os.environ.get("MODAL_CUSTOM_DOMAIN")
else:
    production_secret = modal.Secret.from_dict({})
    custom_domain = None
custom_domains = [custom_domain] if custom_domain else None

excluded_backend_paths = [
    ".env*",
    "**/.env*",
    "node_modules",
    "**/node_modules",
    ".medusa",
    "**/.medusa",
    "dist",
    "**/dist",
    "build",
    "**/build",
    "uploads",
    "**/uploads",
    "coverage",
    "**/coverage",
]

backend_image = (
    modal.Image.from_registry("node:20-bookworm-slim", add_python="3.12")
    .add_local_file(
        str(MONOREPO_DIR / "package.json"),
        f"{REMOTE_ROOT}/package.json",
        copy=True,
    )
    .add_local_file(
        str(MONOREPO_DIR / "package-lock.json"),
        f"{REMOTE_ROOT}/package-lock.json",
        copy=True,
    )
    .add_local_file(
        str(MONOREPO_DIR / "apps/storefront/package.json"),
        f"{REMOTE_ROOT}/apps/storefront/package.json",
        copy=True,
    )
    .add_local_dir(
        str(APP_DIR),
        f"{REMOTE_ROOT}/apps/backend",
        copy=True,
        ignore=excluded_backend_paths,
    )
    .run_commands(
        f"cd {REMOTE_ROOT} && npm ci --workspace=@dtc/backend",
        # The Admin dashboard inlines its auth mode into the built assets.
        f"cd {REMOTE_ROOT} && ADMIN_AUTH_TYPE=jwt npm run build --workspace=@dtc/backend",
    )
)

app = modal.App("dialcalibre-medusa-backend")


@app.function(
    image=backend_image,
    secrets=[production_secret],
    env={
        "NODE_ENV": "production",
        "PORT": str(PORT),
        "MEDUSA_WORKER_MODE": "shared",
        "ADMIN_AUTH_TYPE": "jwt",
    },
    min_containers=1,
    max_containers=1,
)
@modal.concurrent(max_inputs=100)
@modal.web_server(
    PORT,
    startup_timeout=600,
    custom_domains=custom_domains,
)
def medusa_api() -> None:
    process = subprocess.Popen(
        ["node", "server.js"],
        cwd=APP_DIR,
        env=os.environ.copy(),
    )
    if process.poll() is not None:
        raise RuntimeError(
            f"Medusa exited during startup with status {process.returncode}"
        )
