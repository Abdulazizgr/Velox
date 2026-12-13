import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession } from "@/models";
import { getSession } from "@/lib/auth";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { customerName, customerPhone, paymentStatus, paymentMethod } = await req.json();

    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    if (typeof customerName === "string") {
      group.customerName = customerName.trim();
    }
    if (typeof customerPhone === "string") {
      group.customerPhone = customerPhone.trim();
    }
    if (paymentStatus === "PAID" || paymentStatus === "UNPAID") {
      group.paymentStatus = paymentStatus;
      group.paymentMethod = paymentStatus === "PAID" ? paymentMethod || "CASH" : undefined;

      // Sync payment status to all non-cancelled sessions in the group
      await RentalSession.updateMany(
        { groupId: group._id, status: { $ne: "CANCELLED" } },
        {
          $set: {
            paymentStatus,
            ...(paymentStatus === "PAID" ? { paymentMethod: paymentMethod || "CASH" } : {}),
          },
        }
      );
    }

    await group.save();

    return NextResponse.json({ success: true, group });
  } catch (error) {
    console.error("Update group error:", error);
    return NextResponse.json({ error: "Failed to update group" }, { status: 500 });
  }
}
