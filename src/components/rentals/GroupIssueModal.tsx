"use client";

import React, { useState } from "react";
import { X, Users, Plus, Trash2, Clock, CheckCircle2 } from "lucide-react";

interface AvailableShoe {
  _id: string;
  shoeId: string;
  size: number;
  type?: "INLINE" | "QUAD";
  status: string;
}

interface GroupShoeItem {
  key: string;
  shoeId: string;
  hasOwnSkates: boolean;
  durationMinutes: 30 | 60;
}

interface GroupIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableShoes: AvailableShoe[];
  onSuccess: () => void;
}

export default function GroupIssueModal({
  isOpen,
  onClose,
  availableShoes,
  onSuccess,
}: GroupIssueModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [sameDurationForAll, setSameDurationForAll] = useState(true);
  const [sharedDuration, setSharedDuration] = useState<30 | 60>(60);
  const [items, setItems] = useState<GroupShoeItem[]>([]);
  const [shoeSearch, setShoeSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"UNPAID" | "PAID">("UNPAID");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TELEBIRR" | "CBE">("CASH");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const readyShoes = availableShoes.filter(
    (s) =>
      s.status === "AVAILABLE" &&
      !items.some((i) => !i.hasOwnSkates && i.shoeId === s.shoeId) &&
      (shoeSearch.trim() === "" ||
        s.shoeId.toLowerCase().includes(shoeSearch.toLowerCase()) ||
        String(s.size).includes(shoeSearch.trim()))
  );

  const addShoe = (shoeId: string) => {
    setItems((prev) => [
      ...prev,
      {
        key: `${shoeId}-${Date.now()}`,
        shoeId,
        hasOwnSkates: false,
        durationMinutes: sharedDuration,
      },
    ]);
    setShoeSearch("");
  };

  const addOwnSkates = () => {
    const count = items.filter((i) => i.hasOwnSkates).length + 1;
    setItems((prev) => [
      ...prev,
      {
        key: `OWN-${Date.now()}-${count}`,
        shoeId: `OWN-SKATES-${count}`,
        hasOwnSkates: true,
        durationMinutes: sharedDuration,
      },
    ]);
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const updateItemDuration = (key: string, duration: 30 | 60) => {
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, durationMinutes: duration } : i))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError("Please select at least one shoe for the group.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        paymentStatus,
        paymentMethod: paymentStatus === "PAID" ? paymentMethod : undefined,
        items: items.map((i) => ({
          shoeId: i.shoeId,
          hasOwnSkates: i.hasOwnSkates,
          durationMinutes: sameDurationForAll ? sharedDuration : i.durationMinutes,
        })),
      };

      const res = await fetch("/api/rentals/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to start group skating");
        return;
      }

      setItems([]);
      setCustomerName("");
      setCustomerPhone("");
      onSuccess();
      onClose();
    } catch {
      setError("Network error while starting group skating");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-indigo-500/40 bg-zinc-900 p-6 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-indigo-500/20 p-2 text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Issue Group / Family Skating</h2>
              <p className="text-xs text-zinc-400">
                Select multiple shoes and set shared or individual durations
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Family / Group Name (Optional)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Abebe Family"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Phone Number (Optional)
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Duration Mode */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                <Clock className="h-4 w-4 text-indigo-400" />
                <span>Duration Mode</span>
              </div>
              <div className="flex rounded-lg bg-zinc-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSameDurationForAll(true)}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    sameDurationForAll
                      ? "bg-indigo-600 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Same for All
                </button>
                <button
                  type="button"
                  onClick={() => setSameDurationForAll(false)}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    !sameDurationForAll
                      ? "bg-indigo-600 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Per Shoe
                </button>
              </div>
            </div>

            {sameDurationForAll && (
              <div className="mt-3 flex gap-2">
                {[30, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setSharedDuration(mins as 30 | 60)}
                    className={`flex-1 rounded-lg border py-2 text-sm font-semibold transition ${
                      sharedDuration === mins
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                        : "border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {mins === 30 ? "30 Minutes" : "1 Hour (60m)"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Shoe Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-400">
                Add Shoes ({items.length} selected)
              </label>
              <button
                type="button"
                onClick={addOwnSkates}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Own Skates
              </button>
            </div>

            <input
              type="text"
              value={shoeSearch}
              onChange={(e) => setShoeSearch(e.target.value)}
              placeholder="Search available shoe ID or size..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />

            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/50 p-2">
              {readyShoes.length === 0 ? (
                <span className="text-xs text-zinc-500">No matching available shoes</span>
              ) : (
                readyShoes.slice(0, 40).map((shoe) => (
                  <button
                    key={shoe._id}
                    type="button"
                    onClick={() => addShoe(shoe.shoeId)}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-indigo-500 hover:bg-indigo-500/20"
                  >
                    <Plus className="h-3 w-3 text-indigo-400" />
                    {shoe.shoeId} <span className="text-zinc-400">(Sz {shoe.size})</span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Selected Shoes List */}
          {items.length > 0 && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-400" />
                    <span className="font-semibold">{item.shoeId}</span>
                    {item.hasOwnSkates && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                        Own Skates
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!sameDurationForAll ? (
                      <select
                        value={item.durationMinutes}
                        onChange={(e) =>
                          updateItemDuration(item.key, Number(e.target.value) as 30 | 60)
                        }
                        className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-white"
                      >
                        <option value={30}>30 min</option>
                        <option value={60}>1 hour</option>
                      </select>
                    ) : (
                      <span className="text-xs text-zinc-400">
                        {sharedDuration === 30 ? "30m" : "1h"}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="rounded p-1 text-zinc-400 hover:bg-red-500/20 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Payment */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="flex gap-2">
              {(["UNPAID", "PAID"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPaymentStatus(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    paymentStatus === st
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-800 text-zinc-400 hover:text-white"
                  }`}
                >
                  {st === "UNPAID" ? "Pay on Return" : "Paid Now"}
                </button>
              ))}
            </div>
            {paymentStatus === "PAID" && (
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as "CASH" | "TELEBIRR" | "CBE")
                }
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-white"
              >
                <option value="CASH">Cash</option>
                <option value="TELEBIRR">Telebirr</option>
                <option value="CBE">CBE</option>
              </select>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? "Starting..." : `Start Group (${items.length} Shoes)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
