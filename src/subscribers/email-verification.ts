import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../utils/email-logo"

type EmailVerificationEventData = {
  entity_id: string
  code: string
  actor_type?: string
}

export default async function emailVerificationHandler({
  event: { data },
}: SubscriberArgs<EmailVerificationEventData>) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error("[EmailVerificationSubscriber] RESEND_API_KEY is not defined in environment.")
    return
  }

  const { entity_id, code } = data
  if (!entity_id || !code) {
    console.warn("[EmailVerificationSubscriber] Missing entity_id or code in event payload.")
    return
  }

  const resend = new Resend(apiKey)
  const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"
  const storefrontUrl = process.env.STORE_URL || "https://dialcalibre.pk"
  
  // Point directly to /verify-account route on storefront
  const confirmUrl = `${storefrontUrl}/verify-account?code=${encodeURIComponent(code)}&email=${encodeURIComponent(entity_id)}`

  console.log(`[EmailVerificationSubscriber] Initiating account verification email dispatch for: ${entity_id}`)

  try {
    const response = await resend.emails.send({
      from: fromEmail,
      to: entity_id,
      subject: "Verify your Dial Calibre Account",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 40px 28px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
          ${DIAL_CALIBRE_EMAIL_HEADER}

          <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 16px; color: #000000;">Account Verification</h2>
          <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 24px; font-weight: 500;">
            Welcome to Dial Calibre. Please confirm your email address to activate your account and complete your registration.
          </p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${confirmUrl}" style="background-color: #000000; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.2em; display: inline-block;">
              Verify Email Address
            </a>
          </div>
          <p style="font-size: 12px; color: #000000; line-height: 1.5; margin: 0 0 24px; font-weight: 500;">
            If you did not create an account with Dial Calibre, you can safely ignore this email.
          </p>
          <hr style="border: none; border-top: 1px solid #000000; margin: 28px 0 16px;" />
          <p style="font-size: 11px; color: #000000; margin: 0; font-weight: 600; text-align: center;">
            © ${new Date().getFullYear()} Dial Calibre. Fine Watch Specialists.
          </p>
        </div>
      `,
    })

    if (response.error) {
      console.error("[EmailVerificationSubscriber] Resend Error:", response.error)
    } else {
      console.log("[EmailVerificationSubscriber] Verification email dispatched successfully:", response)
    }
  } catch (error) {
    console.error("[EmailVerificationSubscriber] Failed to send verification email via Resend:", error)
  }
}

export const config: SubscriberConfig = {
  event: ["auth.verification_requested", "auth.verification.requested"],
}
