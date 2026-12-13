import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { FreeSkateSettings, FreeSkateSession, DayOfWeekKey } from "@/models";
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

export async function GET() {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();

    let settings = await FreeSkateSettings.findOne().lean();
    if (!settings) {
      const created = await FreeSkateSettings.create({});
      settings = created.toObject();
    }

    const dayKey = getTodayDayKey();
    const dateKey = getEthiopiaDateKey();
    const todayConfig = settings.schedule[dayKey] || { enabled: false, limit: 0 };
    const usedToday = await FreeSkateSession.countDocuments({
      dateKey,
      status: { $ne: "CANCELLED" },
    });
    const remainingToday = todayConfig.enabled
      ? Math.max(0, todayConfig.limit - usedToday)
      : 0;

    return NextResponse.json({
      schedule: settings.schedule,
      dayKey,
      dateKey,
      enabled: todayConfig.enabled,
      limit: todayConfig.limit,
      usedToday,
      remainingToday,
      isOwner: sessionUser.role === "OWNER",
    });
  } catch (error) {
    console.error("Get free skate settings error:", error);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser || sessionUser.role !== "OWNER") {
      return NextResponse.json({ error: "Only owners can update settings" }, { status: 403 });
    }

    const { schedule } = await req.json();
    if (!schedule || typeof schedule !== "object") {
      return NextResponse.json({ error: "Invalid schedule payload" }, { status: 400 });
    }

    await connectDB();

    let settings = await FreeSkateSettings.findOne();
    if (!settings) {
      settings = await FreeSkateSettings.create({});
    }

    for (const day of DAY_KEYS) {
      if (schedule[day]) {
        settings.schedule[day] = {
          enabled: Boolean(schedule[day].enabled),
          limit: Math.max(0, Number(schedule[day].limit) || 0),
        };
      }
    }
    settings.updatedByStaffId = sessionUser.userId;
    settings.markModified("schedule");
    await settings.save();

    return NextResponse.json({ success: true, schedule: settings.schedule });
  } catch (error) {
    console.error("Update free skate settings error:", error);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
