import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { WISHLIST_MODULE } from "../../../../modules/wishlist"
import WishlistModuleService from "../../../../modules/wishlist/service"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const customerId = (req as any).auth_context?.actor_id

  if (!customerId) {
    return res.status(401).json({ message: "Unauthorized customer" })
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

  if (wishlist && Array.isArray(wishlist.items) && wishlist.items.length > 0) {
    try {
      const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
      const productIds = wishlist.items.map((i) => i.product_id).filter(Boolean)
      if (productIds.length > 0) {
        const { data: products } = await query.graph({
          entity: "product",
          fields: [
            "id",
            "title",
            "handle",
            "thumbnail",
            "metadata",
            "variants.*",
            "variants.price_set.prices.*",
            "collection.*",
            "images.*",
          ],
          filters: { id: productIds },
        })
        const productMap = new Map((products || []).map((p: any) => [p.id, p]))
        wishlist.items = wishlist.items.map((item) => ({
          ...item,
          product: productMap.get(item.product_id) || null,
        })) as any
      }
    } catch (enrichErr) {
      console.warn("[WishlistRoute] Could not enrich wishlist items with products:", enrichErr)
    }
  }

  return res.json({ wishlist })
}
