import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { createAppointmentWorkflow } from "../../../workflows/create-appointment"
import { AppointmentInput } from "./validators"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = AppointmentInput.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid appointment details." })
  }

  const { result } = await createAppointmentWorkflow(req.scope).run({ input: parsed.data })
  return res.status(201).json({ appointment: result })
}
