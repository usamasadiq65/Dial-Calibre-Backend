import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../utils/email-logo"

type OrderPlacedEventData = {
  id: string
}

export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<OrderPlacedEventData>) {
  const apiKey = process.env.RESEND_API_KEY
  const orderId = data?.id

  if (!orderId) {
    console.warn("[OrderPlacedSubscriber] Missing order ID in event data:", data)
    return
  }

  try {
    const orderModuleService = container.resolve(Modules.ORDER)
    const order = await orderModuleService.retrieveOrder(orderId, {
      relations: ["items", "shipping_address", "summary"],
    })

    if (!order) {
      console.warn(`[OrderPlacedSubscriber] Order not found for ID: ${orderId}`)
      return
    }

    const recipientEmail = order.email
    const orderData = order as any
    const displayId = order.display_id ? `#${order.display_id}` : `#${order.id.slice(-6).toUpperCase()}`
    
    // Correctly resolve total from current_order_total or items sum
    let totalAmount =
      orderData.summary?.current_order_total ??
      orderData.summary?.accounting_total ??
      orderData.total ??
      0

    if (!totalAmount && order.items && order.items.length > 0) {
      totalAmount = order.items.reduce(
        (acc: number, item: any) => acc + (Number(item.unit_price) || 0) * (Number(item.quantity) || 1),
        0
      )
    }

    console.log(`\n==================================================`)
    console.log(`[OrderPlacedSubscriber] NEW ORDER PLACED: ${displayId} (${order.id})`)
    console.log(`👤 Client: ${order.shipping_address?.first_name || ""} ${order.shipping_address?.last_name || ""}`)
    console.log(`📧 Email: ${recipientEmail}`)
    console.log(`📞 Phone: ${order.shipping_address?.phone || "N/A"}`)
    console.log(`📍 Delivery: ${order.shipping_address?.address_1 || ""}, ${order.shipping_address?.city || ""}`)
    console.log(`💰 Total: PKR ${Number(totalAmount).toLocaleString()}`)
    console.log(`💵 Payment: Cash on Delivery (COD)`)
    console.log(`==================================================\n`)

    if (!apiKey) {
      console.warn("[OrderPlacedSubscriber] RESEND_API_KEY is not defined in environment. Skipping email dispatch.")
      return
    }

    if (!recipientEmail) {
      console.warn("[OrderPlacedSubscriber] Order has no email address. Skipping email dispatch.")
      return
    }

    // In local development, Resend sandbox (onboarding@resend.dev) disallows test domains like @example.com
    if (recipientEmail.endsWith("@example.com") || recipientEmail.endsWith("@test.com")) {
      console.log(`[OrderPlacedSubscriber] Test domain detected for (${recipientEmail}). Skipping Resend sandbox email dispatch.`)
      return
    }

    const resend = new Resend(apiKey)
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"
    const storefrontUrl = process.env.STORE_URL || "http://localhost:8000"
    const trackingUrl = `${storefrontUrl}/pk/order/${order.id}/confirmed`

    const itemsHtml = (order.items || [])
      .map(
        (item: any) => `
        <tr style="border-bottom: 1px solid #000000;">
          <td style="padding: 12px 0; font-size: 13px; color: #000000; font-weight: 700;">
            ${item.title || "Timepiece"}
            ${item.variant_title && item.variant_title !== "Default Timepiece" ? `<span style="display: block; font-size: 11px; color: #000000; font-weight: 500;">${item.variant_title}</span>` : ""}
          </td>
          <td style="padding: 12px 0; text-align: center; font-size: 13px; color: #000000; font-weight: 700;">
            ${item.quantity}
          </td>
          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #000000; font-weight: 800;">
            PKR ${Number(item.unit_price || 0).toLocaleString()}
          </td>
        </tr>
      `
      )
      .join("")

    const response = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject: `Order Confirmation — Dial Calibre (${displayId})`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 24px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
          ${DIAL_CALIBRE_EMAIL_HEADER}

          <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 12px; color: #000000;">Order Confirmed</h2>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 24px; font-weight: 500;">
            Dear ${order.shipping_address?.first_name || "Valued Collector"}, thank you for acquiring with Dial Calibre. Your order <strong>${displayId}</strong> has been received and is now being prepared by our watchmakers.
          </p>

          <div style="background-color: #f5f5f5; padding: 18px 20px; margin-bottom: 28px; border-left: 4px solid #000000; border: 1px solid #000000;">
            <p style="font-size: 13px; font-weight: 800; margin: 0 0 6px; color: #000000; text-transform: uppercase; letter-spacing: 0.05em;">Payment Method: Cash on Delivery (COD)</p>
            <p style="font-size: 13px; color: #000000; margin: 0; line-height: 1.5; font-weight: 500;">
              The invoice amount of <strong style="color: #000000; font-weight: 800;">PKR ${Number(totalAmount).toLocaleString()}</strong> will be settled in cash with the courier upon doorstep delivery.
            </p>
          </div>

          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.12em; margin: 0 0 12px; color: #000000;">Acquisition Summary</h3>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 28px;">
            <thead>
              <tr style="border-bottom: 2px solid #000000; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #000000;">
                <th style="text-align: left; padding: 8px 0; color: #000000; font-weight: 800;">Item</th>
                <th style="text-align: center; padding: 8px 0; color: #000000; font-weight: 800;">Qty</th>
                <th style="text-align: right; padding: 8px 0; color: #000000; font-weight: 800;">Price</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
            <tfoot>
              <tr style="border-top: 2px solid #000000;">
                <td colspan="2" style="padding: 16px 0 6px; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #000000;">Total (Cash on Delivery)</td>
                <td style="padding: 16px 0 6px; text-align: right; font-size: 16px; font-weight: 800; color: #000000;">PKR ${Number(totalAmount).toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>

          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.12em; margin: 0 0 12px; color: #000000;">Delivery Details</h3>
          <p style="font-size: 13px; color: #000000; line-height: 1.6; margin: 0 0 28px; font-weight: 500;">
            <strong style="color: #000000;">${order.shipping_address?.first_name || ""} ${order.shipping_address?.last_name || ""}</strong><br />
            ${order.shipping_address?.address_1 || ""}<br />
            ${order.shipping_address?.city || ""}, Pakistan<br />
            Contact: <strong style="color: #000000;">${order.shipping_address?.phone || "N/A"}</strong>
          </p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${trackingUrl}" style="background-color: #000000; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.15em; display: inline-block;">
              Track Order &amp; Delivery Status
            </a>
          </div>

          <hr style="border: none; border-top: 1px solid #000000; margin: 32px 0 20px;" />
          <p style="font-size: 12px; color: #000000; line-height: 1.5; margin: 0 0 8px; font-weight: 600;">
            Questions regarding your acquisition? Contact us anytime:
          </p>
          <p style="font-size: 12px; color: #000000; margin: 0; font-weight: 500;">
            WhatsApp: <strong style="color: #000000; font-weight: 800;">+92 300 204 4400</strong> | Email: <strong style="color: #000000; font-weight: 800;">clients@dialcalibre.com</strong>
          </p>
        </div>
      `,
    })

    if (response.error) {
      console.error("[OrderPlacedSubscriber] Resend Error:", response.error)
    } else {
      console.log("[OrderPlacedSubscriber] Order confirmation email dispatched successfully:", response)
    }
  } catch (error) {
    console.error(`[OrderPlacedSubscriber] Error handling order.placed for ${orderId}:`, error)
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
