"use client";

import { useEffect, useState } from "react";
import { Input, Label } from "./ui/Input";
import { fmtNgn } from "@/lib/utils";

export function FxRateInput({
  rate,
  onChange,
  saving,
}: {
  rate: number;
  onChange: (newRate: number) => void;
  saving?: boolean;
}) {
  // Local input state — we only push up when the user finishes typing
  const [local, setLocal] = useState<string>(rate ? String(rate) : "");

  useEffect(() => {
    setLocal(rate ? String(rate) : "");
  }, [rate]);

  return (
    <div className="flex items-end gap-3">
      <div>
        <Label htmlFor="fx">NGN per 1 USD (this week)</Label>
        <Input
          id="fx"
          type="number"
          step="0.01"
          min="0"
          placeholder="e.g. 1650"
          className="w-40"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => {
            const n = parseFloat(local);
            if (!isNaN(n) && n !== rate) onChange(n);
          }}
        />
      </div>
      <div className="pb-2 text-xs text-neutral-500">
        {rate > 0 ? <>1 USD = {fmtNgn(rate)} {saving ? "• saving…" : ""}</> : "Enter the rate for this week"}
      </div>
    </div>
  );
}
