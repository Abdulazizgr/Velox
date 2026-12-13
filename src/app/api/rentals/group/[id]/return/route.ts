import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession, Shoe, Sale } from "@/models";
import { getSession } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { paymentMethod = "CASH", paymentStatus = "PAID" } = await req.json();

    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const now = new Date();
    const sessions = await RentalSession.find({ groupId: group._id });

    for (const s of sessions) {
      if (s.status === "ACTIVE" || s.status === "RETURNED_UNPAID") {
        s.status = paymentStatus === "PAID" ? "COMPLETED" : "RETURNED_UNPAID";
        s.actualReturnTime = s.actualReturnTime || now;
        s.isShoeReturned = true;
        s.shoeReturnedAt = s.shoeReturnedAt || now;
      }
      if (paymentStatus === "PAID") {
        s.paymentStatus = "PAID";
        s.paymentMethod = paymentMethod;
      }
      await s.save();

      if (!s.hasOwnSkates && s.shoeId) {
        await Shoe.updateOne(
          { shoeId: s.shoeId, status: "RENTED" },
          { $set: { status: "AVAILABLE" } }
        );
      }
    }

    if (paymentStatus === "PAID") {
      await Sale.updateMany(
        { rentalGroupId: group._id, paymentStatus: "UNPAID" },
        { $set: { paymentStatus: "PAID", paymentMethod } }
      );
      group.paymentStatus = "PAID";
      group.paymentMethod = paymentMethod;
    }

    group.status = "COMPLETED";
    await group.save();

    return NextResponse.json({
      success: true,
      message: `Group ${group.groupNumber} returned and settled`,
      group,
    });
  } catch (error) {
    console.error("Return group error:", error);
    return NextResponse.json({ error: "Failed to return group" }, { status: 500 });
  }
}
