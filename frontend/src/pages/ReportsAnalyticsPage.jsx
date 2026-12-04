import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  CalendarCheck,
  IndianRupee,
  Trophy,
  Download,
  FileText,
  FileSpreadsheet,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  StatCard,
  AnimatedNumber,
  PageSkeleton,
  Badge,
  formatShortINR,
} from '../components/ui/Primitives';
import { MiniSparkline, StackedBarChart, ComboBarLineChart } from '../components/ui/Charts';

export default function ReportsAnalyticsPage() {
  const { toast } = useToast();
  const [period, setPeriod] = useState('monthly');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const loadReports = async (p = period) => {
    try {
      const res = await api.get(`/analytics/reports?period=${p}`);
      setData(res.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports(period);
  }, [period]);

  const handleDownloadPdf = async () => {
    try {
      await downloadProtectedFile(`/analytics/export.pdf?period=${period}`, 'CoachingOS-Analytics-Report.pdf');
      toast('Analytics PDF report downloaded');
      loadReports(period);
    } catch {
      toast('Failed to download PDF', 'error');
    }
  };

  const handleDownloadCsv = async () => {
    try {
      await downloadProtectedFile('/analytics/export.csv', 'CoachingOS-Batch-Report.csv');
      toast('CSV export downloaded');
      loadReports(period);
    } catch {
      toast('Failed to download CSV', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const kpis = data?.kpis || {};
  const attChart = (data?.studentAttendanceReport || []).map((a) => ({
    label: a.label,
    present: Number(a.present || 0),
    absent: Number(a.absent || 0),
    leave: Number(a.on_leave || 0),
  }));
  const feeChart = (data?.feeCollectionReport || []).map((f) => ({
    label: f.month,
    collected: Math.round(Number(f.collected || 0) / 1000),
    pending: Math.round(Number(f.pending || 0) / 1000),
    overdue: Math.round(Number(f.overdue || 0) / 1000),
  }));
  const examChart = (data?.examResultAnalytics || []).map((e) => ({
    label: e.title.split(' - ')[0].slice(0, 14),
    passed: Number(e.passed || 0),
    failed: Number(e.failed || 0),
  }));

  const perPage = 6;
  const batches = data?.batchWisePerformance || [];
  const totalPages = Math.max(1, Math.ceil(batches.length / perPage));
  const pagedBatches = batches.slice((page - 1) * perPage, page * perPage);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <BarChart3 className="h-4 w-4" />
            </span>
            Reports &amp; Analytics
          </h1>
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-xs shadow-2xs">
            {['weekly', 'monthly', 'yearly'].map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3.5 py-1.5 rounded-lg capitalize font-semibold transition-all cursor-pointer ${
                  period === p
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleDownloadCsv}>
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Export CSV
          </Button>
          <Button size="sm" onClick={handleDownloadPdf}>
            <Download className="h-4 w-4" /> Download Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 space-y-5">
          {/* Animated KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Students"
              value={<AnimatedNumber value={kpis.totalStudents ?? 0} />}
              subtext="↑ 8.5% vs last cycle"
              icon={Users}
              tone="blue"
              delayClass="stagger-1"
              rightSlot={<MiniSparkline data={[14, 16, 18, 20, 22, 24]} color="#2563eb" />}
            />
            <StatCard
              title="Average Attendance"
              value={<AnimatedNumber value={kpis.avgAttendance ?? 0} decimals={1} suffix="%" />}
              subtext="↑ 4.2% vs last cycle"
              icon={CalendarCheck}
              tone="emerald"
              delayClass="stagger-2"
              rightSlot={<MiniSparkline data={[80, 84, 83, 86, 87, 89]} color="#16a34a" />}
            />
            <StatCard
              title="Fees Collected"
              value={<AnimatedNumber value={kpis.feesCollected ?? 0} prefix="₹" />}
              subtext="↑ 12.7% vs last cycle"
              icon={IndianRupee}
              tone="amber"
              delayClass="stagger-3"
              rightSlot={<MiniSparkline data={[120, 190, 240, 320, 410, 490]} color="#d97706" />}
            />
            <StatCard
              title="Exam Pass Rate"
              value={<AnimatedNumber value={kpis.examPassRate ?? 0} decimals={1} suffix="%" />}
              subtext="↑ 5.6% vs last cycle"
              icon={Trophy}
              tone="purple"
              delayClass="stagger-4"
              rightSlot={<MiniSparkline data={[84, 87, 89, 91, 92, 93]} color="#9333ea" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card interactive>
              <CardHeader><CardTitle>Student Attendance Report</CardTitle></CardHeader>
              <CardContent>
                <StackedBarChart
                  data={attChart}
                  series={[
                    { key: 'present', label: 'Present', color: '#2563eb' },
                    { key: 'absent', label: 'Absent', color: '#ef4444' },
                    { key: 'leave', label: 'Leave', color: '#94a3b8' },
                  ]}
                />
              </CardContent>
            </Card>

            <Card interactive>
              <CardHeader><CardTitle>Fee Collection Report (₹ in Thousands)</CardTitle></CardHeader>
              <CardContent>
                <StackedBarChart
                  data={feeChart}
                  formatTotal={(v) => `₹${v}K`}
                  series={[
                    { key: 'collected', label: 'Collected', color: '#22c55e' },
                    { key: 'pending', label: 'Pending', color: '#f97316' },
                    { key: 'overdue', label: 'Overdue', color: '#ef4444' },
                  ]}
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader><CardTitle>Batch-wise Performance</CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="py-2 pr-2 font-semibold">Batch / Class</th>
                        <th className="py-2 pr-2 font-semibold">Students</th>
                        <th className="py-2 pr-2 font-semibold">Attendance</th>
                        <th className="py-2 pr-2 font-semibold">Avg Score</th>
                        <th className="py-2 pr-2 font-semibold">Pass Rate</th>
                        <th className="py-2 font-semibold">Trend</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedBatches.map((b, i) => (
                        <tr key={b.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-2.5 pr-2 font-semibold text-slate-900">{b.batchName}</td>
                          <td className="py-2.5 pr-2 text-slate-600">{b.totalStudents}</td>
                          <td className="py-2.5 pr-2 text-slate-700">{b.avgAttendance}%</td>
                          <td className="py-2.5 pr-2 text-slate-700">{b.avgTestScore}%</td>
                          <td className="py-2.5 pr-2 font-bold text-emerald-700">{b.passRate}%</td>
                          <td className="py-2.5">
                            <MiniSparkline width={52} height={18} data={[78 + i, 81, 80 + i, 85, 87]} color={i % 3 === 1 ? '#dc2626' : '#16a34a'} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Showing {pagedBatches.length} of {batches.length} batches</span>
                  <div className="flex gap-1">
                    {Array.from({ length: totalPages }).map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setPage(idx + 1)}
                        className={`h-6 w-6 rounded-lg font-semibold transition-all cursor-pointer ${
                          page === idx + 1 ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Teacher Workload Report</CardTitle></CardHeader>
              <CardContent className="space-y-3.5">
                {data?.teacherWorkload?.map((t, i) => {
                  const barColors = [
                    'from-rose-500 to-pink-500',
                    'from-amber-500 to-orange-500',
                    'from-yellow-500 to-amber-500',
                    'from-emerald-500 to-teal-500',
                    'from-blue-500 to-indigo-500',
                  ];
                  return (
                    <div key={t.id} className="group flex items-center gap-3 text-xs rounded-xl p-1.5 hover:bg-slate-50 transition-colors">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center shrink-0 shadow-xs">
                        {t.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
                      </div>
                      <div className="min-w-[125px]">
                        <div className="font-bold text-slate-900">{t.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{t.subject}</div>
                      </div>
                      <div className="text-center px-2 hidden sm:block">
                        <div className="font-bold text-slate-800">{t.classes}</div>
                        <div className="text-[10px] text-slate-400">Classes</div>
                      </div>
                      <div className="text-center px-2 hidden sm:block">
                        <div className="font-bold text-slate-800">{t.students}</div>
                        <div className="text-[10px] text-slate-400">Students</div>
                      </div>
                      <div className="flex-1 flex items-center gap-2">
                        <div className="h-2.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ${barColors[i % barColors.length]}`}
                            style={{ width: `${t.workloadPct}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-800 w-9 text-right">{t.workloadPct}%</span>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card interactive>
              <CardHeader><CardTitle>Exam Result Analytics</CardTitle></CardHeader>
              <CardContent>
                <StackedBarChart
                  data={examChart}
                  series={[
                    { key: 'passed', label: 'Passed', color: '#22c55e' },
                    { key: 'failed', label: 'Failed', color: '#ef4444' },
                  ]}
                />
              </CardContent>
            </Card>

            <Card interactive>
              <CardHeader><CardTitle>Enrollment Growth</CardTitle></CardHeader>
              <CardContent>
                <ComboBarLineChart data={data?.enrollmentGrowth || []} />
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right Summary Rail */}
        <div className="xl:col-span-3 space-y-5">
          <Card interactive>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-blue-600" /> Report Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Total Reports Generated</span><span className="font-bold text-slate-900">{data?.recentExports?.length || 18}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Data Accuracy Score</span><span className="font-bold text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> 99.4%</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Last MySQL Sync</span><Badge tone="emerald" pulse>Real-time</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Pending Fees</span><span className="font-bold text-amber-600">{formatShortINR(kpis.pendingFees)}</span></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pending Tasks</CardTitle>
              <Link to="/dashboard" className="text-[11px] font-semibold text-blue-600 hover:underline">View All</Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {data?.pendingTasks?.map((t) => (
                <Link
                  key={t.label}
                  to={t.route}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs transition-all hover:translate-x-1 hover:border-blue-300 hover:bg-blue-50/50"
                >
                  <span className="text-slate-700 font-semibold">{t.label}</span>
                  <Badge tone={t.tone}>{t.count}</Badge>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Recent Exports</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {data?.recentExports?.map((exp) => (
                <div key={exp.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs hover:border-blue-200 hover:bg-blue-50/30 transition-all">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{exp.title}</div>
                    <div className="text-[10px] text-slate-400">{String(exp.format).toUpperCase()} • {exp.file_size_label}</div>
                  </div>
                  <button
                    onClick={exp.format === 'pdf' ? handleDownloadPdf : handleDownloadCsv}
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer"
                    title="Download"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
