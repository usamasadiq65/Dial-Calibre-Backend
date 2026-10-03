import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261003094220 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "appointment" drop constraint if exists "appointment_booking_id_unique";`);
    this.addSql(`create table if not exists "appointment" ("id" text not null, "booking_id" text not null, "name" text not null, "phone" text not null, "email" text not null, "watch_handle" text not null, "watch_title" text not null, "watch_image" text not null, "watch_price" text not null, "appointment_type" text check ("appointment_type" in ('video', 'call')) not null, "date" text not null, "time" text not null, "notes" text not null, "status" text check ("status" in ('confirmed', 'completed', 'canceled')) not null default 'confirmed', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "appointment_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_appointment_booking_id_unique" ON "appointment" ("booking_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_appointment_deleted_at" ON "appointment" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_appointment_active_contact_slot" ON "appointment" ("phone", "date", "time") WHERE status != 'canceled' AND deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "appointment" cascade;`);
  }

}
