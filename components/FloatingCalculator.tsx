"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical, X } from "lucide-react";
import { fmtNgn, fmtUsd } from "@/lib/utils";

export function FloatingCalculator({ role }: { role?: string }) {
  const [open, setOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });

  const [hours, setHours] = useState("");
  const [workerRate, setWorkerRate] = useState("");
  const [clientRate, setClientRate] = useState("");
  const [fxRate, setFxRate] = useState("");

  useEffect(() => {
    if (pos === null && typeof window !== "undefined") {
      setPos({ x: Math.max(16, window.innerWidth - 360), y: 80 });
    }

    function panelWidth() {
      return Math.min(320, window.innerWidth - 32);
    }

    function onMouseMove(e: MouseEvent) {
      if (!dragging.current) return;
      setPos({
        x: Math.max(0, Math.min(e.clientX - dragOffset.current.x, window.innerWidth - panelWidth())),
        y: Math.max(0, e.clientY - dragOffset.current.y),
      });
    }
    function onMouseUp() {
      dragging.current = false;
      setIsDragging(false);
    }
    function onTouchMove(e: TouchEvent) {
      if (!dragging.current) return;
      e.preventDefault();
      const touch = e.touches[0];
      setPos({
        x: Math.max(0, Math.min(touch.clientX - dragOffset.current.x, window.innerWidth - panelWidth())),
        y: Math.max(0, touch.clientY - dragOffset.current.y),
      });
    }
    function onTouchEnd() {
      dragging.current = false;
      setIsDragging(false);
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  function onHeaderMouseDown(e: React.MouseEvent) {
    if (!pos) return;
    e.preventDefault();
    dragging.current = true;
    setIsDragging(true);
    dragOffset.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
  }

  function onHeaderTouchStart(e: React.TouchEvent) {
    if (!pos) return;
    e.preventDefault();
    const touch = e.touches[0];
    dragging.current = true;
    setIsDragging(true);
    dragOffset.current = { x: touch.clientX - pos.x, y: touch.clientY - pos.y };
  }

  if (!role || role === "worker_admin" || role === "worker") return null;

  const h = parseFloat(hours) || 0;
  const wRate = parseFloat(workerRate) || 0;
  const cRate = parseFloat(clientRate) || 0;
  const fx = parseFloat(fxRate) || 0;

  const wageNgn = h * wRate;
  const wageUsd = fx > 0 ? wageNgn / fx : 0;
  const revenueUsd = h * cRate;
  const marginUsd = revenueUsd - wageUsd;
  const marginPct = revenueUsd > 0 ? (marginUsd / revenueUsd) * 100 : null;

  const hasValues = h > 0 || wRate > 0 || cRate > 0 || fx > 0;

  return (
    <>
      {/* FAB trigger */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 rounded-full bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-brand-700 transition-colors"
        >
          <img src="/flagiq-logo.png" className="h-4 w-4 object-contain" alt="" />
          Wage Calc
        </button>
      )}

      {/* Floating panel */}
      {open && pos && (
        <div
          style={{ left: pos.x, top: pos.y }}
          className="fixed z-50 w-[calc(100vw-32px)] max-w-80 rounded-xl border border-neutral-200 bg-white shadow-2xl select-none"
        >
          {/* Drag handle / header */}
          <div
            onMouseDown={onHeaderMouseDown}
            onTouchStart={onHeaderTouchStart}
            className={`flex items-center justify-between rounded-t-xl bg-brand-600 px-3 py-2.5 ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div className="flex items-center gap-2 text-white">
              <GripVertical className="h-4 w-4 opacity-70" />
              <span className="text-sm font-semibold">Wage Calculator</span>
            </div>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-white/80 hover:text-white hover:bg-white/20 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[calc(100vh-120px)] overflow-y-auto p-4 space-y-4">
            {/* Inputs */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Inputs
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-xs text-neutral-600">Hours</span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm tabular-nums placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-neutral-600">Worker Rate (₦/hr)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={workerRate}
                    onChange={(e) => setWorkerRate(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm tabular-nums placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-neutral-600">Client Rate ($/hr)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={clientRate}
                    onChange={(e) => setClientRate(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm tabular-nums placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-neutral-600">FX Rate (₦/$)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={fxRate}
                    onChange={(e) => setFxRate(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm tabular-nums placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  />
                </label>
              </div>
            </div>

            {/* Results */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Results
              </p>
              <div className="rounded-lg border border-neutral-100 bg-neutral-50 divide-y divide-neutral-100">
                <ResultRow
                  label="Hours"
                  value={hasValues ? `${h}h` : "—"}
                />
                <ResultRow
                  label="Wage (NGN)"
                  value={wRate > 0 && h > 0 ? fmtNgn(wageNgn) : "—"}
                  accent="brand"
                />
                <ResultRow
                  label="Wage (USD)"
                  value={wRate > 0 && h > 0 && fx > 0 ? fmtUsd(wageUsd) : "—"}
                  accent="brand"
                />
                <ResultRow
                  label="Revenue (USD)"
                  value={cRate > 0 && h > 0 ? fmtUsd(revenueUsd) : "—"}
                  accent="green"
                />
                <ResultRow
                  label="Margin (USD)"
                  value={cRate > 0 && wRate > 0 && h > 0 ? fmtUsd(marginUsd) : "—"}
                  accent={marginUsd >= 0 ? "green" : "red"}
                />
                <ResultRow
                  label="Margin (%)"
                  value={
                    marginPct !== null && cRate > 0 && wRate > 0 && h > 0
                      ? `${marginPct.toFixed(1)}%`
                      : "—"
                  }
                  accent={marginUsd >= 0 ? "green" : "red"}
                />
              </div>
            </div>

            {/* Clear */}
            <button
              onClick={() => {
                setHours("");
                setWorkerRate("");
                setClientRate("");
                setFxRate("");
              }}
              className="w-full rounded-lg border border-neutral-200 bg-white py-1.5 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function ResultRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "brand" | "green" | "red";
}) {
  const valueClass =
    accent === "brand"
      ? "text-brand-600 font-semibold"
      : accent === "green"
      ? "text-emerald-700 font-semibold"
      : accent === "red"
      ? "text-red-600 font-semibold"
      : "text-neutral-700";

  return (
    <div className="flex items-center justify-between px-3 py-2">
      <span className="text-xs text-neutral-500">{label}</span>
      <span className={`text-sm tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}
