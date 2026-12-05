const DEFAULT_STOREFRONT_URL =
  "https://f-mulbscs-065--dialcalibre-store.us-east.modal.run"

export function getStorefrontUrl() {
  return (process.env.STORE_URL || DEFAULT_STOREFRONT_URL).replace(/\/$/, "")
}
