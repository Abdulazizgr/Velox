"use client";

import React, { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Plus,
  Minus,
  Check,
  CheckCircle2,
  X,
  Pencil,
  Ban,
  Repeat,
  User,
} from "lucide-react";
import { format12HourTime } from "@/lib/utils";

export interface GroupSessionItem {
  _id: string;
  shoeId: string;
  shoeSize: number;
  hasOwnSkates?: boolean;
  baseDurationMinutes: number;
  startedAt: string;
  expectedEndTime: string;
  extensionPrice?: number;
  totalRentalFee: number;
  status: "ACTIVE" | "COMPLETED" | "CANCELLED" | "RETURNED_UNPAID";
  paymentStatus: "PAID" | "UNPAID";
  isShoeReturned?: boolean;
  shoeSwaps?: Array<{ oldShoeId: string; newShoeId: string; swappedAt?: string }>;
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
  groupSales?: Array<{ items?: Array<{ quantity: number }>; paymentStatus?: string }>;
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
  onEditSession: (session: GroupSessionItem) => void;
  onSwapShoe: (session: GroupSessionItem) => void;
  onCancelSession: (session: GroupSessionItem) => void;
}

function formatRemaining(expectedEndTime: string, nowMs: number) {
  const diffMs = new Date(expectedEndTime).getTime() - nowMs;
  const totalSec = Math.floor(Math.abs(diffMs) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const formatted = `${String(mins).padStart(2, "0")} : ${String(secs).padStart(2, "0")}`;
  return {
    isOverdue: diffMs < 0,
    diffMs,
    mins,
    formatted,
  };
}

export default function GroupRentalCard({
  group,
  availableShoes,
  onRefresh,
  onReturnSingleShoe,
  onAddGroupSnack,
  onEditSession,
  onSwapShoe,
  onCancelSession,
}: GroupRentalCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [showExtendModal, setShowExtendModal] = useState(false);
  const [extendTarget, setExtendTarget] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [extendMinutes, setExtendMinutes] = useState<-60 | -30 | 30 | 60>(30);
  const [extending, setExtending] = useState(false);

  const [showAddShoeModal, setShowAddShoeModal] = useState(false);
  const [lateShoeId, setLateShoeId] = useState("");
  const [lateDuration, setLateDuration] = useState<30 | 60>(60);
  const [addingShoe, setAddingShoe] = useState(false);

  const [showReturnAllModal, setShowReturnAllModal] = useState(false);
  const [returnPaymentMethod, setReturnPaymentMethod] = useState<"CASH" | "TELEBIRR" | "CBE">("CASH");
  const [returnCustomAmount, setReturnCustomAmount] = useState("");
  const [returningAll, setReturningAll] = useState(false);

  const [showGroupEditModal, setShowGroupEditModal] = useState(false);
  const [editGroupName, setEditGroupName] = useState(group.customerName || "");
  const [editGroupPhone, setEditGroupPhone] = useState(group.customerPhone || "");
  const [editGroupPaymentStatus, setEditGroupPaymentStatus] = useState<"PAID" | "UNPAID">(
    group.paymentStatus || "UNPAID"
  );
  const [editGroupPaymentMethod, setEditGroupPaymentMethod] = useState<"CASH" | "TELEBIRR" | "CBE">(
    "CASH"
  );
  const [savingGroupEdit, setSavingGroupEdit] = useState(false);
  const [editMode, setEditMode] = useState<"ALL" | "PER_SHOE">("ALL");
  const [editSelectedSessionId, setEditSelectedSessionId] = useState("");

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelMode, setCancelMode] = useState<"ALL" | "SELECTED">("ALL");
  const [cancelSessionIds, setCancelSessionIds] = useState<string[]>([]);
  const [cancelling, setCancelling] = useState(false);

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

  const totalRentalFee = group.sessions
    .filter((s) => s.status !== "CANCELLED")
    .reduce((sum, s) => sum + (s.totalRentalFee || 0), 0);

  const totalExtensionPrice = group.sessions
    .filter((s) => s.status !== "CANCELLED")
    .reduce((sum, s) => sum + (s.extensionPrice || 0), 0);

  const unpaidRentalTotal = group.sessions
    .filter((s) => s.paymentStatus === "UNPAID" && s.status !== "CANCELLED")
    .reduce((sum, s) => sum + (s.totalRentalFee || 0), 0);
  const totalDue = unpaidRentalTotal + (group.unpaidTabTotal || 0);
  const totalSnackUnits = (group.groupSales || [])
    .filter((s) => s.paymentStatus === "UNPAID")
    .reduce(
      (sum, s) =>
        sum + (s.items || []).reduce((itemSum, i) => itemSum + (i.quantity || 0), 0),
      0
    );

  // Progress bar percentage for earliest session
  let progressPct = 100;
  if (earliestSession) {
    const startMs = new Date(earliestSession.startedAt).getTime();
    const endMs = new Date(earliestSession.expectedEndTime).getTime();
    const total = Math.max(1, endMs - startMs);
    progressPct = Math.max(0, Math.min(100, ((endMs - nowMs) / total) * 100));
  }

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

  const handleReturnAll = async (paymentStatus: "PAID" | "UNPAID" = "PAID") => {
    setReturningAll(true);
    try {
      const res = await fetch(`/api/rentals/group/${group._id}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: returnPaymentMethod,
          paymentStatus,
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

  const handleSaveGroupEdit = async () => {
    setSavingGroupEdit(true);
    try {
      const res = await fetch(`/api/rentals/group/${group._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: editGroupName,
          customerPhone: editGroupPhone,
          paymentStatus: editGroupPaymentStatus,
          paymentMethod: editGroupPaymentStatus === "PAID" ? editGroupPaymentMethod : undefined,
        }),
      });
      if (res.ok) {
        setShowGroupEditModal(false);
        onRefresh();
      }
    } finally {
      setSavingGroupEdit(false);
    }
  };

  const readyShoes = availableShoes.filter((s) => s.status === "AVAILABLE");

  return (
    <div className="bg-white rounded-2xl border-2 border-[#0369A1] p-4 shadow-sm text-[#29221E] flex flex-col justify-between">
      {/* Top Row: Group Number + Due Pill + Edit/Cancel */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xl font-black tracking-tight text-[#29221E]">
            GROUP {group.groupNumber}
          </span>
          <div className="flex items-center gap-1.5">
            {earliestTimer && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                  earliestTimer.isOverdue
                    ? "bg-red-50 text-red-600 border-red-200"
                    : "bg-[#FFF4E5] text-[#D96827] border-[#F3D5B5]"
                }`}
              >
                {earliestTimer.isOverdue
                  ? `Overdue (${earliestTimer.mins}m)`
                  : `Due in (${earliestTimer.mins}m)`}
              </span>
            )}
            {earliestSession && (
              <>
                <button
                  type="button"
                  title="Edit Group"
                  onClick={() => {
                    setEditMode("ALL");
                    setEditSelectedSessionId(activeSessions[0]?._id || "");
                    setEditGroupName(group.customerName || "");
                    setEditGroupPhone(group.customerPhone || "");
                    setEditGroupPaymentStatus(group.paymentStatus || "UNPAID");
                    setShowGroupEditModal(true);
                  }}
                  className="rounded-lg border border-[#E9D9C5] p-1.5 text-[#6E6055] hover:bg-[#FAF6F0] hover:text-[#29221E]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Cancel Group"
                  onClick={() => {
                    setCancelMode("ALL");
                    setCancelSessionIds(activeSessions.map((s) => s._id));
                    setShowCancelModal(true);
                  }}
                  className="rounded-lg border border-[#E9D9C5] p-1.5 text-[#6E6055] hover:bg-red-50 hover:text-red-600"
                >
                  <Ban className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Badges & Customer Row */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-[#E0F2FE] px-2 py-0.5 text-xs font-bold text-[#0369A1] border border-[#BAE6FD]">
              {activeSessions.length} / {group.sessions.length} Shoes
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6E6055]">
              <User className="h-3.5 w-3.5" />
              {group.customerName || `Group ${group.groupNumber}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FAF6F0] border border-[#E9D9C5] px-2 py-1 text-xs font-bold text-[#29221E] hover:bg-[#F2E9DC]"
          >
            <span>{expanded ? "Hide" : "Shoes"}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Big Centered Timer Box (matches normal skate card) */}
        {earliestTimer && (
          <div className="mt-3 rounded-2xl bg-[#FAF6F0] border border-[#E9D9C5] p-4 text-center">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#6E6055]">
              {earliestTimer.isOverdue ? "OVERDUE" : "LEFT"}
            </div>
            <div
              className={`mt-1 font-mono text-4xl font-black tracking-tight ${
                earliestTimer.isOverdue
                  ? "text-red-600"
                  : earliestTimer.mins <= 5
                  ? "text-amber-600"
                  : "text-[#D96827]"
              }`}
            >
              {earliestTimer.formatted}
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E9D9C5]">
              <div
                className={`h-full rounded-full transition-all ${
                  earliestTimer.isOverdue
                    ? "bg-red-500"
                    : earliestTimer.mins <= 5
                    ? "bg-amber-500"
                    : "bg-[#D96827]"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 text-xs font-medium text-[#6E6055]">
              Time: {format12HourTime(earliestSession.startedAt)} • Due in:{" "}
              {format12HourTime(earliestSession.expectedEndTime)}
            </div>
            {!allSameTime && earliestSession && (
              <div className="mt-0.5 text-[11px] font-semibold text-[#D96827]">
                Earliest: {earliestSession.shoeId}
              </div>
            )}
          </div>
        )}

        {/* Shoe Swap History */}
        {group.sessions.some((s) => s.shoeSwaps && s.shoeSwaps.length > 0) && (
          <div className="mt-2 space-y-1">
            {group.sessions.flatMap((s) =>
              (s.shoeSwaps || []).map((sw, idx) => (
                <div
                  key={`${s._id}-swap-${idx}`}
                  className="text-[11px] font-medium text-[#6E6055] bg-[#FAF6F0] border border-[#E9D9C5] rounded-lg px-2.5 py-1"
                >
                  🔄 Swapped <span className="font-mono font-bold">{sw.oldShoeId}</span> →{" "}
                  <span className="font-mono font-bold text-[#29221E]">{sw.newShoeId}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Expanded Shoe List */}
        {expanded && (
          <div className="mt-3 space-y-1.5 border-t border-[#E9D9C5] pt-3">
            {group.sessions.map((s) => {
              const timer = formatRemaining(s.expectedEndTime, nowMs);
              const isReturned = s.status !== "ACTIVE";
              return (
                <div
                  key={s._id}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm border ${
                    isReturned
                      ? "bg-[#FAF6F0] border-[#E9D9C5] text-[#8C7E72]"
                      : "bg-white border-[#E9D9C5] text-[#29221E]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`font-mono font-bold whitespace-nowrap ${
                        !isReturned && timer.isOverdue ? "text-red-600" : ""
                      }`}
                    >
                      {s.shoeId}
                    </span>
                    {s.shoeSize > 0 && (
                      <span className="text-xs text-[#6E6055] whitespace-nowrap">#{s.shoeSize}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isReturned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Returned
                      </span>
                    ) : (
                      <>
                        <span
                          className={`font-mono font-bold mr-1 whitespace-nowrap ${
                            timer.isOverdue
                              ? "text-red-600"
                              : timer.mins <= 5
                              ? "text-amber-600"
                              : "text-[#D96827]"
                          }`}
                        >
                          {timer.formatted}
                        </span>
                        {!s.hasOwnSkates && (
                          <button
                            type="button"
                            title="Change Shoe"
                            onClick={() => onSwapShoe(s)}
                            className="rounded-lg bg-[#FAF6F0] p-1.5 text-[#6E6055] hover:text-[#29221E]"
                          >
                            <Repeat className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReturnSingleShoe(s)}
                          className="rounded-lg bg-[#D96827] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#C2571A]"
                        >
                          Return
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setShowAddShoeModal(true)}
              className="w-full rounded-xl border border-dashed border-[#0369A1] py-1.5 text-xs font-bold text-[#0369A1] hover:bg-[#E0F2FE]/50"
            >
              + Add Late Shoe
            </button>
          </div>
        )}
      </div>

      {/* Fee Row & Bottom Action Buttons (matches normal skate card) */}
      <div className="mt-3 pt-3 border-t border-[#E9D9C5]">
        {group.unpaidTabTotal > 0 && (
          <div className="mb-2.5 flex items-center justify-between rounded-xl bg-[#FFF4E5] border border-[#F3D5B5] px-3 py-1.5 text-xs font-bold text-[#D96827]">
            <span>🍿 Snacks Tab ({totalSnackUnits} units)</span>
            <span>+ETB {group.unpaidTabTotal}</span>
          </div>
        )}
        <div className="flex items-center justify-between text-xs mb-3">
          <span className="text-[#6E6055] font-medium">
            Rental Fee: <strong className="text-[#29221E]">ETB {totalRentalFee}</strong>
            {totalExtensionPrice > 0 && (
              <span className="ml-1 text-[11px] text-[#D96827] font-semibold">
                (+ETB {totalExtensionPrice} ext.)
              </span>
            )}
            {group.unpaidTabTotal > 0 && (
              <span className="ml-1.5 text-[#D96827] font-bold">
                + {group.unpaidTabTotal} Snacks
              </span>
            )}
          </span>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              totalDue === 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-[#FFF4E5] text-[#D96827]"
            }`}
          >
            {totalDue === 0 ? "PAID" : "UNPAID"}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => onAddGroupSnack(group)}
            className="flex items-center justify-center gap-1 rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] py-2 text-xs font-bold text-[#29221E] hover:bg-[#F2E9DC] cursor-pointer"
          >
            <Coffee className="h-3.5 w-3.5 text-[#D96827]" />
            <span>Snack</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedSessionIds(activeSessions.map((s) => s._id));
              setShowExtendModal(true);
            }}
            className="flex items-center justify-center gap-1 rounded-xl bg-[#FFF4E5] py-2 text-xs font-bold text-[#D96827] hover:bg-[#FFE8CC] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <Minus className="h-3 w-3" />
            <span>Time</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddShoeModal(true)}
            className="flex items-center justify-center gap-1 rounded-xl bg-[#E0F2FE] py-2 text-xs font-bold text-[#0369A1] hover:bg-[#BAE6FD] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Shoe</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReturnAllModal(true)}
            className="flex items-center justify-center gap-1 rounded-xl bg-[#D96827] py-2 text-xs font-bold text-white hover:bg-[#C2571A] cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Return</span>
          </button>
        </div>
      </div>

      {/* Extend Modal */}
      {showExtendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 text-[#29221E] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
              <h3 className="font-bold">Adjust Time — Group {group.groupNumber}</h3>
              <button onClick={() => setShowExtendModal(false)}>
                <X className="h-4 w-4 text-[#6E6055]" />
              </button>
            </div>
            <div className="mt-3 space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setExtendTarget("ALL")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    extendTarget === "ALL"
                      ? "bg-[#0369A1] text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  All Active ({activeSessions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExtendTarget("SELECTED")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    extendTarget === "SELECTED"
                      ? "bg-[#0369A1] text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  Select Shoes
                </button>
              </div>

              {extendTarget === "SELECTED" && (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#E9D9C5] p-2">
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
                      <span className="font-medium">{s.shoeId}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                {([-60, -30, 30, 60] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExtendMinutes(m)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      extendMinutes === m
                        ? m < 0
                          ? "border-red-500 bg-red-50 text-red-600"
                          : "border-[#0369A1] bg-[#E0F2FE] text-[#0369A1]"
                        : "border-[#E9D9C5] bg-[#FAF6F0] text-[#6E6055]"
                    }`}
                  >
                    {m > 0 ? `+${m}m` : `${m}m`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={extending}
                onClick={handleExtend}
                className="w-full rounded-xl bg-[#D96827] py-2.5 text-sm font-bold text-white hover:bg-[#C2571A]"
              >
                {extending ? "Updating..." : "Confirm Time"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Late Shoe Modal */}
      {showAddShoeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 text-[#29221E] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
              <h3 className="font-bold">Add Late Shoe — Group {group.groupNumber}</h3>
              <button onClick={() => setShowAddShoeModal(false)}>
                <X className="h-4 w-4 text-[#6E6055]" />
              </button>
            </div>
            <div className="mt-3 space-y-3">
              <select
                value={lateShoeId}
                onChange={(e) => setLateShoeId(e.target.value)}
                className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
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
                    className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
                      lateDuration === m
                        ? "border-[#D96827] bg-[#FFF4E5] text-[#D96827]"
                        : "border-[#E9D9C5] bg-[#FAF6F0] text-[#6E6055]"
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
                className="w-full rounded-xl bg-[#D96827] py-2.5 text-sm font-bold text-white hover:bg-[#C2571A] disabled:opacity-50"
              >
                {addingShoe ? "Adding..." : "Add Shoe to Group"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return All Settlement Modal (matches Return Skates & Settle) */}
      {showReturnAllModal && (() => {
        const effectiveRental =
          returnCustomAmount !== "" && !Number.isNaN(Number(returnCustomAmount))
            ? Number(returnCustomAmount)
            : unpaidRentalTotal;
        const effectiveTotal = effectiveRental + (group.unpaidTabTotal || 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 text-[#29221E] shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <h3 className="font-bold text-base">Return Skates & Settle</h3>
                </div>
                <button onClick={() => setShowReturnAllModal(false)}>
                  <X className="h-4 w-4 text-[#6E6055]" />
                </button>
              </div>
              <div className="mt-3 space-y-3 text-xs sm:text-sm">
                <div className="rounded-xl bg-[#FAF6F0] border border-[#E9D9C5] p-3.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#6E6055]">Group:</span>
                    <span className="font-bold">
                      Group {group.groupNumber} ({activeSessions.length} Shoes)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6055]">Name:</span>
                    <span className="font-semibold">
                      {group.customerName || `Group ${group.groupNumber}`}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-[#E9D9C5]">
                    <span className="text-[#6E6055]">Rental Fee:</span>
                    <span className="font-bold">ETB {unpaidRentalTotal}</span>
                  </div>
                  {group.unpaidTabTotal > 0 && (
                    <div className="flex justify-between text-[#D96827]">
                      <span>Shop Bill:</span>
                      <span className="font-bold">+ETB {group.unpaidTabTotal}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#E9D9C5] pt-2 text-base font-extrabold">
                    <span>Total To Collect:</span>
                    <span className="text-[#D96827]">ETB {effectiveTotal}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#FFF4E5] border border-[#F3D5B5] p-3">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#D96827] mb-1">
                    Custom Price
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={returnCustomAmount}
                      onChange={(e) => setReturnCustomAmount(e.target.value)}
                      placeholder={String(unpaidRentalTotal)}
                      className="w-full rounded-lg border border-[#E9D9C5] bg-white px-3 py-1.5 text-sm font-bold text-[#29221E]"
                    />
                    <span className="text-xs font-bold text-[#6E6055]">ETB</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6E6055]">
                    Payment Method (ETB {effectiveTotal})
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["CASH", "TELEBIRR", "CBE"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReturnPaymentMethod(m)}
                        className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                          returnPaymentMethod === m
                            ? "bg-[#D96827] border-[#D96827] text-white"
                            : "bg-white border-[#E9D9C5] text-[#29221E]"
                        }`}
                      >
                        {m === "CASH" ? "Cash" : m === "TELEBIRR" ? "Telebirr" : "CBE"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowReturnAllModal(false)}
                    className="px-3 py-2.5 text-xs font-bold text-[#6E6055] hover:text-[#29221E]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={returningAll}
                    onClick={() => handleReturnAll("UNPAID")}
                    className="flex-1 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 py-2.5 px-2 text-[11px] font-bold text-[#92400E] hover:bg-[#FDE68A]"
                  >
                    Return Shoe Only (Unpaid / In House)
                  </button>
                  <button
                    type="button"
                    disabled={returningAll}
                    onClick={() => handleReturnAll("PAID")}
                    className="flex-1 rounded-xl bg-emerald-600 py-2.5 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    {returningAll ? "Settling..." : "Settle & Return Now"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* General Group Edit Modal */}
      {showGroupEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 text-[#29221E] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
              <h3 className="font-bold">Edit Group {group.groupNumber}</h3>
              <button onClick={() => setShowGroupEditModal(false)}>
                <X className="h-4 w-4 text-[#6E6055]" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-sm">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditMode("ALL")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    editMode === "ALL"
                      ? "bg-[#0369A1] text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  All Group
                </button>
                <button
                  type="button"
                  onClick={() => setEditMode("PER_SHOE")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    editMode === "PER_SHOE"
                      ? "bg-[#0369A1] text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  Per Shoe
                </button>
              </div>

              {editMode === "PER_SHOE" ? (
                <div className="space-y-3">
                  <select
                    value={editSelectedSessionId}
                    onChange={(e) => setEditSelectedSessionId(e.target.value)}
                    className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                  >
                    {activeSessions.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.shoeId} {s.shoeSize > 0 ? `(Sz ${s.shoeSize})` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!editSelectedSessionId}
                    onClick={() => {
                      const target = activeSessions.find((s) => s._id === editSelectedSessionId);
                      if (target) {
                        setShowGroupEditModal(false);
                        onEditSession(target);
                      }
                    }}
                    className="w-full rounded-xl bg-[#D96827] py-2.5 text-sm font-bold text-white hover:bg-[#C2571A]"
                  >
                    Edit Selected Shoe
                  </button>
                </div>
              ) : (
                <>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E6055]">
                  Customer / Family Name (Optional)
                </label>
                <input
                  type="text"
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  placeholder={`Group ${group.groupNumber}`}
                  className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E6055]">
                  Phone Number (Optional)
                </label>
                <input
                  type="text"
                  value={editGroupPhone}
                  onChange={(e) => setEditGroupPhone(e.target.value)}
                  placeholder="09..."
                  className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E6055]">
                  Payment Status
                </label>
                <div className="flex gap-2">
                  {(["UNPAID", "PAID"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditGroupPaymentStatus(st)}
                      className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                        editGroupPaymentStatus === st
                          ? "bg-[#0369A1] text-white"
                          : "bg-[#F8F1E7] text-[#6E6055]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              {editGroupPaymentStatus === "PAID" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6E6055]">
                    Payment Channel
                  </label>
                  <div className="flex gap-2">
                    {(["CASH", "TELEBIRR", "CBE"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEditGroupPaymentMethod(m)}
                        className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                          editGroupPaymentMethod === m
                            ? "bg-emerald-600 text-white"
                            : "bg-[#F8F1E7] text-[#6E6055]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="button"
                disabled={savingGroupEdit}
                onClick={handleSaveGroupEdit}
                className="w-full rounded-xl bg-[#D96827] py-2.5 text-sm font-bold text-white hover:bg-[#C2571A]"
              >
                {savingGroupEdit ? "Saving..." : "Save Group Changes"}
              </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cancel Group / Select Shoes Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 text-[#29221E] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
              <h3 className="font-bold">Cancel — Group {group.groupNumber}</h3>
              <button onClick={() => setShowCancelModal(false)}>
                <X className="h-4 w-4 text-[#6E6055]" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-sm">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCancelMode("ALL")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    cancelMode === "ALL"
                      ? "bg-red-600 text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  Cancel All ({activeSessions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCancelMode("SELECTED")}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold ${
                    cancelMode === "SELECTED"
                      ? "bg-red-600 text-white"
                      : "bg-[#F8F1E7] text-[#6E6055]"
                  }`}
                >
                  Select Shoes
                </button>
              </div>

              {cancelMode === "SELECTED" && (
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[#E9D9C5] p-2">
                  {activeSessions.map((s) => (
                    <label key={s._id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={cancelSessionIds.includes(s._id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setCancelSessionIds((prev) => [...prev, s._id]);
                          } else {
                            setCancelSessionIds((prev) => prev.filter((id) => id !== s._id));
                          }
                        }}
                      />
                      <span className="font-mono font-bold">{s.shoeId}</span>
                    </label>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={cancelling || (cancelMode === "SELECTED" && cancelSessionIds.length === 0)}
                onClick={async () => {
                  setCancelling(true);
                  try {
                    const res = await fetch(`/api/rentals/group/${group._id}/cancel`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(
                        cancelMode === "SELECTED" ? { sessionIds: cancelSessionIds } : {}
                      ),
                    });
                    if (res.ok) {
                      setShowCancelModal(false);
                      onRefresh();
                    }
                  } finally {
                    setCancelling(false);
                  }
                }}
                className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {cancelling
                  ? "Cancelling..."
                  : cancelMode === "ALL"
                  ? "Confirm Cancel All"
                  : `Cancel Selected (${cancelSessionIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
