import { z } from "@medusajs/framework/zod"

function validBookingDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date())
  return date >= today
}

export const AppointmentInput = z.object({
  name: z.string().trim().min(2).max(200),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/)
    .transform((phone) => phone.replace(/[\s-]/g, ""))
    .refine((phone) => /^\+?\d{7,15}$/.test(phone), "Please provide a valid phone number."),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).default("")
    .transform((email) => email.toLowerCase()),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validBookingDate, "Select a valid date that is not in the past."),
  time: z.enum(["11:00 AM PKT", "12:30 PM PKT", "02:00 PM PKT", "03:30 PM PKT", "05:00 PM PKT", "06:30 PM PKT"]),
  appointmentType: z.enum(["video", "call"]).default("video"),
  watchHandle: z.string().trim().max(200).default("general"),
  watchTitle: z.string().trim().max(300).default("General Horological Consultation"),
  watchImage: z.string().trim().max(2000).default("/assets/editorial-watchmaker.jpg"),
  watchPrice: z.string().trim().max(100).default(""),
  notes: z.string().trim().max(4000).default(""),
})

export type AppointmentInputType = z.infer<typeof AppointmentInput>
