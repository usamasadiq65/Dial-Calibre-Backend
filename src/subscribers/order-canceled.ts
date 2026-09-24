import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../utils/email-logo"

type OrderCanceledEventData = {
  id: string
}

export default async function orderCanceledHandler({
  event: { data },
  container,
}: SubscriberArgs<OrderCanceledEventData>) {
  const apiKey = process.env.RESEND_API_KEY
  const orderId = data?.id

  if (!orderId) {
    return
  }

  try {
    const orderModuleService = container.resolve(Modules.ORDER)
    const order = await orderModuleService.retrieveOrder(orderId, {
      relations: ["items", "shipping_address"],
    })

    if (!order || !order.email) {
      return
    }

    const recipientEmail = order.email
    const displayId = order.display_id ? `#${order.display_id}` : `#${order.id.slice(-6).toUpperCase()}`

    console.log(`\n==================================================`)
    console.log(`[OrderCanceledSubscriber] ORDER CANCELED: ${displayId} (${order.id})`)
    console.log(`👤 Client: ${order.shipping_address?.first_name || ""} ${order.shipping_address?.last_name || ""}`)
    console.log(`📧 Email: ${recipientEmail}`)
    console.log(`==================================================\n`)

    if (!apiKey) {
      return
    }

    // In local development, Resend sandbox (onboarding@resend.dev) disallows test domains like @example.com
    if (recipientEmail.endsWith("@example.com") || recipientEmail.endsWith("@test.com")) {
      console.log(`[OrderCanceledSubscriber] Test domain detected for (${recipientEmail}). Skipping Resend sandbox email dispatch.`)
      return
    }

    const resend = new Resend(apiKey)
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"
    const storefrontUrl = process.env.STORE_URL || "http://localhost:8000"

    const itemsListHtml = (order.items || [])
      .map(
        (item: any) => `
        <li style="margin-bottom: 6px; font-size: 13px; color: #333333;">
          <strong>${item.title || "Timepiece"}</strong> (Qty: ${item.quantity})
        </li>
      `
      )
      .join("")

    const response = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject: `Order Cancellation Confirmed — Dial Calibre (${displayId})`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 24px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
          ${DIAL_CALIBRE_EMAIL_HEADER}

          <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 12px; color: #b91c1c;">Order Canceled</h2>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 20px; font-weight: 500;">
            Dear ${order.shipping_address?.first_name || "Collector"}, this email confirms that your order <strong>${displayId}</strong> has been successfully canceled.
          </p>

          <div style="background-color: #f5f5f5; padding: 18px 20px; margin-bottom: 24px; border-left: 4px solid #b91c1c; border: 1px solid #000000;">
            <p style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #000000; margin: 0 0 8px;">Canceled Acquisition</p>
            <ul style="margin: 0; padding-left: 18px; color: #000000; font-weight: 600;">
              ${itemsListHtml}
            </ul>
            <p style="font-size: 12px; color: #000000; margin: 10px 0 0; font-weight: 500;">
              The reservation on this timepiece has been released back to the collection. Because this was a Cash on Delivery (COD) order, no funds were debited.
            </p>
          </div>

          <p style="font-size: 13px; color: #000000; line-height: 1.6; margin: 0 0 24px; font-weight: 500;">
            If this cancellation was unintended or if you would like assistance selecting another piece from our curated vault, please contact our concierge.
          </p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${storefrontUrl}/pk/store" style="background-color: #000000; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.15em; display: inline-block;">
              Return to Boutique
            </a>
          </div>

          <hr style="border: none; border-top: 1px solid #000000; margin: 32px 0 20px;" />
          <p style="font-size: 12px; color: #000000; line-height: 1.5; margin: 0 0 8px; font-weight: 600;">
            Concierge assistance available 24/7:
          </p>
          <p style="font-size: 12px; color: #000000; margin: 0; font-weight: 500;">
            WhatsApp: <strong style="color: #000000; font-weight: 800;">+92 300 204 4400</strong> | Email: <strong style="color: #000000; font-weight: 800;">clients@dialcalibre.com</strong>
          </p>
        </div>
      `,
    })

    if (response.error) {
      console.error("[OrderCanceledSubscriber] Resend Error:", response.error)
    } else {
      console.log("[OrderCanceledSubscriber] Cancellation email sent successfully:", response.data?.id)
    }
  } catch (error) {
    console.error(`[OrderCanceledSubscriber] Error handling order.canceled for ${orderId}:`, error)
  }
}

export const config: SubscriberConfig = {
  event: "order.canceled",
}
