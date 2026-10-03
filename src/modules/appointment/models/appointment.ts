import { model } from "@medusajs/framework/utils"

const Appointment = model.define("appointment", {
  id: model.id().primaryKey(),
  booking_id: model.text().unique(),
  name: model.text(),
  phone: model.text(),
  email: model.text(),
  watch_handle: model.text(),
  watch_title: model.text(),
  watch_image: model.text(),
  watch_price: model.text(),
  appointment_type: model.enum(["video", "call"]),
  date: model.text(),
  time: model.text(),
  notes: model.text(),
  status: model.enum(["confirmed", "completed", "canceled"]).default("confirmed"),
}).indexes([
  {
    name: "IDX_appointment_active_contact_slot",
    on: ["phone", "date", "time"],
    unique: true,
    where: { status: { $ne: "canceled" }, deleted_at: null },
  },
])

export default Appointment
