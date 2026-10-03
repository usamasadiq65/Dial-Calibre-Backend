import { MedusaContainer } from "@medusajs/framework"
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createTaxRegionsWorkflow,
  deleteProductsWorkflow,
  deleteReservationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateInventoryLevelsWorkflow,
  updateProductsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/core-flows"
import fs from "fs"
import path from "path"

function loadWatchData(logger: any): any[] {
  // 1. Allow targeting a specific file via env var e.g. DATA_FILE=watches-2.json
  const targetFile = process.env.DATA_FILE || process.env.WATCH_DATA_FILE
  if (targetFile) {
    const resolvedPath = path.isAbsolute(targetFile)
      ? targetFile
      : path.resolve(process.cwd(), targetFile)
    if (fs.existsSync(resolvedPath)) {
      const raw = fs.readFileSync(resolvedPath, "utf-8")
      const parsed = JSON.parse(raw)
      const list = Array.isArray(parsed) ? parsed : [parsed]
      logger.info(`Loaded ${list.length} watches targeted from ${resolvedPath}`)
      return list
    }
    throw new Error(`Watch data file does not exist: ${resolvedPath}`)
  }

  // 2. Scan data directories for all json files to auto-aggregate batches
  const dataDirs = [
    path.resolve(__dirname, "./data"),
    path.resolve(__dirname, "../data"),
    path.resolve(process.cwd(), "./src/migration-scripts/data"),
    path.resolve(process.cwd(), "../../"),
  ]

  const watchMap = new Map<string, any>()
  let filesLoaded = 0

  for (const dir of dataDirs) {
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f.includes("watch"))
      for (const file of files) {
        const fullPath = path.join(dir, file)
        try {
          const content = fs.readFileSync(fullPath, "utf-8")
          const items = JSON.parse(content)
          if (Array.isArray(items)) {
            items.forEach((item) => {
              if (item && item.handle) {
                watchMap.set(item.handle, item)
              }
            })
            filesLoaded++
          }
        } catch (e: any) {
          // Ignore invalid or empty JSON
        }
      }
    }
  }

  if (watchMap.size > 0) {
    logger.info(`Aggregated ${watchMap.size} unique watches across JSON files found in data directories.`)
    return Array.from(watchMap.values())
  }

  // 3. Fallback direct paths
  const fallbackPaths = [
    path.resolve(__dirname, "./data/watches.json"),
    path.resolve(process.cwd(), "./src/migration-scripts/data/watches.json"),
    path.resolve(process.cwd(), "../../watches.json"),
    "/home/usama125/office/medusa-ecommerce/watches.json",
  ]

  for (const p of fallbackPaths) {
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"))
      if (Array.isArray(parsed) && parsed.length > 0) {
        logger.info(`Loaded ${parsed.length} watches from fallback: ${p}`)
        return parsed
      }
    }
  }

  throw new Error("Could not find any watch data JSON files!")
}

export default async function seed_watch_data({
  container,
}: {
  container: MedusaContainer
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)

  const targetFile = process.env.DATA_FILE || process.env.WATCH_DATA_FILE
  const mode = process.env.SEED_MODE || (targetFile ? "new" : "reset")
  if (mode !== "new" && mode !== "update" && mode !== "reset") {
    throw new Error("SEED_MODE must be new, update or reset")
  }
  if (mode === "update" && !targetFile) {
    throw new Error("Update mode requires DATA_FILE or WATCH_DATA_FILE")
  }
  const insertOnly = mode === "new"
  // Read and validate the batch before any database writes.
  const watchData = loadWatchData(logger)
  const handles = new Set<string>()
  for (const watch of watchData) {
    if (!watch?.handle || !watch.title || handles.has(watch.handle)) {
      throw new Error("Each watch must have a title and a unique handle")
    }
    if (insertOnly && (!Number.isFinite(watch.price_pkr) || watch.price_pkr <= 0)) {
      throw new Error(`Provide a positive PKR price for ${watch.handle}`)
    }
    handles.add(watch.handle)
  }
  logger.info(`Starting watch seed in ${mode} mode (${watchData.length} records).`)

  // 1. Ensure Store supports PKR currency
  const { data: stores } = await query.graph({
    entity: "store",
    fields: ["id", "supported_currencies.*"],
  })

  if (stores.length > 0) {
    const store = stores[0] as any
    const currentCurrencies = store.supported_currencies || []
    const hasPKR = currentCurrencies.some(
      (sc: any) => sc.currency_code === "pkr"
    )

    if (!hasPKR) {
      logger.info("Adding PKR currency to store...")
      await updateStoresWorkflow(container).run({
        input: {
          selector: { id: store.id },
          update: {
            supported_currencies: [
              ...currentCurrencies.map((c: any) => ({
                currency_code: c.currency_code,
                is_default: c.is_default,
              })),
              {
                currency_code: "pkr",
                is_default: false,
              },
            ],
          },
        },
      })
    }
  }

  // 2. Ensure Pakistan Region exists
  const { data: existingRegions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "currency_code"],
    filters: { name: "Pakistan" },
  })

  let pakistanRegion: any = existingRegions[0]
  if (!pakistanRegion) {
    logger.info("Creating Pakistan PKR Region...")
    const { result: regionResult } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: "Pakistan",
            currency_code: "pkr",
            countries: ["pk"],
            payment_providers: ["pp_system_default"],
          },
        ],
      },
    })
    pakistanRegion = regionResult[0]
  }

  // 3. Ensure Tax Region for PK exists
  try {
    await createTaxRegionsWorkflow(container).run({
      input: [
        {
          country_code: "pk",
          provider_id: "tp_system",
        },
      ],
    })
  } catch (e: any) {
    logger.info("Tax region for PK already exists or handled.")
  }

  // 4. Resolve Sales Channel & Shipping Profile
  const { data: salesChannels } = await query.graph({
    entity: "sales_channel",
    fields: ["id"],
  })
  const defaultSalesChannelId = salesChannels[0]?.id

  const { data: shippingProfiles } = await query.graph({
    entity: "shipping_profile",
    fields: ["id"],
  })
  const shippingProfileId = shippingProfiles[0]?.id

  // 5. Unpublish/Deactivate Demo Apparel Products from customer-facing store
  if (mode === "reset") {
    logger.info("Unpublishing demo apparel products...")
    const demoProducts = await productModuleService.listProducts({
      handle: ["t-shirt", "sweatshirt", "sweatpants", "shorts"],
    })

    for (const prod of demoProducts) {
      await updateProductsWorkflow(container).run({
        input: {
          products: [
            {
              id: prod.id,
              status: ProductStatus.DRAFT,
            },
          ],
        },
      })
    }
  }

  // 6. Delete old dummy watches only
  const dummyHandles = [
    "aurelian-meridian-diver-300",
    "vaucler-petit-seconde-blanc",
    "hallstrom-circuit-chronograph",
    "norden-titan-integrale-39",
    "ferro-and-sons-openwork-automatic",
    "vaucler-aria-perle-29",
    "norden-titan-integrale-41",
    "ferro-and-sons-openwork-skeleton-gmt",
    "aurelian-meridian-diver-noir",
    "hallstrom-circuit-panda-steel",
    "vaucler-petit-seconde-noir",
    "vaucler-aria-perle-bracelet",
  ]

  const { data: allExistingProducts } = await query.graph({
    entity: "product",
    ...(mode !== "reset" ? { filters: { handle: Array.from(handles) } } : {}),
    fields: [
      "id",
      "handle",
      "variants.id",
      "variants.inventory_items.inventory_item_id",
    ],
  })

  const existingProductMap = new Map<string, any>()
  for (const p of allExistingProducts || []) {
    existingProductMap.set(p.handle, p)
  }

  const dummyToDelete = (allExistingProducts || []).filter((p: any) =>
    dummyHandles.includes(p.handle)
  )

  if (mode === "reset" && dummyToDelete.length > 0) {
    const idsToDelete = dummyToDelete.map((p: any) => p.id)
    try {
      await deleteProductsWorkflow(container).run({
        input: { ids: idsToDelete },
      })
      logger.info(`Removed ${idsToDelete.length} obsolete dummy demo products.`)
    } catch (e: any) {
      logger.warn(`Could not delete dummy products: ${e.message}`)
    }
  }

  // 7. Create/Ensure Watch Categories exist
  logger.info("Ensuring watch categories exist...")
  const watchCategoryDefs = [
    { name: "Men's watches", handle: "mens-watches" },
    { name: "Women's watches", handle: "womens-watches" },
    { name: "Chronographs", handle: "chronographs" },
    { name: "Chronograph", handle: "chronograph" },
    { name: "Sport", handle: "sport" },
    { name: "Vintage", handle: "vintage" },
    { name: "Fashion", handle: "fashion" },
    { name: "Homage", handle: "homage" },
    { name: "Automatic", handle: "automatic" },
    { name: "Dive", handle: "dive" },
    { name: "Dress", handle: "dress" },
    { name: "GMT & Travel", handle: "gmt" },
    { name: "Skeleton", handle: "skeleton" },
  ]

  const { data: existingCategories } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle"],
  })
  const existingHandles = new Set(existingCategories.map((c: any) => c.handle))

  const newCategoriesToCreate = watchCategoryDefs.filter(
    (c) => !existingHandles.has(c.handle)
  )

  let createdCategoryMap: Record<string, string> = {}
  for (const c of existingCategories) {
    createdCategoryMap[c.handle] = c.id
  }

  if (newCategoriesToCreate.length > 0) {
    const { result: catResult } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: newCategoriesToCreate.map((c) => ({
          name: c.name,
          handle: c.handle,
          is_active: true,
        })),
      },
    })
    for (const cat of catResult) {
      createdCategoryMap[cat.handle] = cat.id
    }
  }

  // 8. Prepare stock location
  const { data: stockLocations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name", "sales_channels.*"],
  })
  const stockLocation = stockLocations[0]
  if (insertOnly && !stockLocation) {
    throw new Error("A stock location is required before inserting new watches")
  }

  if (stockLocation) {
    const { data: allSalesChannels } = await query.graph({
      entity: "sales_channel",
      fields: ["id"],
    })
    const linkedIds = (stockLocation.sales_channels || []).map((s: any) => s.id)
    const toLink = allSalesChannels.map((s: any) => s.id).filter((id: string) => !linkedIds.includes(id))
    if (toLink.length > 0) {
      await linkSalesChannelsToStockLocationWorkflow(container).run({
        input: {
          id: stockLocation.id,
          add: toLink,
        },
      })
    }
  }

  // 9. Process watches: update existing or create new
  logger.info(`Processing ${watchData.length} watch records...`)

  const productsToCreate: any[] = []
  let updatedCount = 0
  let skippedCount = 0

  for (const seed of watchData) {
    if (mode === "update" && !existingProductMap.has(seed.handle)) {
      skippedCount++
      logger.info(`Skipping missing watch in update mode: ${seed.handle}`)
      continue
    }
    if (insertOnly && existingProductMap.has(seed.handle)) {
      skippedCount++
      logger.info(`Skipping existing watch: ${seed.handle}`)
      continue
    }
    const catHandles = seed.category_handles || []
    const catIds = catHandles
      .map((h: string) => {
        if (h === "chronograph" && !createdCategoryMap["chronograph"]) {
          return createdCategoryMap["chronographs"]
        }
        return createdCategoryMap[h]
      })
      .filter(Boolean)

    const rawMaison = seed.metadata?.maison || ""
    const cleanBrand = rawMaison.replace(/\s*\(.*?\)/g, "").trim() || rawMaison

    const metadata = {
      ...seed.metadata,
      brand: cleanBrand,
      tag: seed.metadata?.condition || "Excellent",
    }

    const pricePkr = typeof seed.price_pkr === "number" ? seed.price_pkr : 50000
    const priceEur = Math.round(pricePkr / 300)

    const primaryImage =
      seed.images && seed.images[0]
        ? seed.images[0]
        : "/assets/chatgpt-gemini-images/tissot.jpeg"
    const imageList =
      seed.images && seed.images.length > 0 ? seed.images : [primaryImage]

    const existingProduct = existingProductMap.get(seed.handle)

    if (existingProduct) {
      // Update existing watch details and images; preserve variant prices and inventory
      await updateProductsWorkflow(container).run({
        input: {
          products: [
            {
              id: existingProduct.id,
              title: seed.title,
              description: seed.description,
              subtitle: `Ref ${seed.metadata?.reference || ""} · ${seed.metadata?.year || ""} · ${seed.metadata?.caseSize || ""}`.trim(),
              ...(mode === "reset" ? { status: ProductStatus.PUBLISHED } : {}),
              thumbnail: primaryImage,
              metadata,
              images: imageList.map((url: string) => ({ url })),
            },
          ],
        },
      })
      updatedCount++
    } else {
      // Prepare new product for creation
      productsToCreate.push({
        title: seed.title,
        handle: seed.handle,
        description: seed.description,
        subtitle: `Ref ${seed.metadata?.reference || ""} · ${seed.metadata?.year || ""} · ${seed.metadata?.caseSize || ""}`.trim(),
        status: ProductStatus.PUBLISHED,
        shipping_profile_id: shippingProfileId,
        thumbnail: primaryImage,
        metadata,
        category_ids: catIds,
        images: imageList.map((url: string) => ({ url })),
        options: [
          {
            title: "Default Option",
            values: ["Default Title"],
          },
        ],
        variants: [
          {
            title: "Default Timepiece",
            sku: insertOnly ? seed.handle : seed.metadata?.reference || seed.handle,
            manage_inventory: true,
            options: {
              "Default Option": "Default Title",
            },
            prices: [
              {
                currency_code: "pkr",
                amount: pricePkr,
              },
              {
                currency_code: "eur",
                amount: priceEur,
              },
            ],
          },
        ],
        sales_channels: defaultSalesChannelId
          ? [{ id: defaultSalesChannelId }]
          : [],
      })
    }
  }

  // Create new products
  let createdCount = 0
  const createdProductIds: string[] = []
  if (productsToCreate.length > 0) {
    logger.info(`Creating ${productsToCreate.length} new watches...`)
    const { result } = await createProductsWorkflow(container).run({
      input: {
        products: productsToCreate,
      },
    })
    createdCount = result.length
    createdProductIds.push(...result.map((product: any) => product.id))
  }

  // 10. Clean up any reservations from previous test orders
  if (mode === "reset") {
    try {
      const { data: allReservations } = await query.graph({
        entity: "reservation_item",
        fields: ["id"],
      })
      if (allReservations && allReservations.length > 0) {
        logger.info(`Clearing ${allReservations.length} test order reservations...`)
        await deleteReservationsWorkflow(container).run({
          input: {
            ids: allReservations.map((r: any) => r.id),
          },
        })
      }
    } catch (err: any) {
      logger.warn(`Could not clear reservations: ${err.message}`)
    }
  }

  // New mode stocks only products created by this run. Reset mode stocks all items.
  if (stockLocation && (mode === "reset" || createdProductIds.length > 0)) {
    let inventoryIds: string[] = []
    if (insertOnly) {
      const { data: createdProducts } = await query.graph({
        entity: "product",
        fields: ["variants.inventory_items.inventory_item_id"],
        filters: { id: createdProductIds },
      })
      inventoryIds = Array.from(new Set<string>(
        createdProducts.flatMap((product: any) =>
          (product.variants || []).flatMap((variant: any) =>
            (variant.inventory_items || []).map((item: any) => item.inventory_item_id)
          )
        ).filter(Boolean)
      ))
      if (inventoryIds.length === 0) {
        throw new Error("New products created but inventory links were not found; no existing inventory was changed")
      }
    }
    const { data: allInventoryItems } = await query.graph({
      entity: "inventory_item",
      ...(insertOnly ? { filters: { id: inventoryIds } } : {}),
      fields: ["id", "location_levels.id", "location_levels.stocked_quantity", "location_levels.location_id"],
    })

    const levelsToUpdate: any[] = []
    const levelsToCreate: any[] = []

    for (const item of allInventoryItems || []) {
      const level = item.location_levels?.find((l: any) => l.location_id === stockLocation.id)
      if (level) {
        if (level.stocked_quantity !== 1) {
          levelsToUpdate.push({
            inventory_item_id: item.id,
            location_id: stockLocation.id,
            stocked_quantity: 1,
          })
        }
      } else {
        levelsToCreate.push({
          location_id: stockLocation.id,
          stocked_quantity: 1,
          inventory_item_id: item.id,
        })
      }
    }

    if (levelsToUpdate.length > 0) {
      await updateInventoryLevelsWorkflow(container).run({
        input: {
          updates: levelsToUpdate,
        },
      })
    }

    if (levelsToCreate.length > 0) {
      await createInventoryLevelsWorkflow(container).run({
        input: {
          inventory_levels: levelsToCreate,
        },
      })
    }
    logger.info(`Re-stocked inventory: ${levelsToUpdate.length} reset to 1, ${levelsToCreate.length} newly provisioned.`)
  }

  logger.info(
    `Successfully processed watches: ${updatedCount} updated, ${createdCount} newly created, ${skippedCount} existing watches skipped. Mode: ${mode}.`
  )
  logger.info("Finished Dial Calibre Real Watch Migration.")
}
