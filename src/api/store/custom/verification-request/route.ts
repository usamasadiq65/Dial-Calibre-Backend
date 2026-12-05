import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import type { IAuthModuleService } from "@medusajs/framework/types"
import { sendEmail } from "../../../../utils/send-email"
import { DIAL_CALIBRE_EMAIL_HEADER } from "../../../../utils/email-logo"
import { getStorefrontUrl } from "../../../../utils/storefront-url"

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
    const authService: IAuthModuleService = req.scope.resolve(Modules.AUTH)

    // Retrieve provider identity for the given email
    const providerIdentities = await authService.listProviderIdentities(
      {
        entity_id: normalizedEmail,
        provider: "emailpass",
      },
      { select: ["id", "auth_identity_id", "entity_id"] }
    )

    const providerIdentity = providerIdentities[0]
    if (!providerIdentity || !providerIdentity.auth_identity_id) {
      console.warn(`[VerificationRequestAPI] No auth identity found for: ${normalizedEmail}`)
      // Security: Do not expose account existence, do not generate token, do not call sendEmail()
      return res.status(200).json({
        success: true,
        message: "If an account exists with this email, a verification link has been sent.",
      })
    }

    // Request verification code from Medusa auth module
    const verification = await authService.requestAuthVerification({
      auth_identity_id: providerIdentity.auth_identity_id,
      entity_id: normalizedEmail,
      entity_type: "email",
      code_provider: "token",
    })

    const code = verification.code

    if (!code) {
      // If already verified or no new code issued
      if (verification.verified_at) {
        return res.status(200).json({
          success: true,
          already_verified: true,
          message: "Account email is already verified.",
        })
      }
      console.warn(`[VerificationRequestAPI] No verification code returned for: ${normalizedEmail}`)
      return res.status(500).json({
        success: false,
        message: "Failed to generate verification code.",
      })
    }

    const storefrontUrl = getStorefrontUrl()
    const confirmUrl = `${storefrontUrl}/verify-account?code=${encodeURIComponent(code)}&email=${encodeURIComponent(normalizedEmail)}`

    console.log(`[VerificationRequestAPI] Dispatching verification email to: ${normalizedEmail}`)

    const emailResult = await sendEmail({
      to: normalizedEmail,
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

    if (!emailResult.success) {
      console.error("[VerificationRequestAPI] SMTP dispatch error:", emailResult.error)
      return res.status(500).json({
        success: false,
        message: "Failed to dispatch verification email via SMTP.",
      })
    }

    console.log("[VerificationRequestAPI] SMTP dispatch success:", emailResult.messageId)
    return res.status(200).json({
      success: true,
      message: "Verification email dispatched successfully.",
    })
  } catch (err) {
    console.error("[VerificationRequestAPI] Error processing verification request:", err)
    return res.status(500).json({
      success: false,
      message: "Internal error processing verification request.",
    })
  }
}
