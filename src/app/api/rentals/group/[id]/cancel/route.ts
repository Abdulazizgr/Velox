import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession, Shoe } from "@/models";
import { getSession } from "@/lib/auth";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const sessions = await RentalSession.find({ groupId: group._id });
    for (const s of sessions) {
      if (s.status === "ACTIVE") {
        s.status = "CANCELLED";
        await s.save();
        if (!s.hasOwnSkates && s.shoeId) {
          await Shoe.updateOne(
            { shoeId: s.shoeId, status: "RENTED" },
            { $set: { status: "AVAILABLE" } }
          );
        }
      }
    }

    group.status = "COMPLETED";
    await group.save();

    return NextResponse.json({
      success: true,
      message: `Group ${group.groupNumber} cancelled`,
    });
  } catch (error) {
    console.error("Cancel group error:", error);
    return NextResponse.json({ error: "Failed to cancel group" }, { status: 500 });
  }
}
