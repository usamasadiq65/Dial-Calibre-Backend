import { MedusaContainer } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"

export default async function setSeikoImage({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "title", "handle", "thumbnail", "images.*"],
    filters: { handle: "seiko-5-baby-helmet-automatic-6319-7010" },
  })

  if (!products || products.length === 0) {
    logger.error("Seiko 5 product not found!")
    return
  }

  const prod = products[0]
  logger.info(`Found Seiko product: ${prod.id} (${prod.title})`)

  const imageUrl = "/assets/chatgpt-gemini-images/seiko.png"

  await updateProductsWorkflow(container).run({
    input: {
      products: [
        {
          id: prod.id,
          thumbnail: imageUrl,
          images: [{ url: imageUrl }],
        },
      ],
    },
  })

  logger.info(`Successfully updated Seiko product media to ${imageUrl}`)
}
