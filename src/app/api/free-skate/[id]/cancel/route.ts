import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { FreeSkateSession, Shoe } from "@/models";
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

    const freeSession = await FreeSkateSession.findById(id);
    if (!freeSession) {
      return NextResponse.json({ error: "Free skate session not found" }, { status: 404 });
    }
    if (freeSession.status !== "ACTIVE") {
      return NextResponse.json({ error: "Session is not active" }, { status: 400 });
    }

    freeSession.status = "CANCELLED";
    await freeSession.save();

    await Shoe.updateOne(
      { shoeId: freeSession.shoeId, status: "RENTED" },
      { $set: { status: "AVAILABLE" } }
    );

    return NextResponse.json({ success: true, session: freeSession });
  } catch (error) {
    console.error("Cancel free skate error:", error);
    return NextResponse.json({ error: "Failed to cancel free skate" }, { status: 500 });
  }
}
