import mongoose, { Schema, Document, Model } from "mongoose";

export type SessionPricingType = "WEEKDAY" | "WEEKEND";
export type SessionStatus = "ACTIVE" | "COMPLETED" | "CANCELLED" | "RETURNED_UNPAID";
export type PaymentStatus = "PAID" | "UNPAID";
export type PaymentMethod = "CASH" | "TELEBIRR" | "CBE";

export interface IShoeSwapLog {
  oldShoeId: string;
  newShoeId: string;
  swappedAt: Date;
  reason?: string;
}

export interface ISessionExtensionLog {
  addedMinutes: number;
  additionalFee: number;
  paymentStatus?: "PAID" | "UNPAID";
  paymentMethod?: "CASH" | "TELEBIRR" | "CBE";
  requestedAt: Date;
}

export interface IRentalSession extends Document {
  shoeId: string; // Current assigned Shoe ID
  shoeSize: number;
  skateType?: "INLINE" | "QUAD";
  isExtended?: boolean;
  extendedType?: "EXTENDED_SMALL" | "EXTENDED_MEDIUM" | "EXTENDED_LARGE";
  customerName?: string;
  customerPhone?: string;
  baseDurationMinutes: number; // 30 or 60
  gracePeriodMinutes: number;  // Default 5
  totalMinutes: number;        // base + grace + extensions
  startedAt: Date;
  expectedEndTime: Date;
  actualReturnTime?: Date;
  basePrice: number;
  extensionPrice: number;
  totalRentalFee: number;
  pricingType: SessionPricingType;
  status: SessionStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  hasOwnSkates?: boolean;
  isShoeReturned?: boolean;
  shoeReturnedAt?: Date;
  billedToSessionId?: string;
  billedToShoeId?: string;
  billedToCustomerName?: string;
  payingForSessionIds?: string[];
  groupId?: mongoose.Types.ObjectId;
  groupNumber?: number;
  shoeSwaps: IShoeSwapLog[];
  extensions: ISessionExtensionLog[];
  registeredByStaffId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RentalSessionSchema = new Schema<IRentalSession>(
  {
    shoeId: {
      type: String,
      required: true,
      index: true,
    },
    shoeSize: {
      type: Number,
      required: true,
    },
    skateType: {
      type: String,
      enum: ["INLINE", "QUAD"],
      default: "QUAD",
    },
    isExtended: {
      type: Boolean,
      default: false,
    },
    extendedType: {
      type: String,
      enum: ["EXTENDED_SMALL", "EXTENDED_MEDIUM", "EXTENDED_LARGE"],
    },
    customerName: {
      type: String,
      default: "Skater",
    },
    customerPhone: {
      type: String,
      default: "",
    },
    baseDurationMinutes: {
      type: Number,
      required: true, // 30 or 60
    },
    gracePeriodMinutes: {
      type: Number,
      default: 5,
    },
    totalMinutes: {
      type: Number,
      required: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expectedEndTime: {
      type: Date,
      required: true,
      index: true,
    },
    actualReturnTime: {
      type: Date,
    },
    basePrice: {
      type: Number,
      required: true,
    },
    extensionPrice: {
      type: Number,
      default: 0,
    },
    totalRentalFee: {
      type: Number,
      required: true,
    },
    pricingType: {
      type: String,
      enum: ["WEEKDAY", "WEEKEND"],
      required: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "CANCELLED", "RETURNED_UNPAID"],
      default: "ACTIVE",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ["PAID", "UNPAID"],
      default: "UNPAID",
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ["CASH", "TELEBIRR", "CBE"],
    },
    hasOwnSkates: {
      type: Boolean,
      default: false,
    },
    isShoeReturned: {
      type: Boolean,
      default: false,
    },
    shoeReturnedAt: {
      type: Date,
    },
    billedToSessionId: {
      type: String,
      index: true,
    },
    billedToShoeId: {
      type: String,
    },
    billedToCustomerName: {
      type: String,
    },
    payingForSessionIds: {
      type: [String],
      default: [],
    },
    groupId: {
      type: Schema.Types.ObjectId,
      ref: "RentalGroup",
      index: true,
    },
    groupNumber: {
      type: Number,
    },
    shoeSwaps: [
      {
        oldShoeId: String,
        newShoeId: String,
        swappedAt: { type: Date, default: Date.now },
        reason: String,
      },
    ],
    extensions: [
      {
        addedMinutes: Number,
        additionalFee: Number,
        paymentStatus: { type: String, enum: ["PAID", "UNPAID"] },
        paymentMethod: { type: String, enum: ["CASH", "TELEBIRR", "CBE"] },
        requestedAt: { type: Date, default: Date.now },
      },
    ],
    registeredByStaffId: {
      type: String,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

export const RentalSession: Model<IRentalSession> =
  mongoose.models.RentalSession ||
  mongoose.model<IRentalSession>("RentalSession", RentalSessionSchema);

