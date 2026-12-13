import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RentalGroup, RentalSession, Shoe, Sale } from "@/models";
import { getSession } from "@/lib/auth";
import { getEthiopiaDateKey, parseEthiopiaTimeString } from "@/lib/dateUtils";

interface GroupShoeInput {
  shoeId?: string;
  hasOwnSkates?: boolean;
  durationMinutes: number;
}

// GET /api/rentals/group - List active (or filtered) rental groups with their sessions and group snack tabs
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ACTIVE";
    const dateKey = searchParams.get("dateKey") || getEthiopiaDateKey();

    const query: Record<string, unknown> = {};
    if (status !== "ALL") {
      query.status = status;
    }
    if (status === "COMPLETED") {
      query.dateKey = dateKey;
    }

    const groups = await RentalGroup.find(query).sort({ createdAt: -1 }).lean();
    if (groups.length === 0) {
      return NextResponse.json({ groups: [] });
    }

    const groupIds = groups.map((g) => g._id);

    const [sessions, groupSales] = await Promise.all([
      RentalSession.find({ groupId: { $in: groupIds } })
        .sort({ expectedEndTime: 1 })
        .lean(),
      Sale.find({
        rentalGroupId: { $in: groupIds },
        saleType: "TAB",
      }).lean(),
    ]);

    const sessionsByGroup = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const gid = String(s.groupId);
      if (!sessionsByGroup.has(gid)) sessionsByGroup.set(gid, []);
      sessionsByGroup.get(gid)!.push(s);
    }

    const salesByGroup = new Map<string, typeof groupSales>();
    for (const sale of groupSales) {
      const gid = String(sale.rentalGroupId);
      if (!salesByGroup.has(gid)) salesByGroup.set(gid, []);
      salesByGroup.get(gid)!.push(sale);
    }

    const enrichedGroups = groups.map((g) => {
      const gid = String(g._id);
      const gSessions = sessionsByGroup.get(gid) || [];
      const gSales = salesByGroup.get(gid) || [];
      const unpaidTabTotal = gSales
        .filter((s) => s.paymentStatus === "UNPAID")
        .reduce((sum, s) => sum + (s.totalAmount || 0), 0);
      const tabTotal = gSales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);

      return {
        ...g,
        sessions: gSessions,
        groupSales: gSales,
        unpaidTabTotal,
        tabTotal,
      };
    });

    return NextResponse.json({ groups: enrichedGroups });
  } catch (error) {
    console.error("Get rental groups error:", error);
    return NextResponse.json({ error: "Failed to fetch rental groups" }, { status: 500 });
  }
}

// POST /api/rentals/group - Issue a new group skating session with multiple shoes
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      items,
      customerName = "",
      customerPhone = "",
      startTime,
      paymentStatus = "UNPAID",
      paymentMethod,
      notes,
    } = body as {
      items: GroupShoeInput[];
      customerName?: string;
      customerPhone?: string;
      startTime?: string;
      paymentStatus?: "PAID" | "UNPAID";
      paymentMethod?: "CASH" | "TELEBIRR" | "CBE";
      notes?: string;
    };

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "At least one shoe is required for group skating" },
        { status: 400 }
      );
    }

    await connectDB();

    // Validate all items and check shoe availability
    const seenShoeIds = new Set<string>();
    const resolvedItems: Array<{
      shoeDoc: InstanceType<typeof Shoe> | null;
      formattedShoeId: string;
      shoeSize: number;
      skateType: "INLINE" | "QUAD";
      isExtended: boolean;
      extendedType?: "EXTENDED_SMALL" | "EXTENDED_MEDIUM" | "EXTENDED_LARGE";
      hasOwnSkates: boolean;
      baseDuration: number;
    }> = [];

    for (const item of items) {
      const baseDuration = Number(item.durationMinutes);
      if (![30, 60].includes(baseDuration)) {
        return NextResponse.json(
          { error: "Each shoe duration must be either 30 or 60 minutes" },
          { status: 400 }
        );
      }

      if (item.hasOwnSkates) {
        const formattedShoeId = item.shoeId?.trim()
          ? item.shoeId.trim().toUpperCase()
          : "OWN-SKATES";
        resolvedItems.push({
          shoeDoc: null,
          formattedShoeId,
          shoeSize: 0,
          skateType: "QUAD",
          isExtended: false,
          hasOwnSkates: true,
          baseDuration,
        });
      } else {
        if (!item.shoeId?.trim()) {
          return NextResponse.json({ error: "Shoe ID is required" }, { status: 400 });
        }
        const formattedShoeId = item.shoeId.trim().toUpperCase();
        if (seenShoeIds.has(formattedShoeId)) {
          return NextResponse.json(
            { error: `Duplicate shoe "${formattedShoeId}" in group selection` },
            { status: 400 }
          );
        }
        seenShoeIds.add(formattedShoeId);

        const shoeDoc = await Shoe.findOne({ shoeId: formattedShoeId });
        if (!shoeDoc) {
          return NextResponse.json(
            { error: `Shoe "${formattedShoeId}" not found` },
            { status: 404 }
          );
        }
        if (shoeDoc.status !== "AVAILABLE") {
          return NextResponse.json(
            { error: `Shoe "${formattedShoeId}" is currently ${shoeDoc.status} and cannot be rented.` },
            { status: 400 }
          );
        }

        resolvedItems.push({
          shoeDoc,
          formattedShoeId,
          shoeSize: shoeDoc.size,
          skateType: shoeDoc.type || "QUAD",
          isExtended: shoeDoc.isExtended || false,
          extendedType: shoeDoc.extendedType,
          hasOwnSkates: false,
          baseDuration,
        });
      }
    }

    // Consecutive daily group number (Group 1, 2, 3...) resetting each day in EAT
    const now = new Date();
    let sessionStart = now;
    if (startTime) {
      const parsedStart = parseEthiopiaTimeString(startTime, now);
      if (parsedStart) {
        sessionStart = parsedStart;
      }
    }

    const dateKey = getEthiopiaDateKey(sessionStart);
    const latestGroup = await RentalGroup.findOne({ dateKey })
      .sort({ groupNumber: -1 })
      .select("groupNumber")
      .lean();
    const nextGroupNumber = (latestGroup?.groupNumber || 0) + 1;

    const group = await RentalGroup.create({
      groupNumber: nextGroupNumber,
      dateKey,
      customerName: customerName.trim() || `Group ${nextGroupNumber}`,
      customerPhone: customerPhone.trim(),
      status: "ACTIVE",
      paymentStatus: paymentStatus === "PAID" ? "PAID" : "UNPAID",
      paymentMethod: paymentStatus === "PAID" ? paymentMethod || "CASH" : undefined,
      registeredByStaffId: sessionUser.userId,
      notes,
    });

    const isWeekend = [0, 6].includes(sessionStart.getDay());
    const gracePeriodMinutes = 5;

    const createdSessions = [];
    for (const item of resolvedItems) {
      const totalMinutes = item.baseDuration + gracePeriodMinutes;
      let basePrice = 0;
      if (item.hasOwnSkates) {
        if (item.baseDuration === 30) {
          basePrice = Math.max(0, (isWeekend ? 200 : 150) - 50);
        } else {
          basePrice = Math.max(0, (isWeekend ? 300 : 250) - 100);
        }
      } else {
        if (item.baseDuration === 30) {
          basePrice = isWeekend ? 200 : 150;
        } else {
          basePrice = isWeekend ? 300 : 250;
        }
      }

      const expectedEndTime = new Date(sessionStart.getTime() + totalMinutes * 60 * 1000);

      const rental = await RentalSession.create({
        shoeId: item.formattedShoeId,
        shoeSize: item.shoeSize,
        skateType: item.skateType,
        isExtended: item.isExtended,
        extendedType: item.extendedType,
        hasOwnSkates: item.hasOwnSkates,
        customerName: customerName.trim() || `Group ${nextGroupNumber}`,
        customerPhone: customerPhone.trim(),
        baseDurationMinutes: item.baseDuration,
        gracePeriodMinutes,
        totalMinutes,
        startedAt: sessionStart,
        expectedEndTime,
        basePrice,
        extensionPrice: 0,
        totalRentalFee: basePrice,
        pricingType: isWeekend ? "WEEKEND" : "WEEKDAY",
        status: "ACTIVE",
        paymentStatus: paymentStatus === "PAID" ? "PAID" : "UNPAID",
        paymentMethod: paymentStatus === "PAID" ? paymentMethod || "CASH" : undefined,
        groupId: group._id,
        groupNumber: nextGroupNumber,
        registeredByStaffId: sessionUser.userId,
        notes,
      });

      createdSessions.push(rental);

      if (item.shoeDoc) {
        item.shoeDoc.status = "RENTED";
        await item.shoeDoc.save();
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `Group ${nextGroupNumber} started with ${createdSessions.length} shoes`,
        group,
        sessions: createdSessions,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Start group rental error:", error);
    return NextResponse.json({ error: "Failed to start group rental" }, { status: 500 });
  }
}
