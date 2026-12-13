import mongoose, { Schema, Document, Model } from "mongoose";

export type FreeSkateStatus = "ACTIVE" | "RETURNED" | "CANCELLED";

export interface IFreeSkateSession extends Document {
  shoeId: string;
  shoeSize: number;
  skateType: "INLINE" | "QUAD";
  customerName?: string;
  notes?: string;
  dateKey: string; // YYYY-MM-DD in Ethiopia timezone (UTC+3)
  status: FreeSkateStatus;
  issuedAt: Date;
  returnedAt?: Date;
  registeredByStaffId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FreeSkateSessionSchema = new Schema<IFreeSkateSession>(
  {
    shoeId: { type: String, required: true, index: true },
    shoeSize: { type: Number, required: true },
    skateType: { type: String, enum: ["INLINE", "QUAD"], default: "QUAD" },
    customerName: { type: String, default: "Free Skater" },
    notes: { type: String, default: "" },
    dateKey: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["ACTIVE", "RETURNED", "CANCELLED"],
      default: "ACTIVE",
      index: true,
    },
    issuedAt: { type: Date, default: Date.now, index: true },
    returnedAt: { type: Date },
    registeredByStaffId: { type: String },
  },
  { timestamps: true }
);

export const FreeSkateSession: Model<IFreeSkateSession> =
  mongoose.models.FreeSkateSession ||
  mongoose.model<IFreeSkateSession>("FreeSkateSession", FreeSkateSessionSchema);
