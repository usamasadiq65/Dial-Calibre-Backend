import { readFile } from "node:fs/promises"
import importAppointments from "../../../../migration-scripts/import-appointments"
import { APPOINTMENT_MODULE } from "../../../../modules/appointment"

jest.mock("node:fs/promises", () => ({ readFile: jest.fn() }))

describe("Historical appointment import", () => {
  const record = {
    bookingId: "DC-APT-historical", name: "Client", phone: "+92 300 1234567", email: "",
    date: "2020-01-01", time: "03:30 PM PKT", appointmentType: "video",
    watchHandle: "general", watchTitle: "Consultation", watchImage: "", watchPrice: "", notes: "",
    createdAt: "2019-12-01T10:00:00.000Z", status: "confirmed",
  }

  function setup() {
    const service = { listAppointments: jest.fn().mockResolvedValue([]), createAppointments: jest.fn() }
    const logger = { info: jest.fn() }
    const container = { resolve: (key: string) => key === APPOINTMENT_MODULE ? service : logger }
    jest.mocked(readFile).mockResolvedValue(JSON.stringify([record]))
    return { service, container, logger }
  }

  it("previews historical bookings without database writes by default", async () => {
    const { service, container, logger } = setup()
    await importAppointments({ container: container as any, args: ["appointments.json"] })
    expect(service.createAppointments).not.toHaveBeenCalled()
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("Would import 1"))
  })

  it("imports reviewed records only with --apply and preserves booking identity", async () => {
    const { service, container } = setup()
    await importAppointments({ container: container as any, args: ["appointments.json", "--apply"] })
    expect(service.createAppointments).toHaveBeenCalledWith(expect.objectContaining({
      booking_id: record.bookingId, status: record.status, date: record.date, phone: "+923001234567",
    }))
  })

  it("skips a booking that already exists", async () => {
    const { service, container } = setup()
    service.listAppointments.mockResolvedValue([{ booking_id: record.bookingId, status: "confirmed" }])
    await importAppointments({ container: container as any, args: ["appointments.json", "--apply"] })
    expect(service.createAppointments).not.toHaveBeenCalled()
  })
})
