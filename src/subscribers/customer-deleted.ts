import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"

type CustomerDeletedEventData = {
  id: string
}

export default async function customerDeletedHandler({
  event: { data },
  container,
}: SubscriberArgs<CustomerDeletedEventData>) {
  const customerId = data.id
  if (!customerId) return

  try {
    const authModuleService = container.resolve(Modules.AUTH)
    const customerModuleService = container.resolve(Modules.CUSTOMER)

    // Retrieve the customer (including soft-deleted) to get their email
    const customer = await customerModuleService
      .retrieveCustomer(customerId, { withDeleted: true })
      .catch(() => null)

    const idsToDelete = new Set<string>()

    // 1. Search auth identities by app_metadata.customer_id
    const identitiesByMeta = await authModuleService
      .listAuthIdentities({ app_metadata: { customer_id: customerId } })
      .catch(() => [])

    for (const identity of identitiesByMeta) {
      if (identity?.id) idsToDelete.add(identity.id)
    }

    // 2. Search provider identities by customer's email
    if (customer?.email) {
      const providerIdentities = await authModuleService
        .listProviderIdentities({ entity_id: customer.email })
        .catch(() => [])

      for (const providerIdentity of providerIdentities) {
        if (providerIdentity?.auth_identity_id) {
          idsToDelete.add(providerIdentity.auth_identity_id)
        }
      }
    }

    // Delete all matched auth identities
    for (const authIdentityId of idsToDelete) {
      console.log(
        `[CustomerDeletedSubscriber] Deleting orphaned auth identity ${authIdentityId} for deleted customer ${customerId}`
      )
      await authModuleService.deleteAuthIdentities([authIdentityId])
    }
  } catch (error) {
    console.error(
      `[CustomerDeletedSubscriber] Failed to clean up auth identities for customer ${customerId}:`,
      error
    )
  }
}

export const config: SubscriberConfig = {
  event: "customer.deleted",
}
