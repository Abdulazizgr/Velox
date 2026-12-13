import mongoose, { Schema, Document, Model } from "mongoose";

export type DayOfWeekKey =
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";

export interface IDayFreeSkateConfig {
  enabled: boolean;
  limit: number;
}

export interface IFreeSkateSettings extends Document {
  schedule: Record<DayOfWeekKey, IDayFreeSkateConfig>;
  updatedByStaffId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DayConfigSchema = new Schema<IDayFreeSkateConfig>(
  {
    enabled: { type: Boolean, default: false },
    limit: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const FreeSkateSettingsSchema = new Schema<IFreeSkateSettings>(
  {
    schedule: {
      sunday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      monday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      tuesday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      wednesday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      thursday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      friday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
      saturday: { type: DayConfigSchema, default: () => ({ enabled: false, limit: 0 }) },
    },
    updatedByStaffId: { type: String },
  },
  { timestamps: true }
);

export const FreeSkateSettings: Model<IFreeSkateSettings> =
  mongoose.models.FreeSkateSettings ||
  mongoose.model<IFreeSkateSettings>("FreeSkateSettings", FreeSkateSettingsSchema);
