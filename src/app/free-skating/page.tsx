"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Plus,
  Check,
  X,
  Settings,
  BarChart3,
  RefreshCw,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { format12HourTime } from "@/lib/utils";

type DayKey =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

const DAYS: Array<{ key: DayKey; label: string }> = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

interface FreeSkateItem {
  _id: string;
  shoeId: string;
  shoeSize: number;
  skateType: "INLINE" | "QUAD";
  customerName?: string;
  notes?: string;
  dateKey: string;
  status: "ACTIVE" | "RETURNED";
  issuedAt: string;
  returnedAt?: string;
}

interface AvailableShoe {
  _id: string;
  shoeId: string;
  size: number;
  type?: "INLINE" | "QUAD";
  status: string;
}

export default function FreeSkatingPage() {
  const [tab, setTab] = useState<"ACTIVE" | "RETURNED" | "REPORT">("ACTIVE");
  const [sessions, setSessions] = useState<FreeSkateItem[]>([]);
  const [shoes, setShoes] = useState<AvailableShoe[]>([]);
  const [loading, setLoading] = useState(true);

  // Settings / Quota
  const [enabled, setEnabled] = useState(false);
  const [limit, setLimit] = useState(0);
  const [usedToday, setUsedToday] = useState(0);
  const [remainingToday, setRemainingToday] = useState(0);
  const [dayKey, setDayKey] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [schedule, setSchedule] = useState<Record<string, { enabled: boolean; limit: number }>>({});

  // Issue Modal
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [selectedShoeId, setSelectedShoeId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [issueError, setIssueError] = useState("");

  // Owner Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [settingsRes, sessionsRes, shoesRes] = await Promise.all([
        fetch("/api/free-skate/settings"),
        fetch("/api/free-skate?status=ALL"),
        fetch("/api/shoes"),
      ]);
      if (settingsRes.ok) {
        const s = await settingsRes.json();
        setEnabled(Boolean(s.enabled));
        setLimit(Number(s.limit) || 0);
        setUsedToday(Number(s.usedToday) || 0);
        setRemainingToday(Number(s.remainingToday) || 0);
        setDayKey(s.dayKey || "");
        setIsOwner(Boolean(s.isOwner));
        setSchedule(s.schedule || {});
      }
      if (sessionsRes.ok) {
        const data = await sessionsRes.json();
        setSessions(data.sessions || []);
      }
      if (shoesRes.ok) {
        const sh = await shoesRes.json();
        setShoes(sh.shoes || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const canIssue = enabled && remainingToday > 0;
  const availableShoes = shoes.filter((s) => s.status === "AVAILABLE");

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShoeId) {
      setIssueError("Please select a shoe.");
      return;
    }
    setSubmitting(true);
    setIssueError("");
    try {
      const res = await fetch("/api/free-skate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shoeId: selectedShoeId,
          customerName,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setIssueError(data.error || "Failed to issue free skate");
        return;
      }
      setShowIssueModal(false);
      setSelectedShoeId("");
      setCustomerName("");
      setNotes("");
      fetchAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async (id: string) => {
    const res = await fetch(`/api/free-skate/${id}/return`, { method: "POST" });
    if (res.ok) {
      fetchAll();
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/free-skate/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schedule }),
      });
      if (res.ok) {
        setShowSettingsModal(false);
        fetchAll();
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const activeList = sessions.filter((s) => s.status === "ACTIVE");
  const returnedList = sessions.filter((s) => s.status === "RETURNED");

  // Group by dateKey for Report tab
  const reportByDate = sessions.reduce<Record<string, number>>((acc, s) => {
    acc[s.dateKey] = (acc[s.dateKey] || 0) + 1;
    return acc;
  }, {});
  const reportRows = Object.entries(reportByDate).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#29221E]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#29221E] flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-[#D96827]" />
              <span>Free Skating</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#6E6055]">
              Daily complimentary skating quota & shoe tracking (no timer)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchAll}
              className="rounded-xl border border-[#E9D9C5] bg-white px-3 py-2 text-xs font-bold text-[#29221E] hover:bg-[#FAF6F0] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            {isOwner && (
              <button
                onClick={() => setShowSettingsModal(true)}
                className="rounded-xl border border-[#E9D9C5] bg-white px-3 py-2 text-xs font-bold text-[#29221E] hover:bg-[#FAF6F0] flex items-center gap-1.5 cursor-pointer"
              >
                <Settings className="h-4 w-4 text-[#0369A1]" />
                <span>Owner Settings</span>
              </button>
            )}

            <button
              disabled={!canIssue}
              onClick={() => {
                setIssueError("");
                setShowIssueModal(true);
              }}
              className="rounded-xl bg-[#D96827] hover:bg-[#C2571A] disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {canIssue ? <Plus className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              <span>Issue Free Skate</span>
            </button>
          </div>
        </div>

        {/* Daily Quota Banner */}
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            !enabled
              ? "bg-red-50 border-red-200 text-red-800"
              : remainingToday === 0
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-white border-[#E9D9C5] text-[#29221E]"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold uppercase ${
                !enabled
                  ? "bg-red-600 text-white"
                  : remainingToday === 0
                  ? "bg-amber-600 text-white"
                  : "bg-emerald-600 text-white"
              }`}
            >
              {!enabled ? "OFF Today" : remainingToday === 0 ? "Limit Reached" : "Available"}
            </div>
            <div className="text-sm font-semibold capitalize">
              {dayKey || "Today"}:{" "}
              {!enabled
                ? "Free skating is turned OFF for today."
                : remainingToday === 0
                ? `All ${limit} free skates have been used today.`
                : `${remainingToday} of ${limit} free skates remaining today (${usedToday} used).`}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-[#E9D9C5] pb-2">
          {(
            [
              { id: "ACTIVE", label: `Active (${activeList.length})` },
              { id: "RETURNED", label: `Returned (${returnedList.length})` },
              { id: "REPORT", label: "Report" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-[#D96827] text-white"
                  : "bg-white border border-[#E9D9C5] text-[#6E6055] hover:text-[#29221E]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Active / Returned List */}
        {tab !== "REPORT" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {(tab === "ACTIVE" ? activeList : returnedList).length === 0 ? (
              <div className="col-span-full rounded-2xl border border-[#E9D9C5] bg-white p-8 text-center text-sm text-[#6E6055]">
                No {tab === "ACTIVE" ? "active" : "returned"} free skate shoes.
              </div>
            ) : (
              (tab === "ACTIVE" ? activeList : returnedList).map((item) => (
                <div
                  key={item._id}
                  className="rounded-2xl border border-[#E9D9C5] bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-black font-mono">{item.shoeId}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          item.status === "ACTIVE"
                            ? "bg-[#FFF4E5] text-[#D96827]"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#6E6055]">
                      Size #{item.shoeSize} • {item.skateType}
                    </div>
                    <div className="mt-2 text-xs font-semibold text-[#29221E]">
                      {item.customerName || "Free Skater"}
                    </div>
                    {item.notes && (
                      <div className="mt-1 text-xs text-[#6E6055]">{item.notes}</div>
                    )}
                    <div className="mt-2 text-[11px] text-[#8B8179]">
                      Issued: {format12HourTime(item.issuedAt)}
                      {item.returnedAt && ` • Returned: ${format12HourTime(item.returnedAt)}`}
                    </div>
                  </div>

                  {item.status === "ACTIVE" && (
                    <button
                      onClick={() => handleReturn(item._id)}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                      <span>Return Shoe</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        ) : (
          /* Report Tab */
          <div className="rounded-2xl border border-[#E9D9C5] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-base">
                <BarChart3 className="h-5 w-5 text-[#D96827]" />
                <span>Free Skating Report</span>
              </div>
              <span className="text-xs font-bold text-[#6E6055]">
                Total Recorded: {sessions.length}
              </span>
            </div>

            {reportRows.length === 0 ? (
              <p className="text-sm text-[#6E6055]">No free skating records yet.</p>
            ) : (
              <div className="divide-y divide-[#E9D9C5]">
                {reportRows.map(([date, count]) => (
                  <div key={date} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-mono font-semibold">{date}</span>
                    <span className="rounded-lg bg-[#FFF4E5] px-3 py-1 text-xs font-bold text-[#D96827]">
                      {count} Free Skate{count > 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Issue Free Skate Modal */}
        {showIssueModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl border border-[#E9D9C5] bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
                <h3 className="font-bold text-base">Issue Free Skate</h3>
                <button onClick={() => setShowIssueModal(false)}>
                  <X className="h-4 w-4 text-[#6E6055]" />
                </button>
              </div>
              <form onSubmit={handleIssue} className="mt-4 space-y-3 text-sm">
                {issueError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                    {issueError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#6E6055]">
                    Select Available Shoe
                  </label>
                  <select
                    value={selectedShoeId}
                    onChange={(e) => setSelectedShoeId(e.target.value)}
                    className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                  >
                    <option value="">Choose shoe...</option>
                    {availableShoes.map((s) => (
                      <option key={s._id} value={s.shoeId}>
                        {s.shoeId} (Size #{s.size})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#6E6055]">
                    Skater Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Free Skater"
                    className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#6E6055]">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Reason / guest..."
                    className="w-full rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2 text-sm text-[#29221E]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !selectedShoeId}
                  className="w-full rounded-xl bg-[#D96827] hover:bg-[#C2571A] py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {submitting ? "Issuing..." : "Confirm Free Skate"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Owner Settings Modal */}
        {showSettingsModal && isOwner && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg rounded-2xl border border-[#E9D9C5] bg-white p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C5]">
                <h3 className="font-bold text-base">Owner Free Skating Schedule</h3>
                <button onClick={() => setShowSettingsModal(false)}>
                  <X className="h-4 w-4 text-[#6E6055]" />
                </button>
              </div>
              <div className="mt-4 space-y-2.5 text-sm">
                {DAYS.map(({ key, label }) => {
                  const cfg = schedule[key] || { enabled: false, limit: 0 };
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between rounded-xl border border-[#E9D9C5] bg-[#FAF6F0] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            setSchedule((prev) => ({
                              ...prev,
                              [key]: { ...cfg, enabled: e.target.checked },
                            }))
                          }
                        />
                        <span className="font-bold">{label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#6E6055]">Limit:</span>
                        <input
                          type="number"
                          min={0}
                          disabled={!cfg.enabled}
                          value={cfg.limit}
                          onChange={(e) =>
                            setSchedule((prev) => ({
                              ...prev,
                              [key]: { ...cfg, limit: Math.max(0, Number(e.target.value) || 0) },
                            }))
                          }
                          className="w-20 rounded-lg border border-[#E9D9C5] bg-white px-2 py-1 text-sm font-bold text-center disabled:opacity-40"
                        />
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleSaveSettings}
                  className="w-full rounded-xl bg-[#0369A1] hover:bg-[#0284C7] py-2.5 text-sm font-bold text-white mt-2"
                >
                  {savingSettings ? "Saving..." : "Save Schedule"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
