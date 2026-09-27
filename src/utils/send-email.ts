import nodemailer from "nodemailer"
import type { Transporter } from "nodemailer"

export interface SendEmailOptions {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string
}

export interface SendEmailResult {
  success: boolean
  messageId?: string
  error?: unknown
}

let transporterInstance: Transporter | null = null

function getTransporter(): Transporter | null {
  const host = process.env.SMTP_HOST || "smtp.purelymail.com"
  const port = parseInt(process.env.SMTP_PORT || "587", 10)
  const user = process.env.SMTP_USER || "orders@dialcalibre.pk"
  const pass = process.env.SMTP_PASS

  if (!pass) {
    console.warn("[SendEmail] SMTP_PASS is not configured in environment.")
    return null
  }

  if (!transporterInstance) {
    const isSecure = process.env.SMTP_SECURE === "true" ? true : port === 465

    transporterInstance = nodemailer.createTransport({
      host,
      port,
      secure: isSecure,
      auth: {
        user,
        pass,
      },
      tls: {
        rejectUnauthorized: true,
        minVersion: "TLSv1.2",
      },
    })
  }

  return transporterInstance
}

export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const transporter = getTransporter()
  if (!transporter) {
    return {
      success: false,
      error: new Error("SMTP transporter not configured (missing SMTP_PASS)."),
    }
  }

  const defaultFrom =
    process.env.SMTP_FROM ||
    `"Dial Calibre" <${process.env.SMTP_USER || "orders@dialcalibre.pk"}>`

  const mailOptions = {
    from: options.from || defaultFrom,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
    replyTo: options.replyTo,
  }

  try {
    const info = await transporter.sendMail(mailOptions)
    console.log(`[SendEmail] Message sent successfully via SMTP: ${info.messageId}`)
    return { success: true, messageId: info.messageId }
  } catch (error) {
    console.error("[SendEmail] Failed to send email via SMTP:", error)
    return { success: false, error }
  }
}
