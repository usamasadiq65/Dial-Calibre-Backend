import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { WISHLIST_MODULE } from "../../../../../modules/wishlist"
import WishlistModuleService from "../../../../../modules/wishlist/service"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const customerId = (req as any).auth_context?.actor_id

  if (!customerId) {
    return res.status(401).json({ message: "Unauthorized customer" })
  }

  const { items } = (req.body || {}) as {
    items?: Array<{ product_id: string; variant_id?: string }>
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

  if (Array.isArray(items) && items.length > 0) {
    const existingProductIds = new Set(
      wishlist.items?.map((i) => i.product_id) || []
    )

    const rawProductIds = items.map((i) => i.product_id).filter(Boolean)
    let validProductIds = new Set<string>()

    if (rawProductIds.length > 0) {
      try {
        const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
        const { data: validProducts } = await query.graph({
          entity: "product",
          fields: ["id"],
          filters: { id: rawProductIds },
        })
        validProductIds = new Set((validProducts || []).map((p: any) => p.id))
      } catch {
        validProductIds = new Set(rawProductIds)
      }
    }

    const itemsToCreate = items
      .filter((i) => i.product_id && validProductIds.has(i.product_id) && !existingProductIds.has(i.product_id))
      .map((i) => ({
        wishlist_id: wishlist.id,
        wishlist: wishlist.id,
        product_id: i.product_id,
        variant_id: i.variant_id || null,
      }))

    if (itemsToCreate.length > 0) {
      try {
        await wishlistModuleService.createWishlistItems(itemsToCreate as any)
      } catch {
        // Idempotent: ignore if already inserted
      }
    }
  }

  const [updatedWishlist] = await wishlistModuleService.listWishlists(
    { customer_id: customerId },
    { relations: ["items"] }
  )

  return res.json({ wishlist: updatedWishlist })
}
