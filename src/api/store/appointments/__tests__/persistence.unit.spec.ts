import { MedusaError } from "@medusajs/framework/utils"
import { createAppointmentStep } from "../../../../workflows/create-appointment"

jest.mock("@medusajs/framework/workflows-sdk", () => ({
  createStep: jest.fn((_name, invoke) => invoke),
  createWorkflow: jest.fn(() => ({})),
  StepResponse: class {
    constructor(public output: unknown, public compensationInput: unknown) {}
  },
}))

describe("Appointment persistence step", () => {
  const input = {
    name: "Client", phone: "+923001234567", email: "",
    date: "2099-01-01", time: "03:30 PM PKT", appointmentType: "video",
    watchHandle: "general", watchTitle: "Consultation", watchImage: "", watchPrice: "", notes: "",
  }
  const invoke = createAppointmentStep as unknown as (input: unknown, context: unknown) => Promise<{ output: unknown }>

  it("returns the booking only after the module service saves it", async () => {
    const saved = { id: "apt_1", booking_id: "DC-APT-saved" }
    const createAppointments = jest.fn().mockResolvedValue(saved)
    const result = await invoke(input, { container: { resolve: () => ({ createAppointments }) } })
    expect(result.output).toEqual(saved)
    expect(createAppointments).toHaveBeenCalledWith(expect.objectContaining({
      phone: input.phone, date: input.date, time: input.time,
      booking_id: expect.stringMatching(/^DC-APT-/),
    }))
  })

  it.each([
    new MedusaError(MedusaError.Types.INVALID_DATA, "Appointment with phone: +923001234567, date: 2099-01-01, time: 03:30 PM PKT, already exists."),
    Object.assign(new Error("unique violation"), { code: "23505" }),
  ])("translates database duplicate errors into a booking conflict", async (error) => {
    const createAppointments = jest.fn().mockRejectedValue(error)
    await expect(invoke(input, { container: { resolve: () => ({ createAppointments }) } }))
      .rejects.toMatchObject({ type: MedusaError.Types.CONFLICT })
  })

  it("propagates storage failures instead of confirming an unsaved booking", async () => {
    const error = new Error("database unavailable")
    const createAppointments = jest.fn().mockRejectedValue(error)
    await expect(invoke(input, { container: { resolve: () => ({ createAppointments }) } })).rejects.toBe(error)
  })
})
