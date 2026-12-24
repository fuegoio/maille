import { ActivityType } from "@maille/core/activities";

import type { BudgetStatus } from "@/logic/budgets";

import { cn } from "@/lib/utils";
import { ACTIVITY_TYPES_CHART_COLOR } from "@/stores/activities";

interface BudgetRingProps {
  /** Spent share of the available allowance; above 1 means over budget. */
  utilization: number;
  status: BudgetStatus;
  type: ActivityType;
  size?: number;
  className?: string;
}

/**
 * A quiet progress ring for budget utilization. The arc carries the type's
 * color, turning warning near the limit and destructive when over — except
 * revenue, where exceeding the target is the goal.
 */
export function BudgetRing({
  utilization,
  status,
  type,
  size = 16,
  className,
}: BudgetRingProps) {
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = Math.min(Math.max(utilization, 0), 1);

  const color =
    status === "over"
      ? "var(--color-destructive)"
      : status === "near"
        ? "var(--color-warning)"
        : ACTIVITY_TYPES_CHART_COLOR[type];

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn("shrink-0", className)}
      role="img"
      aria-label={`Budget ${Math.round(utilization * 100)}% used`}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--color-border)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${filled * circumference} ${circumference}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}
