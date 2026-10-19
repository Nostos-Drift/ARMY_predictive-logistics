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
    setSelectedLocationId,
    dashboardData,
    dosData,
    vehicles,
  } = useLogistics();

  // 1. Demand Forecast Data - Live from backend with fallback
  const forecastData = (dashboardData?.demand_forecast_14d && dashboardData.demand_forecast_14d.length > 0)
    ? dashboardData.demand_forecast_14d
    : [
        { date: '15 Oct', predicted: 88, rangeMin: 55, rangeMax: 125, currentStock: 128 },
        { date: '17 Oct', predicted: 94, rangeMin: 60, rangeMax: 135, currentStock: 115 },
        { date: '19 Oct', predicted: 115, rangeMin: 78, rangeMax: 160, currentStock: 104 },
        { date: '21 Oct', predicted: 185, rangeMin: 140, rangeMax: 238, currentStock: 96 },
        { date: '23 Oct', predicted: 205, rangeMin: 155, rangeMax: 260, currentStock: 90 },
        { date: '25 Oct', predicted: 168, rangeMin: 122, rangeMax: 228, currentStock: 84 },
        { date: '27 Oct', predicted: 195, rangeMin: 142, rangeMax: 248, currentStock: 78 },
        { date: '29 Oct', predicted: 185, rangeMin: 135, rangeMax: 240, currentStock: 70 },
      ];

  const chartData = forecastData.map((d: any) => ({
    ...d,
    rangeBase: d.rangeMin,
    rangeSpan: d.rangeMax - d.rangeMin,
  }));

  // 2. Convoy Status Data - Live from backend with fallback
  const convoyRows = (dashboardData?.convoys_today && dashboardData.convoys_today.length > 0)
    ? dashboardData.convoys_today
    : (vehicles && vehicles.length > 0)
    ? vehicles.slice(0, 4).map((v, i) => {
        const statuses = ['On Time', 'Delayed', 'On Time', 'Delayed'];
        const variants = ['success', 'warning', 'success', 'warning'];
        const routes = ['Jammu → Srinagar', 'Pathankot → Manali', 'Guwahati → Tezpur', 'Tezpur → Tawang'];
        const etas = ['16 Oct', '15 Oct', '15 Oct', '17 Oct'];
        return {
          id: v.id || `C-10${2 + i}`,
          route: v.assigned_route_id || routes[i % 4],
          eta: etas[i % 4],
          status: v.status === 'delayed' ? 'Delayed' : statuses[i % 4],
          variant: v.status === 'delayed' ? 'warning' : variants[i % 4],
        };
      })
    : [
        { id: 'C-102', route: 'Jammu → Srinagar', eta: '16 Oct', status: 'On Time', variant: 'success' },
        { id: 'C-103', route: 'Pathankot → Manali', eta: '15 Oct', status: 'Delayed', variant: 'warning' },
        { id: 'C-104', route: 'Guwahati → Tezpur', eta: '15 Oct', status: 'On Time', variant: 'success' },
        { id: 'C-105', route: 'Tezpur → Tawang', eta: '17 Oct', status: 'Delayed', variant: 'warning' },
      ];

  // 3. Top Risk Posts Data - Live from backend with fallback
  const riskPosts = (dashboardData?.top_risk_posts && dashboardData.top_risk_posts.length > 0)
    ? dashboardData.top_risk_posts
    : (dosData?.items && dosData.items.length > 0)
    ? Object.values(
        dosData.items.reduce((acc: any, item) => {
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
      ).slice(0, 5)
    : [
        { post: 'Tawang', locId: 'post_tawang', risk: 'High', variant: 'danger' },
        { post: 'Uttarkashi', locId: 'post_uttarkashi', risk: 'High', variant: 'danger' },
        { post: 'Manali', locId: 'post_manali', risk: 'Medium', variant: 'warning' },
        { post: 'Siachen', locId: 'post_siachen', risk: 'Medium', variant: 'warning' },
        { post: 'Itanagar', locId: 'post_itanagar', risk: 'Low', variant: 'success' },
      ];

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
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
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
                  domain={[0, 300]}
                  ticks={[0, 100, 200, 300]}
                  tick={{ fontSize: 10, fill: '#5a6851' }}
                  tickLine={false}
                  axisLine={{ stroke: '#d5d0c3' }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-white border border-[#d5d0c3] p-2.5 rounded-lg shadow-md text-xs font-sans">
                          <p className="font-semibold text-[#212523]">{data.date}</p>
                          <p className="text-[#5a6851] font-medium">Predicted: {data.predicted} units</p>
                          <p className="text-[#6b7268]">Range: {data.rangeMin} - {data.rangeMax}</p>
                          <p className="text-[#212523]">Current Stock: {data.currentStock} units</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />

                {/* Range Band using Area */}
                <Area
                  type="monotone"
                  dataKey="rangeSpan"
                  baseValue="dataMin"
                  stackId="range"
                  stroke="#5a6851"
                  strokeWidth={1}
                  fill="url(#forecastRangeGrad)"
                />

                {/* Predicted Demand Solid Olive Line with dots */}
                <Line
                  type="monotone"
                  dataKey="predicted"
                  stroke="#5a6851"
                  strokeWidth={2.2}
                  dot={{ r: 2.5, fill: '#5a6851', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#212523' }}
                />

                {/* Current Stock Dashed Graphite Line */}
                <Line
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
                      if (post.locId) setSelectedLocationId(post.locId);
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
