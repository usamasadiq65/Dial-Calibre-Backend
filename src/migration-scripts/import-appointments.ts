import { readFile } from "node:fs/promises"
import path from "node:path"
import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { AppointmentInput } from "../api/store/appointments/validators"
import { APPOINTMENT_MODULE } from "../modules/appointment"
import AppointmentModuleService from "../modules/appointment/service"

const HistoricalAppointment = AppointmentInput.omit({ date: true }).extend({
  bookingId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  createdAt: z.string().datetime(),
  status: z.enum(["confirmed", "completed", "canceled"]),
})

// Preview by default. Add --apply only after reviewing the source records and target database.
export default async function importAppointments({ container, args }: ExecArgs) {
  const source = args.find((arg) => !arg.startsWith("--"))
  if (!source) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Provide the appointment JSON file path.")
  }

  const records = z.array(HistoricalAppointment).parse(JSON.parse(await readFile(path.resolve(source), "utf8")))
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const service: AppointmentModuleService = container.resolve(APPOINTMENT_MODULE)
  const apply = args.includes("--apply")
  let imported = 0
  let skipped = 0

  for (const record of records) {
    const existing = await service.listAppointments({ booking_id: record.bookingId })
    const sameSlot = record.status === "canceled" ? [] : await service.listAppointments({
      phone: record.phone, date: record.date, time: record.time,
    })
    if (existing.length || sameSlot.some((appointment) => appointment.status !== "canceled")) {
      skipped++
      continue
    }
    if (apply) {
      await service.createAppointments({
        booking_id: record.bookingId,
        name: record.name,
        phone: record.phone,
        email: record.email,
        date: record.date,
        time: record.time,
        watch_handle: record.watchHandle,
        watch_title: record.watchTitle,
        watch_image: record.watchImage,
        watch_price: record.watchPrice,
        appointment_type: record.appointmentType,
        notes: record.notes,
        status: record.status,
      })
    }
    imported++
  }
  logger.info(`${apply ? "Imported" : "Would import"} ${imported} appointments; skipped ${skipped} existing bookings. Source file preserved.`)
}
