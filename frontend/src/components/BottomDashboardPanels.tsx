import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { useLogistics } from '../context/LogisticsContext';

export const BottomDashboardPanels: React.FC = () => {
  const {
    setCurrentTab,
    flyToLocation,
    dashboardData,
    dosData,
    vehicles,
  } = useLogistics();

  // All three panels use backend data only; empty data renders an explicit "not available" state.
  const forecastData: any[] = dashboardData?.demand_forecast_14d ?? [];

  const chartData = forecastData.map((d: any) => ({
    ...d,
    rangeBase: d.rangeMin,
    rangeSpan: d.rangeMax - d.rangeMin,
  }));

  const convoyRows: any[] = (dashboardData?.convoys_today && dashboardData.convoys_today.length > 0)
    ? dashboardData.convoys_today
    : vehicles
        .filter((v) => ['in_transit', 'delayed', 'moving'].includes(v.status))
        .slice(0, 4)
        .map((v) => ({
          id: v.id,
          route: v.assigned_route_id || 'Route not tracked',
          eta: 'not tracked',
          status: v.status === 'delayed' ? 'Delayed' : 'In transit',
          variant: v.status === 'delayed' ? 'warning' : 'success',
        }));

  const riskPosts: any[] = (dashboardData?.top_risk_posts && dashboardData.top_risk_posts.length > 0)
    ? dashboardData.top_risk_posts
    : Object.values(
        (dosData?.items ?? []).reduce((acc: any, item) => {
          if (!acc[item.location_id] || (item.severity === 'CRITICAL' && acc[item.location_id].risk !== 'High')) {
            acc[item.location_id] = {
              post: item.location_name.replace('Forward Post ', ''),
              locId: item.location_id,
              risk: item.severity === 'CRITICAL' ? 'High' : item.severity === 'WARNING' ? 'Medium' : 'Low',
              variant: item.severity === 'CRITICAL' ? 'danger' : item.severity === 'WARNING' ? 'warning' : 'success',
            };
          }
          return acc;
        }, {})
      ).slice(0, 5);

  return (
    <div className="w-full px-4 pt-2 pb-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Panel 1: Demand Forecast (Next 14 Days) */}
        <div className="lg:col-span-5 bg-white border border-[#d5d0c3] rounded-xl p-4 shadow-2xs flex flex-col justify-between">
          {/* Header & Legend */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#d5d0c3]/60">
            <h3 className="text-xs font-bold text-[#212523] tracking-tight">
              Demand Forecast (Next 14 Days)
            </h3>
            <p className="text-[10px] text-[#5b625d]">Fuel (POL), sum of all forward posts · litres/day · projected stock assumes no resupply</p>
            <div className="flex items-center space-x-3 text-[10px] text-[#5a6851] font-sans">
              <div className="flex items-center space-x-1">
                <span className="w-3 h-0.5 bg-[#5a6851] inline-block" />
                <span className="font-medium text-[#212523]">Predicted</span>
              </div>
              <div className="flex items-center space-x-1">
                <span className="w-3 h-2 bg-[#5a6851]/20 border border-[#5a6851]/40 rounded-xs inline-block" />
                <span>Range</span>
              </div>
              <div className="flex items-center space-x-1">
                <span className="w-3 h-0.5 border-t border-dashed border-[#212523] inline-block" />
                <span>Current Stock</span>
              </div>
            </div>
          </div>

          {/* Recharts Chart Area */}
          <div className="h-44 w-full mt-2">
            {chartData.length === 0 && <p className="text-xs text-[#5b625d] py-6">Forecast not available.</p>}
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="forecastRangeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5a6851" stopOpacity="0.30" />
                    <stop offset="100%" stopColor="#5a6851" stopOpacity="0.06" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edebe2" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: '#5a6851' }}
                  tickLine={false}
                  axisLine={{ stroke: '#d5d0c3' }}
                />
                <YAxis
                  yAxisId="demand"
                  domain={[0, 'auto']}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  tick={{ fontSize: 10, fill: '#5a6851' }}
                  tickLine={false}
                  axisLine={{ stroke: '#d5d0c3' }}
                  width={52}
                />
                <YAxis
                  yAxisId="stock"
                  orientation="right"
                  domain={[0, 'auto']}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  tick={{ fontSize: 10, fill: '#212523' }}
                  tickLine={false}
                  axisLine={{ stroke: '#d5d0c3' }}
                  width={44}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-white border border-[#d5d0c3] p-2.5 rounded-lg shadow-md text-xs font-sans">
                          <p className="font-semibold text-[#212523]">{data.date}</p>
                          <p className="text-[#5a6851] font-medium">Predicted (P50): {data.predicted.toLocaleString()} L/day</p>
                          <p className="text-[#6b7268]">Range (P10–P90): {data.rangeMin.toLocaleString()} – {data.rangeMax.toLocaleString()}</p>
                          <p className="text-[#212523]">Projected stock: {data.currentStock.toLocaleString()} L</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />

                {/* P10–P90 band: invisible base at P10, visible span stacked on top */}
                <Area yAxisId="demand" type="monotone" dataKey="rangeBase" stackId="range" stroke="none" fill="transparent" />
                <Area
                  yAxisId="demand"
                  type="monotone"
                  dataKey="rangeSpan"
                  stackId="range"
                  stroke="#5a6851"
                  strokeWidth={1}
                  fill="url(#forecastRangeGrad)"
                />

                {/* Predicted Demand Solid Olive Line with dots */}
                <Line
                  yAxisId="demand"
                  type="monotone"
                  dataKey="predicted"
                  stroke="#5a6851"
                  strokeWidth={2.2}
                  dot={{ r: 2.5, fill: '#5a6851', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#212523' }}
                />

                {/* Current Stock Dashed Graphite Line */}
                <Line
                  yAxisId="stock"
                  type="monotone"
                  dataKey="currentStock"
                  stroke="#212523"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Panel 2: Convoy Status (Today) */}
        <div className="lg:col-span-4 bg-white border border-[#d5d0c3] rounded-xl p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-[#d5d0c3]/60">
              <h3 className="text-xs font-bold text-[#212523] tracking-tight">
                Convoy Status (Today)
              </h3>
              <button
                onClick={() => setCurrentTab('plans')}
                className="text-xs font-medium text-[#5a6851] hover:text-[#212523] hover:underline"
              >
                View All
              </button>
            </div>

            <table className="w-full text-left text-xs mt-1">
              <thead>
                <tr className="text-[11px] text-[#6b7268] font-medium border-b border-[#d5d0c3]/60">
                  <th className="py-1.5 font-medium">Convoy ID</th>
                  <th className="py-1.5 font-medium">Route</th>
                  <th className="py-1.5 font-medium">ETA</th>
                  <th className="py-1.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edebe2] text-[11px]">
                {convoyRows.map((row: any) => (
                  <tr key={row.id} className="hover:bg-[#f5f4ef] transition">
                    <td className="py-2 text-[#212523] font-mono font-medium">{row.id}</td>
                    <td className="py-2 text-[#4a5348]">{row.route}</td>
                    <td className="py-2 text-[#4a5348] font-mono">{row.eta}</td>
                    <td className="py-2 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          row.variant === 'success'
                            ? 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
                            : 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Panel 3: Top Risk Posts (Next 7 Days) */}
        <div className="lg:col-span-3 bg-white border border-[#d5d0c3] rounded-xl p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-[#d5d0c3]/60">
              <h3 className="text-xs font-bold text-[#212523] tracking-tight">
                Top Risk Posts (Next 7 Days)
              </h3>
            </div>

            <table className="w-full text-left text-xs mt-1">
              <thead>
                <tr className="text-[11px] text-[#6b7268] font-medium border-b border-[#d5d0c3]/60">
                  <th className="py-1.5 font-medium">Post</th>
                  <th className="py-1.5 font-medium text-right">Risk Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edebe2] text-[11px]">
                {riskPosts.map((post: any) => (
                  <tr
                    key={post.post}
                    onClick={() => {
                      if (post.locId) flyToLocation(post.locId);
                    }}
                    className="hover:bg-[#f5f4ef] cursor-pointer transition"
                  >
                    <td className="py-1.5 text-[#212523] font-medium">{post.post}</td>
                    <td className="py-1.5 text-right">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-semibold ${
                          post.variant === 'danger'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                            : post.variant === 'warning'
                            ? 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                            : 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
                        }`}
                      >
                        {post.risk}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
