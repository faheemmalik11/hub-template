import { Line, LineChart, XAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export interface TrendPoint {
  label: string;
  amount: number;
}

export function TrendChart({
  data,
  label,
  color,
  formatValue,
}: {
  data: TrendPoint[];
  label: string;
  color: string;
  formatValue: (value: number) => string;
}) {
  if (data.length < 2) return null;
  const config = { amount: { label, color } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className="aspect-auto h-full w-full">
      <LineChart data={data} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
        <XAxis dataKey="label" hide />
        <ChartTooltip content={<ChartTooltipContent formatter={(v) => formatValue(Number(v))} />} />
        <Line
          dataKey="amount"
          name={label}
          type="monotone"
          stroke="var(--color-amount)"
          strokeWidth={1.5}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
