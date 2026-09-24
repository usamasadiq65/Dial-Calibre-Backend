import { ExecArgs } from "@medusajs/framework/types"
import { updateInventoryLevelsWorkflow } from "@medusajs/core-flows"

export default async function setSingleInventory({ container }: ExecArgs) {
  const query = container.resolve("query")
  const logger = container.resolve("logger")

  logger.info("Checking existing orders and inventory levels...")

  const { data: orders } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "status", "items.*"],
  })

  logger.info(`Found ${orders.length} orders.`)
  const orderedVariantIds = new Set<string>()
  for (const o of orders) {
    for (const item of o.items || []) {
      if (item && (item as any).variant_id) {
        orderedVariantIds.add((item as any).variant_id)
      }
    }
  }

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["id", "title", "product.title", "inventory_items.*"],
  })

  const { data: inventoryLevels } = await query.graph({
    entity: "inventory_level",
    fields: ["id", "inventory_item_id", "location_id", "stocked_quantity", "reserved_quantity"],
  })

  logger.info(`Found ${inventoryLevels.length} inventory levels. Updating to 1 stock (or 0 if ordered)...`)

  // Map inventory_item_id to whether it's ordered
  const inventoryItemOrderedMap = new Map<string, boolean>()
  for (const v of variants) {
    const isOrdered = orderedVariantIds.has(v.id)
    for (const inv of (v as any).inventory_items || []) {
      if (inv.inventory_item_id) {
        inventoryItemOrderedMap.set(inv.inventory_item_id, isOrdered)
      }
    }
  }

  const updates: any[] = []
  for (const lvl of inventoryLevels) {
    const isOrdered = inventoryItemOrderedMap.get(lvl.inventory_item_id) || false
    const targetQuantity = isOrdered ? 0 : 1
    updates.push({
      inventory_item_id: lvl.inventory_item_id,
      location_id: lvl.location_id,
      stocked_quantity: targetQuantity,
    })
  }

  if (updates.length > 0) {
    await updateInventoryLevelsWorkflow(container).run({
      input: {
        updates,
      },
    })
    logger.info(`Successfully set ${updates.length} inventory levels to 1 stock (unique piece).`)
  }

  logger.info("Finished inventory adjustment.")
}
