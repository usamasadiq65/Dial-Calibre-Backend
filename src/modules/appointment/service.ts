import { MedusaService } from "@medusajs/framework/utils"
import Appointment from "./models/appointment"

export default class AppointmentModuleService extends MedusaService({ Appointment }) {}
