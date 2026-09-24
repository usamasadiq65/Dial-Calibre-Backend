import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { WISHLIST_MODULE } from "../../../../../../modules/wishlist"
import WishlistModuleService from "../../../../../../modules/wishlist/service"

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const customerId = (req as any).auth_context?.actor_id
  const { id } = req.params

  if (!customerId) {
    return res.status(401).json({ message: "Unauthorized customer" })
  }

  if (!id) {
    return res.status(400).json({ message: "Item ID is required" })
  }

  const wishlistModuleService: WishlistModuleService = req.scope.resolve(WISHLIST_MODULE)

  const [wishlist] = await wishlistModuleService.listWishlists(
    { customer_id: customerId },
    { relations: ["items"] }
  )

  if (wishlist && wishlist.items) {
    const matchingItem = wishlist.items.find(
      (i) => i.id === id || i.product_id === id
    )
    if (matchingItem) {
      await wishlistModuleService.deleteWishlistItems(matchingItem.id)
    }
  }

  const [updatedWishlist] = await wishlistModuleService.listWishlists(
    { customer_id: customerId },
    { relations: ["items"] }
  )

  return res.json({ wishlist: updatedWishlist })
}
