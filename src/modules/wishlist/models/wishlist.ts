import { model } from "@medusajs/framework/utils"

export const WishlistItem = model.define("wishlist_item", {
  id: model.id().primaryKey(),
  product_id: model.text(),
  variant_id: model.text().nullable(),
  wishlist: model.belongsTo(() => Wishlist, {
    mappedBy: "items",
  }),
}).indexes([
  {
    on: ["product_id"],
  },
  {
    on: ["wishlist_id", "product_id"],
    unique: true,
  },
])

export const Wishlist = model.define("wishlist", {
  id: model.id().primaryKey(),
  customer_id: model.text(),
  items: model.hasMany(() => WishlistItem, {
    mappedBy: "wishlist",
  }),
}).indexes([
  {
    on: ["customer_id"],
    unique: true,
  },
])

