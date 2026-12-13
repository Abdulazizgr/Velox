"use client";

import React, { useState, useEffect } from "react";
import {
  Users,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Plus,
  RotateCcw,
  CheckCircle2,
  X,
} from "lucide-react";

export interface GroupSessionItem {
  _id: string;
  shoeId: string;
  shoeSize: number;
  hasOwnSkates?: boolean;
  baseDurationMinutes: number;
  startedAt: string;
  expectedEndTime: string;
  totalRentalFee: number;
  status: "ACTIVE" | "COMPLETED" | "CANCELLED" | "RETURNED_UNPAID";
  paymentStatus: "PAID" | "UNPAID";
  isShoeReturned?: boolean;
}

export interface GroupRentalData {
  _id: string;
  groupNumber: number;
  dateKey: string;
  customerName?: string;
  customerPhone?: string;
  status: "ACTIVE" | "COMPLETED";
  paymentStatus: "PAID" | "UNPAID";
  sessions: GroupSessionItem[];
  unpaidTabTotal: number;
  tabTotal: number;
}

interface AvailableShoe {
  _id: string;
  shoeId: string;
  size: number;
  status: string;
}

interface GroupRentalCardProps {
  group: GroupRentalData;
  availableShoes: AvailableShoe[];
  onRefresh: () => void;
  onReturnSingleShoe: (session: GroupSessionItem) => void;
  onAddGroupSnack: (group: GroupRentalData) => void;
}

function formatRemaining(expectedEndTime: string, nowMs: number) {
  const diffMs = new Date(expectedEndTime).getTime() - nowMs;
  const totalSec = Math.floor(Math.abs(diffMs) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const formatted = `${mins}:${String(secs).padStart(2, "0")}`;
  return {
    isOverdue: diffMs < 0,
    diffMs,
    formatted: diffMs < 0 ? `-${formatted}` : formatted,
  };
}

export default function GroupRentalCard({
  group,
  availableShoes,
  onRefresh,
  onReturnSingleShoe,
  onAddGroupSnack,
}: GroupRentalCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals inside card
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [extendTarget, setExtendTarget] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [extendMinutes, setExtendMinutes] = useState<15 | 30 | 60>(30);
  const [extending, setExtending] = useState(false);

  const [showAddShoeModal, setShowAddShoeModal] = useState(false);
  const [lateShoeId, setLateShoeId] = useState("");
  const [lateDuration, setLateDuration] = useState<30 | 60>(60);
  const [addingShoe, setAddingShoe] = useState(false);

  const [showReturnAllModal, setShowReturnAllModal] = useState(false);
  const [returnPaymentMethod, setReturnPaymentMethod] = useState<"CASH" | "TELEBIRR" | "CBE">("CASH");
  const [returningAll, setReturningAll] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const activeSessions = group.sessions.filter((s) => s.status === "ACTIVE");
  const sortedActive = [...activeSessions].sort(
    (a, b) => new Date(a.expectedEndTime).getTime() - new Date(b.expectedEndTime).getTime()
  );

  const earliestSession = sortedActive[0];
  const earliestTimer = earliestSession
    ? formatRemaining(earliestSession.expectedEndTime, nowMs)
    : null;

  const allSameTime =
    sortedActive.length <= 1 ||
    sortedActive.every(
      (s) =>
        Math.abs(
          new Date(s.expectedEndTime).getTime() -
            new Date(sortedActive[0].expectedEndTime).getTime()
        ) < 5000
    );

  const unpaidRentalTotal = group.sessions
    .filter((s) => s.paymentStatus === "UNPAID" && s.status !== "CANCELLED")
    .reduce((sum, s) => sum + (s.totalRentalFee || 0), 0);
  const totalDue = unpaidRentalTotal + (group.unpaidTabTotal || 0);

  const handleExtend = async () => {
    setExtending(true);
    try {
      const res = await fetch(`/api/rentals/group/${group._id}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addedMinutes: extendMinutes,
          sessionIds: extendTarget === "SELECTED" ? selectedSessionIds : undefined,
        }),
      });
      if (res.ok) {
        setShowExtendModal(false);
        onRefresh();
      }
    } finally {
      setExtending(false);
    }
  };

  const handleAddLateShoe = async () => {
    if (!lateShoeId) return;
    setAddingShoe(true);
    try {
      const res = await fetch(`/api/rentals/group/${group._id}/add-shoe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shoeId: lateShoeId,
          durationMinutes: lateDuration,
        }),
      });
      if (res.ok) {
        setShowAddShoeModal(false);
        setLateShoeId("");
        onRefresh();
      }
    } finally {
      setAddingShoe(false);
    }
  };

  const handleReturnAll = async () => {
    setReturningAll(true);
    try {
      const res = await fetch(`/api/rentals/group/${group._id}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: returnPaymentMethod,
          paymentStatus: "PAID",
        }),
      });
      if (res.ok) {
        setShowReturnAllModal(false);
        onRefresh();
      }
    } finally {
      setReturningAll(false);
    }
  };

  const readyShoes = availableShoes.filter((s) => s.status === "AVAILABLE");

  return (
    <div className="rounded-2xl border-2 border-indigo-500/70 bg-zinc-900/95 p-4 text-zinc-100 shadow-lg ring-1 ring-indigo-500/20">
      {/* Header / Collapsed Summary */}
      <div
        onClick={() => setExpanded((prev) => !prev)}
        className="flex cursor-pointer items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">
                Group {group.groupNumber}
              </span>
              <span className="font-semibold text-white">
                {group.customerName || `Group ${group.groupNumber}`}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              {activeSessions.length} active / {group.sessions.length} total shoes
              {group.unpaidTabTotal > 0 && (
                <span className="ml-2 text-amber-400">
                  • Snacks: {group.unpaidTabTotal} ETB
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {earliestTimer && (
            <div className="text-right">
              <div
                className={`font-mono text-lg font-bold ${
                  earliestTimer.isOverdue ? "text-red-400" : "text-emerald-400"
                }`}
              >
                {earliestTimer.formatted}
              </div>
              {!allSameTime && earliestSession && (
                <div className="text-[10px] text-zinc-400">
                  Earliest: {earliestSession.shoeId}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-white"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Shoe List */}
      {expanded && (
        <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-3">
          {group.sessions.map((s) => {
            const timer = formatRemaining(s.expectedEndTime, nowMs);
            const isReturned = s.status !== "ACTIVE";
            return (
              <div
                key={s._id}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                  isReturned ? "bg-zinc-950/40 text-zinc-500" : "bg-zinc-800/70"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{s.shoeId}</span>
                  {s.shoeSize > 0 && (
                    <span className="text-xs text-zinc-400">Sz {s.shoeSize}</span>
                  )}
                  <span className="text-xs text-zinc-400">({s.baseDurationMinutes}m)</span>
                </div>

                <div className="flex items-center gap-2.5">
                  {isReturned ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Returned
                    </span>
                  ) : (
                    <>
                      <span
                        className={`font-mono text-xs font-bold ${
                          timer.isOverdue ? "text-red-400" : "text-emerald-400"
                        }`}
                      >
                        {timer.formatted}
                      </span>
                      <button
                        type="button"
                        onClick={() => onReturnSingleShoe(s)}
                        className="rounded-lg bg-zinc-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-600"
                      >
                        Return
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Group Action Bar */}
      <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
        <button
          type="button"
          onClick={() => onAddGroupSnack(group)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
        >
          <Coffee className="h-3.5 w-3.5" />
          Add Snack
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedSessionIds(activeSessions.map((s) => s._id));
            setShowExtendModal(true);
          }}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/25"
        >
          <Clock className="h-3.5 w-3.5" />
          Add Time
        </button>

        <button
          type="button"
          onClick={() => setShowAddShoeModal(true)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Shoe
        </button>

        <button
          type="button"
          onClick={() => setShowReturnAllModal(true)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Return All
        </button>
      </div>

      {/* Extend Modal */}
      {showExtendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-bold">Extend Group {group.groupNumber}</h3>
              <button onClick={() => setShowExtendModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setExtendTarget("ALL")}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                    extendTarget === "ALL" ? "bg-indigo-600 text-white" : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  All Active ({activeSessions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExtendTarget("SELECTED")}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                    extendTarget === "SELECTED"
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  Select Shoes
                </button>
              </div>

              {extendTarget === "SELECTED" && (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-zinc-800 p-2">
                  {activeSessions.map((s) => (
                    <label key={s._id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedSessionIds.includes(s._id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedSessionIds((prev) => [...prev, s._id]);
                          } else {
                            setSelectedSessionIds((prev) => prev.filter((id) => id !== s._id));
                          }
                        }}
                      />
                      <span>{s.shoeId}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                {([15, 30, 60] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExtendMinutes(m)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${
                      extendMinutes === m
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                        : "border-zinc-700 bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    +{m} min
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={extending}
                onClick={handleExtend}
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {extending ? "Extending..." : "Confirm Extension"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Late Shoe Modal */}
      {showAddShoeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-bold">Add Late Shoe to Group {group.groupNumber}</h3>
              <button onClick={() => setShowAddShoeModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={lateShoeId}
                onChange={(e) => setLateShoeId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white"
              >
                <option value="">Select available shoe...</option>
                {readyShoes.map((s) => (
                  <option key={s._id} value={s.shoeId}>
                    {s.shoeId} (Size {s.size})
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                {([30, 60] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLateDuration(m)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${
                      lateDuration === m
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                        : "border-zinc-700 bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {m === 30 ? "30 Minutes" : "1 Hour"}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={addingShoe || !lateShoeId}
                onClick={handleAddLateShoe}
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {addingShoe ? "Adding..." : "Add Shoe to Group"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return All Settlement Modal */}
      {showReturnAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-bold">Return All — Group {group.groupNumber}</h3>
              <button onClick={() => setShowReturnAllModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-zinc-950 p-3 space-y-1.5">
                <div className="flex justify-between text-zinc-400">
                  <span>Unpaid Skate & Extensions:</span>
                  <span className="text-white">{unpaidRentalTotal} ETB</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Unpaid Group Snacks:</span>
                  <span className="text-white">{group.unpaidTabTotal || 0} ETB</span>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-2 text-base font-bold">
                  <span>Total Due:</span>
                  <span className="text-emerald-400">{totalDue} ETB</span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Payment Method</label>
                <div className="flex gap-2">
                  {(["CASH", "TELEBIRR", "CBE"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setReturnPaymentMethod(m)}
                      className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
                        returnPaymentMethod === m
                          ? "bg-emerald-600 text-white"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={returningAll}
                onClick={handleReturnAll}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                {returningAll ? "Settling..." : `Confirm Return All (${totalDue} ETB)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
