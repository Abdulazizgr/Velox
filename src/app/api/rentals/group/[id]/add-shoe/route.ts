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
    const { shoeId, hasOwnSkates = false, durationMinutes } = await req.json();

    if ((!shoeId && !hasOwnSkates) || !durationMinutes) {
      return NextResponse.json(
        { error: "Shoe selection and duration are required" },
        { status: 400 }
      );
    }

    const baseDuration = Number(durationMinutes);
    if (![30, 60].includes(baseDuration)) {
      return NextResponse.json(
        { error: "Duration must be either 30 or 60 minutes" },
        { status: 400 }
      );
    }

    await connectDB();

    const group = await RentalGroup.findById(id);
    if (!group || group.status !== "ACTIVE") {
      return NextResponse.json({ error: "Active group not found" }, { status: 404 });
    }

    let shoeDoc: InstanceType<typeof Shoe> | null = null;
    let formattedShoeId = "";
    let shoeSize = 0;
    let skateType: "INLINE" | "QUAD" = "QUAD";
    let isExtended = false;
    let extendedType: "EXTENDED_SMALL" | "EXTENDED_MEDIUM" | "EXTENDED_LARGE" | undefined = undefined;

    if (hasOwnSkates) {
      formattedShoeId = shoeId?.trim() ? shoeId.trim().toUpperCase() : "OWN-SKATES";
    } else {
      formattedShoeId = shoeId.trim().toUpperCase();
      shoeDoc = await Shoe.findOne({ shoeId: formattedShoeId });
      if (!shoeDoc) {
        return NextResponse.json({ error: `Shoe "${formattedShoeId}" not found` }, { status: 404 });
      }
      if (shoeDoc.status !== "AVAILABLE") {
        return NextResponse.json(
          { error: `Shoe "${formattedShoeId}" is currently ${shoeDoc.status}` },
          { status: 400 }
        );
      }
      shoeSize = shoeDoc.size;
      skateType = shoeDoc.type || "QUAD";
      isExtended = shoeDoc.isExtended || false;
      extendedType = shoeDoc.extendedType;
    }

    const now = new Date();
    const isWeekend = [0, 6].includes(now.getDay());
    const gracePeriodMinutes = 5;
    const totalMinutes = baseDuration + gracePeriodMinutes;

    let basePrice = 0;
    if (hasOwnSkates) {
      basePrice =
        baseDuration === 30
          ? Math.max(0, (isWeekend ? 200 : 150) - 50)
          : Math.max(0, (isWeekend ? 300 : 250) - 100);
    } else {
      basePrice =
        baseDuration === 30 ? (isWeekend ? 200 : 150) : isWeekend ? 300 : 250;
    }

    const expectedEndTime = new Date(now.getTime() + totalMinutes * 60 * 1000);

    const rental = await RentalSession.create({
      shoeId: formattedShoeId,
      shoeSize,
      skateType,
      isExtended,
      extendedType,
      hasOwnSkates: Boolean(hasOwnSkates),
      customerName: group.customerName || `Group ${group.groupNumber}`,
      customerPhone: group.customerPhone || "",
      baseDurationMinutes: baseDuration,
      gracePeriodMinutes,
      totalMinutes,
      startedAt: now,
      expectedEndTime,
      basePrice,
      extensionPrice: 0,
      totalRentalFee: basePrice,
      pricingType: isWeekend ? "WEEKEND" : "WEEKDAY",
      status: "ACTIVE",
      paymentStatus: "UNPAID",
      groupId: group._id,
      groupNumber: group.groupNumber,
      registeredByStaffId: sessionUser.userId,
    });

    if (shoeDoc) {
      shoeDoc.status = "RENTED";
      await shoeDoc.save();
    }

    return NextResponse.json(
      {
        success: true,
        message: `Added ${formattedShoeId} to Group ${group.groupNumber}`,
        rental,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Add shoe to group error:", error);
    return NextResponse.json({ error: "Failed to add shoe to group" }, { status: 500 });
  }
}
