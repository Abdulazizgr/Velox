import mongoose, { Schema, Document, Model } from "mongoose";

export type GroupStatus = "ACTIVE" | "COMPLETED";
export type GroupPaymentStatus = "PAID" | "UNPAID";
export type GroupPaymentMethod = "CASH" | "TELEBIRR" | "CBE";

export interface IRentalGroup extends Document {
  groupNumber: number;
  dateKey: string; // YYYY-MM-DD in Ethiopia timezone (UTC+3)
  customerName?: string;
  customerPhone?: string;
  status: GroupStatus;
  paymentStatus: GroupPaymentStatus;
  paymentMethod?: GroupPaymentMethod;
  registeredByStaffId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RentalGroupSchema = new Schema<IRentalGroup>(
  {
    groupNumber: {
      type: Number,
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      default: "",
    },
    customerPhone: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "COMPLETED"],
      default: "ACTIVE",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ["PAID", "UNPAID"],
      default: "UNPAID",
    },
    paymentMethod: {
      type: String,
      enum: ["CASH", "TELEBIRR", "CBE"],
    },
    registeredByStaffId: {
      type: String,
    },
    notes: {
      type: String,
    },
  },
  { timestamps: true }
);

RentalGroupSchema.index({ dateKey: 1, groupNumber: 1 }, { unique: true });

export const RentalGroup: Model<IRentalGroup> =
  mongoose.models.RentalGroup ||
  mongoose.model<IRentalGroup>("RentalGroup", RentalGroupSchema);
