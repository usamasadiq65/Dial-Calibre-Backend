import { randomUUID } from "node:crypto"
import { MedusaError } from "@medusajs/framework/utils"
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { APPOINTMENT_MODULE } from "../modules/appointment"
import AppointmentModuleService from "../modules/appointment/service"
import type { AppointmentInputType } from "../api/store/appointments/validators"

export const createAppointmentStep = createStep(
  "create-appointment",
  async (input: AppointmentInputType, { container }) => {
    const service: AppointmentModuleService = container.resolve(APPOINTMENT_MODULE)
    try {
      const appointment = await service.createAppointments({
        booking_id: `DC-APT-${randomUUID()}`,
        name: input.name,
        phone: input.phone,
        email: input.email,
        date: input.date,
        time: input.time,
        watch_handle: input.watchHandle,
        watch_title: input.watchTitle,
        watch_image: input.watchImage,
        watch_price: input.watchPrice,
        appointment_type: input.appointmentType,
        notes: input.notes,
      })
      return new StepResponse(appointment, appointment.id)
    } catch (error) {
      const duplicate = MedusaError.isMedusaError(error) && (
        error.type === MedusaError.Types.DUPLICATE_ERROR ||
        (error.type === MedusaError.Types.INVALID_DATA && error.message.startsWith("Appointment with ") && error.message.endsWith("already exists."))
      )
      if (duplicate || (error as { code?: string })?.code === "23505") {
        throw new MedusaError(MedusaError.Types.CONFLICT, "You already have an active appointment scheduled for this date and time slot.")
      }
      throw error
    }
  },
  async (id, { container }) => {
    if (!id) return
    const service: AppointmentModuleService = container.resolve(APPOINTMENT_MODULE)
    await service.deleteAppointments(id)
  }
)

export const createAppointmentWorkflow = createWorkflow(
  "create-appointment",
  (input: AppointmentInputType) => new WorkflowResponse(createAppointmentStep(input))
)
