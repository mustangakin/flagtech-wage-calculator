"use client";

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-neutral-200 bg-white shadow-sm",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: string;
  sublabel?: string;
  accent?: "default" | "brand" | "green" | "red";
}) {
  const accentClass: Record<NonNullable<typeof accent>, string> = {
    default: "text-neutral-900",
    brand: "text-brand-600",
    green: "text-emerald-600",
    red: "text-red-600",
  };
  return (
    <Card className="p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-neutral-500">
        {label}
      </div>
      <div className={cn("mt-1 text-2xl font-semibold", accentClass[accent ?? "default"])}>
        {value}
      </div>
      {sublabel ? <div className="mt-0.5 text-xs text-neutral-500">{sublabel}</div> : null}
    </Card>
  );
}
