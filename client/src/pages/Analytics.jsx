import React, { useState, useEffect } from 'react';
import { api } from '../utils/api';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell, Legend
} from 'recharts';
import { 
  TrendingUp, Clock, UserX, Users, Calendar
} from 'lucide-react';

const COLORS = ['#8b5cf6', '#a78bfa', '#6366f1', '#4f46e5', '#3b82f6'];

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAnalytics();
  }, [days]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/analytics?days=${days}`);
      if (res.success) {
        setData(res);
      }
    } catch (err) {
      setError('Failed to load analytics data.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <span className="w-10 h-10 border-4 border-brand-600/20 border-t-brand-600 rounded-full animate-spin"></span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-8">
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl max-w-lg mx-auto text-center">
          {error}
        </div>
      </div>
    );
  }

  const { summary, hourlyDistribution, dailyTraffic, serviceDistribution } = data;

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-600/5 rounded-full blur-3xl pointer-events-none"></div>

      <div className="max-w-7xl mx-auto z-10 relative">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Waitlist Analytics</h1>
            <p className="text-slate-400 text-sm mt-1">Review operational performance metrics, wait times, and traffic metrics</p>
          </div>

          <div className="flex bg-slate-900 border border-slate-800 rounded-xl p-1 shrink-0">
            {[7, 30, 90].map((t) => (
              <button
                key={t}
                onClick={() => setDays(t)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                  days === t ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Last {t} Days
              </button>
            ))}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          
          <div className="glass-panel rounded-2xl border border-slate-900 p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-brand-600/15 border border-brand-600/20 flex items-center justify-center text-brand-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Total Bookings</span>
              <span className="text-xl font-bold">{summary.totalJoined}</span>
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-900 p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Avg. Wait Time</span>
              <span className="text-xl font-bold">{summary.avgWaitTime} <span className="text-xs font-normal text-slate-400">mins</span></span>
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-900 p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/20 flex items-center justify-center text-red-400">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-500 uppercase tracking-wider">No-Show Rate</span>
              <span className="text-xl font-bold">{summary.noShowRate}%</span>
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-900 p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Served Rate</span>
              <span className="text-xl font-bold">
                {summary.totalJoined > 0 
                  ? Math.round((summary.totalCompleted / summary.totalJoined) * 100) 
                  : 0}%
              </span>
            </div>
          </div>

        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          
          {/* Daily Traffic */}
          <div className="glass-panel rounded-2xl border border-slate-900 p-6 flex flex-col justify-between">
            <div className="mb-4">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-400" /> Daily Waitlist Traffic
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Chronological customer registrations</p>
            </div>
            <div className="h-64">
              {dailyTraffic.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-slate-600 text-sm">No data available for timeframe</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTraffic}>
                    <defs>
                      <linearGradient id="colorTraffic" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" stroke="#475569" fontSize={10} tickLine={false} />
                    <YAxis stroke="#475569" fontSize={10} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }} />
                    <Area type="monotone" dataKey="count" name="Customers" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#colorTraffic)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Busiest Hour of Day */}
          <div className="glass-panel rounded-2xl border border-slate-900 p-6 flex flex-col justify-between">
            <div className="mb-4">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-400" /> Busiest Time of Day
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Average customer entries grouped by hour (UTC)</p>
            </div>
            <div className="h-64">
              {hourlyDistribution.every(h => h.count === 0) ? (
                <div className="w-full h-full flex items-center justify-center text-slate-600 text-sm">No data available for timeframe</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourlyDistribution}>
                    <XAxis dataKey="hour" stroke="#475569" fontSize={10} tickLine={false} />
                    <YAxis stroke="#475569" fontSize={10} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }} />
                    <Bar dataKey="count" name="Joins" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Popular Services */}
          <div className="glass-panel rounded-2xl border border-slate-900 p-6 flex flex-col justify-between lg:col-span-2">
            <div className="mb-4">
              <h3 className="text-lg font-bold">Popular Service Types</h3>
              <p className="text-xs text-slate-500 mt-0.5">Service demand booking breakdown</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="h-60">
                {serviceDistribution.length === 0 ? (
                  <div className="w-full h-full flex items-center justify-center text-slate-600 text-sm">No data available for timeframe</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={serviceDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="count"
                        nameKey="serviceType"
                      >
                        {serviceDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }} />
                      <Legend verticalAlign="bottom" height={36} iconType="circle" />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Demand Breakdown</h4>
                {serviceDistribution.map((item, index) => (
                  <div key={index} className="flex justify-between items-center bg-slate-900/60 border border-slate-900 p-3 rounded-xl">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                      <span className="text-sm font-semibold text-slate-300">{item.serviceType}</span>
                    </div>
                    <span className="text-sm font-bold text-slate-200">{item.count} bookings</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
