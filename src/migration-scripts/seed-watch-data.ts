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
  linkSalesChannelsToStockLocationWorkflow,
  updateProductsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import fs from "fs"
import path from "path"

function loadWatchData(logger: any): any[] {
  const candidatePaths = [
    path.resolve(__dirname, "./data/watches.json"),
    path.resolve(__dirname, "../data/watches.json"),
    path.resolve(process.cwd(), "./src/migration-scripts/data/watches.json"),
    path.resolve(process.cwd(), "../../watches.json"),
    path.resolve(process.cwd(), "watches.json"),
    "/home/usama125/office/medusa-ecommerce/watches.json",
  ]

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, "utf-8")
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          logger.info(`Loaded ${parsed.length} watches from ${p}`)
          return parsed
        }
      } catch (err: any) {
        logger.error(`Failed to parse ${p}: ${err.message}`)
      }
    }
  }

  throw new Error("Could not find watches.json in any expected location!")
}

export default async function seed_watch_data({
  container,
}: {
  container: MedusaContainer
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)

  logger.info("Starting Dial Calibre Real Watch Data & Image Migration...")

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

  // 6. Delete old dummy watches and existing real watches to ensure fresh, clean data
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

  const watchData = loadWatchData(logger)
  const incomingHandles = watchData.map((w: any) => w.handle)
  const allTargetHandles = new Set([...dummyHandles, ...incomingHandles])

  const { data: allExistingProducts } = await query.graph({
    entity: "product",
    fields: ["id", "handle"],
  })

  const productsToDelete = (allExistingProducts || []).filter((p: any) =>
    allTargetHandles.has(p.handle)
  )

  if (productsToDelete.length > 0) {
    const idsToDelete = productsToDelete.map((p: any) => p.id)
    logger.info(
      `Removing ${idsToDelete.length} obsolete/target products to allow clean seed: ${productsToDelete
        .map((p: any) => p.handle)
        .join(", ")}`
    )
    await deleteProductsWorkflow(container).run({
      input: {
        ids: idsToDelete,
      },
    })
    logger.info("Successfully cleaned up target products.")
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

  // 8. Seed the 16 Authentic Real Watch Timepieces from watches.json
  logger.info(`Seeding ${watchData.length} authentic watch timepieces with real images...`)

  const productsToInput = watchData.map((seed: any) => {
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

    return {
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
          sku: seed.metadata?.reference || seed.handle,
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
    }
  })

  const { result: createdProducts } = await createProductsWorkflow(container).run({
    input: {
      products: productsToInput,
    },
  })

  // Ensure stock location is linked to sales channels and has inventory levels for all products
  const { data: stockLocations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name", "sales_channels.*"],
  })
  if (stockLocations.length > 0) {
    const stockLocation = stockLocations[0]

    // Link sales channels if not linked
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

    // Create inventory levels for all new inventory items
    const { data: allInventoryItems } = await query.graph({
      entity: "inventory_item",
      fields: ["id", "location_levels.*"],
    })
    const unallocated = allInventoryItems.filter(
      (item: any) => !item.location_levels || item.location_levels.length === 0
    )
    if (unallocated.length > 0) {
      await createInventoryLevelsWorkflow(container).run({
        input: {
          inventory_levels: unallocated.map((item: any) => ({
            location_id: stockLocation.id,
            stocked_quantity: 1, // Single unique piece per timepiece
            inventory_item_id: item.id,
          })),
        },
      })
    }
  }

  logger.info(
    `Successfully seeded ${createdProducts.length} authentic watch timepieces with real images and inventory!`
  )
  logger.info("Finished Dial Calibre Real Watch Migration.")
}
