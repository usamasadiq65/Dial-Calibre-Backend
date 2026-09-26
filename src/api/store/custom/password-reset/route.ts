import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { generateResetPasswordTokenWorkflow } from "@medusajs/core-flows"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Resend } from "resend"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../../../../utils/email-logo"

export async function POST(
  req: MedusaRequest<{ email: string }>,
  res: MedusaResponse
) {
  const { email } = req.body || {}

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ message: "A valid email is required" })
  }

  const normalizedEmail = email.trim().toLowerCase()

  try {
    const configModule = req.scope.resolve(ContainerRegistrationKeys.CONFIG_MODULE) as any
    const http = configModule?.projectConfig?.http || {}

    const { result: token } = await generateResetPasswordTokenWorkflow(req.scope).run({
      input: {
        entityId: normalizedEmail,
        actorType: "customer",
        provider: "emailpass",
        secret: http.jwtSecret,
        jwtOptions: http.jwtOptions,
      },
      throwOnError: false,
    })

    if (token) {
      const apiKey = process.env.RESEND_API_KEY
      if (apiKey) {
        const resend = new Resend(apiKey)
        const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev"
        const storefrontUrl = process.env.STORE_URL || "https://dialcalibre.pk"
        const resetUrl = `${storefrontUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(normalizedEmail)}`

        console.log(`[PasswordResetAPI] Dispatching password reset email to: ${normalizedEmail}`)

        const emailResult = await resend.emails.send({
          from: fromEmail,
          to: normalizedEmail,
          subject: "Reset your Dial Calibre Account Password",
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 40px 28px; border: 2px solid #000000; background-color: #ffffff; color: #000000;">
              ${DIAL_CALIBRE_EMAIL_HEADER}

              <h2 style="font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 16px; color: #000000;">Password Reset Request</h2>
              <p style="font-size: 14px; color: #000000; line-height: 1.6; margin: 0 0 16px; font-weight: 500;">
                We received a request to reset the password for your Dial Calibre account (<strong>${normalizedEmail}</strong>).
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

        if (emailResult.error) {
          console.error("[PasswordResetAPI] Resend dispatch error:", emailResult.error)
        } else {
          console.log("[PasswordResetAPI] Resend dispatch success:", emailResult.data)
        }
      } else {
        console.warn("[PasswordResetAPI] RESEND_API_KEY is not defined in environment.")
      }
    } else {
      console.warn(`[PasswordResetAPI] No reset token generated for: ${normalizedEmail}`)
    }
  } catch (err) {
    console.error("[PasswordResetAPI] Error processing reset password:", err)
  }

  return res.status(200).json({ success: true, message: "If an account exists, a reset link has been dispatched." })
}
