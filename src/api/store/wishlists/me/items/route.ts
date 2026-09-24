import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { WISHLIST_MODULE } from "../../../../../modules/wishlist"
import WishlistModuleService from "../../../../../modules/wishlist/service"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const customerId = (req as any).auth_context?.actor_id

  if (!customerId) {
    return res.status(401).json({ message: "Unauthorized customer" })
  }

  const { product_id, variant_id } = (req.body || {}) as { product_id?: string; variant_id?: string }

  if (!product_id) {
    return res.status(400).json({ message: "product_id is required" })
  }

  // Validate that the product actually exists in the store catalog
  try {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: products } = await query.graph({
      entity: "product",
      fields: ["id"],
      filters: { id: product_id },
    })
    if (!products || products.length === 0) {
      return res.status(404).json({ message: `Product with ID ${product_id} not found` })
    }
  } catch (err: any) {
    console.warn("[WishlistMeItems] product validation error:", err?.message || err)
    return res.status(404).json({ message: `Product with ID ${product_id} not found` })
  }

  const wishlistModuleService: WishlistModuleService = req.scope.resolve(WISHLIST_MODULE)

  let [wishlist] = await wishlistModuleService.listWishlists(
    { customer_id: customerId },
    { relations: ["items"] }
  )

  if (!wishlist) {
    wishlist = await wishlistModuleService.createWishlists({
      customer_id: customerId,
    })
    wishlist.items = []
  }

  const existingItem = wishlist.items?.find((i) => i.product_id === product_id)

  if (!existingItem) {
    try {
      await wishlistModuleService.createWishlistItems({
        wishlist_id: wishlist.id,
        wishlist: wishlist.id,
        product_id,
        variant_id: variant_id || null,
      } as any)
    } catch {
      // Idempotent: ignore duplicate error if race condition occurred
    }
  }

  const [updatedWishlist] = await wishlistModuleService.listWishlists(
    { customer_id: customerId },
    { relations: ["items"] }
  )

  return res.json({ wishlist: updatedWishlist })
}
