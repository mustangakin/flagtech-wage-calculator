"use client";

import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { getWeekStart, shiftWeek, weekLabel } from "@/lib/utils";
import { Button } from "./ui/Button";

export function WeekSelector({
  weekStarting,
  onChange,
}: {
  weekStarting: string;
  onChange: (newWeek: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => onChange(shiftWeek(weekStarting, -1))}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm">
        <CalendarDays className="h-4 w-4 text-neutral-500" />
        <span className="font-medium">{weekLabel(weekStarting)}</span>
      </div>
      <Button variant="secondary" size="sm" onClick={() => onChange(shiftWeek(weekStarting, 1))}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" onClick={() => onChange(getWeekStart())}>
        This week
      </Button>
    </div>
  );
}
