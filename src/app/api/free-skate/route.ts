import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { FreeSkateSettings, FreeSkateSession, Shoe, DayOfWeekKey } from "@/models";
import { getSession } from "@/lib/auth";
import { getEthiopiaDateKey } from "@/lib/dateUtils";

const DAY_KEYS: DayOfWeekKey[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function getTodayDayKey(): DayOfWeekKey {
  const eatNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return DAY_KEYS[eatNow.getUTCDay()];
}

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status"); // ACTIVE | RETURNED | ALL
    const dateKey = searchParams.get("dateKey");

    await connectDB();

    const query: Record<string, unknown> = {};
    if (status && status !== "ALL") {
      query.status = status;
    }
    if (dateKey) {
      query.dateKey = dateKey;
    }

    const sessions = await FreeSkateSession.find(query)
      .sort({ issuedAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("Get free skate sessions error:", error);
    return NextResponse.json({ error: "Failed to fetch free skate sessions" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { shoeId, customerName = "Free Skater", notes = "" } = await req.json();
    if (!shoeId?.trim()) {
      return NextResponse.json({ error: "Shoe ID is required" }, { status: 400 });
    }

    await connectDB();

    const dayKey = getTodayDayKey();
    const dateKey = getEthiopiaDateKey();

    let settings = await FreeSkateSettings.findOne().lean();
    if (!settings) {
      const created = await FreeSkateSettings.create({});
      settings = created.toObject();
    }

    const todayConfig = settings.schedule[dayKey] || { enabled: false, limit: 0 };
    if (!todayConfig.enabled) {
      return NextResponse.json(
        { error: `Free skating is turned OFF for ${dayKey}.` },
        { status: 403 }
      );
    }

    const usedToday = await FreeSkateSession.countDocuments({
      dateKey,
      status: { $ne: "CANCELLED" },
    });
    if (usedToday >= todayConfig.limit) {
      return NextResponse.json(
        { error: `Daily free skating limit (${todayConfig.limit}) has been reached.` },
        { status: 403 }
      );
    }

    const formattedShoeId = shoeId.trim().toUpperCase();
    const shoeDoc = await Shoe.findOne({ shoeId: formattedShoeId });
    if (!shoeDoc) {
      return NextResponse.json({ error: `Shoe "${formattedShoeId}" not found` }, { status: 404 });
    }
    if (shoeDoc.status !== "AVAILABLE") {
      return NextResponse.json(
        { error: `Shoe "${formattedShoeId}" is currently ${shoeDoc.status}` },
        { status: 400 }
      );
    }

    const freeSession = await FreeSkateSession.create({
      shoeId: formattedShoeId,
      shoeSize: shoeDoc.size,
      skateType: shoeDoc.type || "QUAD",
      customerName: customerName.trim() || "Free Skater",
      notes: notes.trim(),
      dateKey,
      status: "ACTIVE",
      issuedAt: new Date(),
      registeredByStaffId: sessionUser.userId,
    });

    shoeDoc.status = "RENTED";
    await shoeDoc.save();

    return NextResponse.json(
      { success: true, session: freeSession },
      { status: 201 }
    );
  } catch (error) {
    console.error("Issue free skate error:", error);
    return NextResponse.json({ error: "Failed to issue free skate" }, { status: 500 });
  }
}
