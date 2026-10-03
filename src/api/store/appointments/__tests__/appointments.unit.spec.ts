import { AppointmentInput } from "../validators"

describe("Appointment booking validation", () => {
  const valid = {
    name: "Test Client",
    phone: "+92 300 1234567",
    email: "CLIENT@example.com",
    date: "2099-01-01",
    time: "03:30 PM PKT",
    appointmentType: "video",
  }

  it("normalizes contact details and accepts the existing booking form", () => {
    const appointment = AppointmentInput.parse(valid)
    expect(appointment.phone).toBe("+923001234567")
    expect(appointment.email).toBe("client@example.com")
    expect(appointment.watchHandle).toBe("general")
  })

  it.each(["2000-01-01", "2099-02-30", "not-a-date"])("rejects invalid or past date %s", (date) => {
    expect(AppointmentInput.safeParse({ ...valid, date }).success).toBe(false)
  })

  it("rejects unsupported time slots and consultation types", () => {
    expect(AppointmentInput.safeParse({ ...valid, time: "midnight" }).success).toBe(false)
    expect(AppointmentInput.safeParse({ ...valid, appointmentType: "unknown" }).success).toBe(false)
  })

  it("accepts an optional email and rejects malformed contact details", () => {
    expect(AppointmentInput.safeParse({ ...valid, email: "" }).success).toBe(true)
    expect(AppointmentInput.safeParse({ ...valid, email: "invalid" }).success).toBe(false)
    expect(AppointmentInput.safeParse({ ...valid, phone: "hello" }).success).toBe(false)
  })
})
