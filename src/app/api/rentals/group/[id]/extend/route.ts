import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession } from "@/models";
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
    const {
      sessionIds,
      addedMinutes = 30,
      paymentStatus = "UNPAID",
      paymentMethod,
    } = await req.json();

    const minutes = Number(addedMinutes);
    if (![-30, -15, 15, 30, 60].includes(minutes)) {
      return NextResponse.json(
        { error: "Time adjustment must be -30, -15, 15, 30, or 60 minutes" },
        { status: 400 }
      );
    }

    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group || group.status !== "ACTIVE") {
      return NextResponse.json({ error: "Active group not found" }, { status: 404 });
    }

    const query: Record<string, unknown> = {
      groupId: group._id,
      status: "ACTIVE",
    };
    if (Array.isArray(sessionIds) && sessionIds.length > 0) {
      query._id = { $in: sessionIds };
    }

    const targetSessions = await RentalSession.find(query);
    if (targetSessions.length === 0) {
      return NextResponse.json(
        { error: "No active sessions found to extend" },
        { status: 404 }
      );
    }

    const now = new Date();
    for (const s of targetSessions) {
      const isWeekend = s.pricingType === "WEEKEND";
      const absMins = Math.abs(minutes);
      const sign = minutes < 0 ? -1 : 1;
      let fee = 0;
      if (s.hasOwnSkates) {
        if (absMins === 15) fee = isWeekend ? 75 : 50;
        else if (absMins === 30) fee = isWeekend ? 150 : 100;
        else fee = isWeekend ? 200 : 150;
      } else {
        if (absMins === 15) fee = isWeekend ? 100 : 75;
        else if (absMins === 30) fee = isWeekend ? 200 : 150;
        else fee = isWeekend ? 300 : 250;
      }
      fee = fee * sign;

      s.totalMinutes = Math.max(5, (s.totalMinutes || 0) + minutes);
      s.expectedEndTime = new Date(
        new Date(s.expectedEndTime).getTime() + minutes * 60 * 1000
      );
      s.extensionPrice = Math.max(0, (s.extensionPrice || 0) + fee);
      s.totalRentalFee = Math.max(0, (s.totalRentalFee || 0) + fee);
      s.extensions.push({
        addedMinutes: minutes,
        additionalFee: fee,
        paymentStatus: paymentStatus === "PAID" ? "PAID" : "UNPAID",
        paymentMethod: paymentStatus === "PAID" ? paymentMethod || "CASH" : undefined,
        requestedAt: now,
      });

      await s.save();
    }

    return NextResponse.json({
      success: true,
      message: `Extended ${targetSessions.length} shoe(s) by ${minutes} minutes`,
      extendedCount: targetSessions.length,
    });
  } catch (error) {
    console.error("Extend group error:", error);
    return NextResponse.json({ error: "Failed to extend group" }, { status: 500 });
  }
}
