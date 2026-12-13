import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession, Shoe } from "@/models";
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
    let sessionIds: string[] | undefined;
    try {
      const body = await req.json();
      if (Array.isArray(body?.sessionIds) && body.sessionIds.length > 0) {
        sessionIds = body.sessionIds;
      }
    } catch {
      // No body means cancel all
    }

    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const query: Record<string, unknown> = { groupId: group._id, status: "ACTIVE" };
    if (sessionIds) {
      query._id = { $in: sessionIds };
    }

    const sessions = await RentalSession.find(query);
    for (const s of sessions) {
      s.status = "CANCELLED";
      await s.save();
      if (!s.hasOwnSkates && s.shoeId) {
        await Shoe.updateOne(
          { shoeId: s.shoeId, status: "RENTED" },
          { $set: { status: "AVAILABLE" } }
        );
      }
    }

    const remainingActive = await RentalSession.countDocuments({
      groupId: group._id,
      status: "ACTIVE",
    });
    if (remainingActive === 0) {
      group.status = "COMPLETED";
      await group.save();
    }

    return NextResponse.json({
      success: true,
      message: sessionIds
        ? `Cancelled ${sessions.length} shoe(s) from Group ${group.groupNumber}`
        : `Group ${group.groupNumber} cancelled`,
    });
  } catch (error) {
    console.error("Cancel group error:", error);
    return NextResponse.json({ error: "Failed to cancel group" }, { status: 500 });
  }
}
