import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Product, Sale, RentalSession, RentalGroup } from "@/models";
import { getSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      saleType, // "TAB" | "WALK_IN"
      rentalSessionId,
      rentalGroupId,
      shoeId,
      items, // Array of { productId, quantity }
      paymentStatus = "PAID", // "PAID" | "UNPAID"
      paymentMethod = "CASH", // If PAID
    } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Cart is empty. Please add items." },
        { status: 400 }
      );
    }

    if (saleType === "TAB" && !rentalSessionId && !rentalGroupId) {
      return NextResponse.json(
        { error: "Active rental session or group must be specified to add to a tab." },
        { status: 400 }
      );
    }

    await connectDB();

    // 1. If tab sale, verify rental session or group exists and is ACTIVE
    let activeRental = null;
    let activeGroup = null;
    if (saleType === "TAB") {
      if (rentalGroupId) {
        activeGroup = await RentalGroup.findById(rentalGroupId);
        if (!activeGroup || activeGroup.status !== "ACTIVE") {
          return NextResponse.json(
            { error: "The selected rental group is no longer active." },
            { status: 400 }
          );
        }
      } else {
        activeRental = await RentalSession.findById(rentalSessionId);
        if (!activeRental || activeRental.status !== "ACTIVE") {
          return NextResponse.json(
            { error: "The selected rental session is no longer active." },
            { status: 400 }
          );
        }
      }
    }

    // 2. Validate and reserve stock for all items
    const saleItems = [];
    let calculatedTotal = 0;

    for (const cartItem of items) {
      const product = await Product.findById(cartItem.productId);
      if (!product) {
        return NextResponse.json(
          { error: `Product ID ${cartItem.productId} not found.` },
          { status: 404 }
        );
      }

      const qty = Number(cartItem.quantity);
      if (qty <= 0) continue;

      if (product.currentStock < qty) {
        return NextResponse.json(
          {
            error: `Insufficient stock for "${product.name}". Available: ${product.currentStock}, Requested: ${qty}.`,
          },
          { status: 400 }
        );
      }

      // Deduct stock in real-time
      product.currentStock -= qty;
      await product.save();

      const subtotal = product.sellingPrice * qty;
      calculatedTotal += subtotal;

      saleItems.push({
        productId: product._id,
        productName: product.name,
        quantity: qty,
        unitPrice: product.sellingPrice,
        subtotal,
      });
    }

    // 3. Create Sale record
    const isPaid = paymentStatus === "PAID" || saleType === "WALK_IN";

    const sale = await Sale.create({
      rentalSessionId: activeRental?._id,
      rentalGroupId: activeGroup?._id,
      shoeId: activeRental?.shoeId || (activeGroup ? `GROUP-${activeGroup.groupNumber}` : shoeId),
      saleType: activeRental || activeGroup ? "TAB" : "WALK_IN",
      items: saleItems,
      totalAmount: calculatedTotal,
      paymentStatus: isPaid ? "PAID" : "UNPAID",
      paymentMethod: isPaid ? paymentMethod : undefined,
      registeredByStaffId: sessionUser.userId,
    });

    const successMessage = isPaid
      ? activeRental
        ? `Order settled for Shoe ${activeRental.shoeId} (${calculatedTotal} ETB via ${paymentMethod})`
        : `Sale settled for ${calculatedTotal} ETB via ${paymentMethod}`
      : `Items charged to Shoe ${activeRental?.shoeId}'s tab (+${calculatedTotal} ETB to collect on return)`;

    return NextResponse.json(
      {
        success: true,
        message: successMessage,
        sale,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Concession checkout error:", error);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}

