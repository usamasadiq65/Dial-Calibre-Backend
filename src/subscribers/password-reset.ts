import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../utils/email-logo"

type PasswordResetEventData = {
  entity_id: string
  token: string
  actor_type?: string
}

export default async function passwordResetHandler({
  event: { data },
}: SubscriberArgs<PasswordResetEventData>) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error("[PasswordResetSubscriber] RESEND_API_KEY is not defined in environment.")
    return
  }

  const { entity_id, token } = data
  if (!entity_id || !token) {
    console.warn("[PasswordResetSubscriber] Missing entity_id or token in event payload.")
    return
  }

  const resend = new Resend(apiKey)
  const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"
  const storefrontUrl = process.env.STORE_URL || "https://dialcalibre.pk"
  
  // Point directly to /reset-password route on storefront
  const resetUrl = `${storefrontUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(entity_id)}`

  console.log(`[PasswordResetSubscriber] Initiating password reset email dispatch for: ${entity_id}`)

  try {
    const response = await resend.emails.send({
      from: fromEmail,
      to: entity_id,
      subject: "Reset your Dial Calibre Account Password",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 40px 28px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
          ${DIAL_CALIBRE_EMAIL_HEADER}

          <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 16px; color: #000000;">Password Reset Request</h2>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 16px; font-weight: 500;">
            We received a request to reset the password for your Dial Calibre account (<strong>${entity_id}</strong>).
          </p>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 24px; font-weight: 500;">
            Please click the button below to choose a new password for your account:
          </p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${resetUrl}" style="background-color: #000000; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.2em; display: inline-block;">
              Reset Password
            </a>
          </div>
          <p style="font-size: 12px; color: #000000; line-height: 1.5; margin: 0 0 24px; font-weight: 500;">
            If you did not request a password reset, you can safely ignore this email. The link will expire shortly.
          </p>
          <hr style="border: none; border-top: 1px solid #000000; margin: 28px 0 16px;" />
          <p style="font-size: 11px; color: #000000; margin: 0; font-weight: 600; text-align: center;">
            © ${new Date().getFullYear()} Dial Calibre. Fine Watch Specialists.
          </p>
        </div>
      `,
    })

    if (response.error) {
      console.error("[PasswordResetSubscriber] Resend Error:", response.error)
    } else {
      console.log("[PasswordResetSubscriber] Resend email dispatched successfully:", response)
    }
  } catch (error) {
    console.error("[PasswordResetSubscriber] Failed to send password reset email via Resend:", error)
  }
}

export const config: SubscriberConfig = {
  event: "auth.password_reset",
}
