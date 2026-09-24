import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../utils/email-logo"

type ShipmentCreatedEventData = {
  id: string
}

export default async function shipmentCreatedHandler({
  event: { data },
  container,
}: SubscriberArgs<ShipmentCreatedEventData>) {
  const apiKey = process.env.RESEND_API_KEY
  const fulfillmentId = data?.id

  if (!fulfillmentId) {
    return
  }

  try {
    const query = container.resolve("query") as any
    const { data: fulfillments } = await query.graph({
      entity: "fulfillment",
      fields: [
        "id",
        "labels.*",
        "order.id",
        "order.display_id",
        "order.email",
        "order.shipping_address.*",
        "order.items.*",
      ],
      filters: { id: fulfillmentId },
    })

    const fulfillment = fulfillments?.[0]
    if (!fulfillment || !fulfillment.order) {
      console.warn(`[ShipmentCreatedSubscriber] Fulfillment or linked order not found for ${fulfillmentId}`)
      return
    }

    const order = fulfillment.order
    const displayId = order.display_id ? `#${order.display_id}` : `#${order.id.slice(-6).toUpperCase()}`
    const trackingNumbers = (fulfillment.labels || [])
      .map((l: any) => l.tracking_number)
      .filter(Boolean)
    const trackingUrls = (fulfillment.labels || [])
      .map((l: any) => l.tracking_url)
      .filter(Boolean)

    const trackingNumberStr = trackingNumbers.join(", ") || "Issued at Courier Desk"
    const trackingUrlStr = trackingUrls[0] || `${process.env.STORE_URL || "http://localhost:8000"}/pk/order/${order.id}/confirmed`

    console.log(`\n==================================================`)
    console.log(`[ShipmentCreatedSubscriber] SHIPMENT CREATED FOR ORDER: ${displayId} (${order.id})`)
    console.log(`👤 Recipient: ${order.email}`)
    console.log(`📦 Tracking Number: ${trackingNumberStr}`)
    console.log(`🔗 Tracking URL: ${trackingUrlStr}`)
    console.log(`==================================================\n`)

    if (!apiKey || !order.email) {
      return
    }

    const resend = new Resend(apiKey)
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"

    const response = await resend.emails.send({
      from: fromEmail,
      to: order.email,
      subject: `Your Dial Calibre Order Has Shipped (${displayId})`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 24px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
          ${DIAL_CALIBRE_EMAIL_HEADER}

          <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 12px; color: #000000;">Your Order Is On Its Way</h2>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 24px; font-weight: 500;">
            Dear ${order.shipping_address?.first_name || "Collector"}, your timepiece has passed final verification and has been dispatched with our insured courier service.
          </p>

          <div style="background-color: #f5f5f5; padding: 20px; margin-bottom: 28px; border-left: 4px solid #000000; border: 1px solid #000000;">
            <p style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #000000; margin: 0 0 6px;">Tracking Reference</p>
            <p style="font-size: 18px; font-weight: 800; color: #000000; margin: 0 0 12px; font-family: monospace;">${trackingNumberStr}</p>
            <p style="font-size: 13px; color: #000000; margin: 0; line-height: 1.5; font-weight: 500;">
              Estimated delivery is 3 to 7 working days. Please have the cash amount ready for settlement with the courier upon doorstep delivery.
            </p>
          </div>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${trackingUrlStr}" style="background-color: #000000; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.15em; display: inline-block;">
              Track Delivery
            </a>
          </div>

          <hr style="border: none; border-top: 1px solid #000000; margin: 32px 0 20px;" />
          <p style="font-size: 12px; color: #000000; line-height: 1.5; margin: 0 0 8px; font-weight: 600;">
            Need help or want to check arrival status? Contact our concierge:
          </p>
          <p style="font-size: 12px; color: #000000; margin: 0; font-weight: 500;">
            WhatsApp: <strong style="color: #000000; font-weight: 800;">+92 300 204 4400</strong> | Email: <strong style="color: #000000; font-weight: 800;">clients@dialcalibre.com</strong>
          </p>
        </div>
      `,
    })

    if (response.error) {
      console.error("[ShipmentCreatedSubscriber] Resend Error:", response.error)
    } else {
      console.log("[ShipmentCreatedSubscriber] Shipment email dispatched successfully:", response)
    }
  } catch (error) {
    console.error(`[ShipmentCreatedSubscriber] Error handling shipment.created for ${fulfillmentId}:`, error)
  }
}

export const config: SubscriberConfig = {
  event: "shipment.created",
}
