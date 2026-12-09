import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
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
      <LineChart data={data} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={false} />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={false}
          width={4}
          domain={[0, (dataMax: number) => (dataMax > 0 ? dataMax : 1000)]}
        />
        <ChartTooltip content={<ChartTooltipContent formatter={(v) => formatValue(Number(v))} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line
          dataKey="amount"
          name={label}
          type="monotone"
          stroke="var(--color-amount)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
