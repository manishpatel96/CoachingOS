import React, { useEffect, useMemo, useState } from 'react';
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
  RefreshCw,
  Search,
  Lock,
  ArrowUpDown,
  ArrowRight,
  GraduationCap,
  Layers,
  Sparkles,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  StatCard,
  AnimatedNumber,
  PageSkeleton,
  PageHero,
  Badge,
  EmptyState,
  formatShortINR,
  cn,
} from '../components/ui/Primitives';
import { MiniSparkline, StackedBarChart, ComboBarLineChart } from '../components/ui/Charts';

function inferCsvExportType(exp) {
  const rt = String(exp?.report_type || '').toLowerCase();
  const title = String(exp?.title || '').toLowerCase();
  if (rt === 'attendance' || title.includes('attendance')) return 'attendance';
  if (rt === 'fees' || title.includes('fee')) return 'fees';
  if (rt === 'teachers' || title.includes('teacher') || title.includes('workload')) return 'teachers';
  return 'batch_performance';
}

export default function ReportsAnalyticsPage() {
  const { toast } = useToast();
  const { hasPermission, hasRole } = useAuth();
  const canViewFees = hasPermission('fees.view') || hasRole('super_admin');
  const isTeacher = hasRole('teacher') && !hasRole('institute_owner') && !hasRole('branch_admin');
  const homeRoute = isTeacher ? '/faculty-dashboard' : '/dashboard';

  const [period, setPeriod] = useState('monthly');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState('');

  // Batch table filter/sort/pagination
  const [batchSearch, setBatchSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('all');
  const [sortBy, setSortBy] = useState('batchName');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const loadReports = async (p = period, { silent = false } = {}) => {
    if (silent) setRefreshing(true);
    try {
      const res = await api.get(`/analytics/reports?period=${p}`);
      setData(res.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setPage(1);
    loadReports(period, { silent: Boolean(data) });
  }, [period]);

  const handleDownloadPdf = async (key = 'pdf') => {
    setDownloadingKey(key);
    try {
      await downloadProtectedFile(
        `/analytics/export.pdf?period=${period}`,
        `CoachingOS-Analytics-${period}.pdf`
      );
      toast(`Executive Analytics (${period}) PDF downloaded`);
      loadReports(period, { silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to download PDF report', 'error');
    } finally {
      setDownloadingKey('');
    }
  };

  const handleDownloadCsv = async (type = 'batch_performance', key = `csv-${type}`) => {
    if (type === 'fees' && !canViewFees) {
      toast('Fee Collection CSV requires Finance permission', 'error');
      return;
    }
    setDownloadingKey(key);
    const fileMap = {
      batch_performance: `CoachingOS-Batch-Performance-${period}.csv`,
      attendance: `CoachingOS-Attendance-${period}.csv`,
      fees: `CoachingOS-Fee-Collection-${period}.csv`,
      teachers: `CoachingOS-Teacher-Workload-${period}.csv`,
    };
    try {
      await downloadProtectedFile(
        `/analytics/export.csv?type=${type}&period=${period}`,
        fileMap[type] || 'CoachingOS-Report.csv'
      );
      toast(`${type.replace('_', ' ')} CSV downloaded`);
      loadReports(period, { silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to download CSV export', 'error');
    } finally {
      setDownloadingKey('');
    }
  };

  const kpis = data?.kpis || {};
  const batches = data?.batchWisePerformance || [];
  const teachers = data?.teacherWorkload || [];

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    const rows = batches.filter((b) => {
      if (batchFilter === 'top' && Number(b.passRate || 0) < 90) return false;
      if (batchFilter === 'watch' && Number(b.avgAttendance || 0) >= 85 && Number(b.passRate || 0) >= 85) {
        return false;
      }
      if (q && !String(b.batchName || '').toLowerCase().includes(q)) return false;
      return true;
    });
    const sorted = [...rows].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'batchName') {
        cmp = String(a.batchName || '').localeCompare(String(b.batchName || ''));
      } else {
        cmp = Number(a[sortBy] || 0) - Number(b[sortBy] || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [batches, batchSearch, batchFilter, sortBy, sortDir]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'batchName' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const attChart = useMemo(
    () =>
      (data?.studentAttendanceReport || []).map((a) => ({
        label: a.label,
        present: Number(a.present || 0),
        absent: Number(a.absent || 0),
        leave: Number(a.on_leave || 0),
      })),
    [data]
  );

  const feeChart = useMemo(
    () =>
      (data?.feeCollectionReport || []).map((f) => ({
        label: f.month,
        collected: Math.round(Number(f.collected || 0) / 1000),
        pending: Math.round(Number(f.pending || 0) / 1000),
        overdue: Math.round(Number(f.overdue || 0) / 1000),
      })),
    [data]
  );

  const examChart = useMemo(
    () =>
      (data?.examResultAnalytics || []).map((e) => ({
        label: String(e.title || 'Exam').split(' - ')[0].slice(0, 14),
        passed: Number(e.passed || 0),
        failed: Number(e.failed || 0),
      })),
    [data]
  );

  if (loading) return <PageSkeleton />;

  const perPage = 6;
  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pagedBatches = filteredBatches.slice((safePage - 1) * perPage, safePage * perPage);

  const healthIndex = Math.round(
    (Number(kpis.avgAttendance || 0) + Number(kpis.examPassRate || 0)) / 2
  );
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (Math.min(100, Math.max(0, healthIndex)) / 100) * ringCircumference;

  const totalPresentInWindow = attChart.reduce((s, r) => s + r.present, 0);
  const totalAbsentInWindow = attChart.reduce((s, r) => s + r.absent, 0);

  return (
    <div className="space-y-5">
      <PageHero
        badge={`Institute Performance Telemetry • ${period.toUpperCase()} View`}
        icon={BarChart3}
        title="Reports"
        highlight="& Live Analytics"
        subtitle="Track real-time student attendance, fee realization, batch mastery, teacher workload, and export structured PDF/CSV insights."
        pills={[
          { label: 'Students', value: kpis.totalStudents ?? 0, className: 'text-cyan-200' },
          { label: 'Attendance', value: `${kpis.avgAttendance ?? 0}%`, className: 'text-emerald-200' },
          { label: 'Pass Rate', value: `${kpis.examPassRate ?? 0}%`, className: 'text-amber-200' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl bg-white/15 border border-white/20 p-1 text-xs backdrop-blur-xs">
              {['weekly', 'monthly', 'yearly'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg capitalize font-semibold transition-all cursor-pointer',
                    period === p
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-white/85 hover:text-white hover:bg-white/10'
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadReports(period, { silent: true })}
              className="bg-white/12 text-white border-white/25 hover:bg-white/20 hover:text-white"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Sync
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={downloadingKey === 'csv-batch_performance'}
              onClick={() => handleDownloadCsv('batch_performance', 'csv-batch_performance')}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              {downloadingKey === 'csv-batch_performance' ? 'Exporting...' : 'Export CSV'}
            </Button>
            <Button
              size="sm"
              disabled={downloadingKey === 'pdf'}
              onClick={() => handleDownloadPdf('pdf')}
              className="btn-shine shadow-lg"
            >
              <Download className="h-4 w-4" />
              {downloadingKey === 'pdf' ? 'Building PDF...' : 'Download Report'}
            </Button>
          </div>
        }
        rightPanel={
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
                  <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold leading-none">{healthIndex}%</span>
                    <span className="text-[9px] uppercase tracking-wider text-emerald-200 mt-0.5">Index</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                    Academic Health Score
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {batches.length} Active Batches Tracked
                  </div>
                  <div className="text-[11px] text-white/75 mt-0.5">
                    {kpis.totalMarksLogged ?? 0} attendance • {kpis.examsEvaluated ?? 0} results
                  </div>
                </div>
              </div>
              <Badge tone="emerald" pulse className="bg-emerald-500/20 text-emerald-100 border-emerald-300/40 shrink-0">
                Live SQL
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{teachers.length}</div>
                <div className="text-[10px] text-cyan-100">Faculty</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{kpis.collectionRate ?? 0}%</div>
                <div className="text-[10px] text-emerald-100">Fee Realized</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{kpis.totalReportsGenerated ?? 0}</div>
                <div className="text-[10px] text-amber-100">Exports Run</div>
              </div>
            </div>
          </div>
        }
      />

      {/* Full-width 4-Card KPI Strip (Prevents title truncation on laptops/desktops) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Students"
          value={<AnimatedNumber value={kpis.totalStudents ?? 0} />}
          subtext={`${kpis.totalEnrolled ?? kpis.totalStudents ?? 0} total profiles registered`}
          icon={Users}
          tone="blue"
          delayClass="delay-1"
          rightSlot={<MiniSparkline data={[14, 16, 18, 20, 22, Math.max(1, kpis.totalStudents ?? 1)]} color="#2563eb" />}
        />
        <StatCard
          title="Average Attendance"
          value={<AnimatedNumber value={kpis.avgAttendance ?? 0} decimals={1} suffix="%" />}
          subtext={`${kpis.totalMarksLogged ?? 0} register marks logged`}
          icon={CalendarCheck}
          tone="emerald"
          delayClass="delay-2"
          rightSlot={<MiniSparkline data={[80, 84, 83, 86, 87, Math.max(1, Number(kpis.avgAttendance || 80))]} color="#16a34a" />}
        />
        <StatCard
          title="Fees Collected"
          value={<AnimatedNumber value={kpis.feesCollected ?? 0} prefix="₹" />}
          subtext={`${kpis.collectionRate ?? 0}% collected • ${formatShortINR(kpis.pendingFees)} due`}
          icon={IndianRupee}
          tone="amber"
          delayClass="delay-3"
          rightSlot={<MiniSparkline data={[120, 190, 240, 320, 410, 490]} color="#d97706" />}
        />
        <StatCard
          title="Exam Pass Rate"
          value={<AnimatedNumber value={kpis.examPassRate ?? 0} decimals={1} suffix="%" />}
          subtext={`${kpis.examsEvaluated ?? 0} exam mark cards evaluated`}
          icon={Trophy}
          tone="purple"
          delayClass="delay-4"
          rightSlot={<MiniSparkline data={[84, 87, 89, 91, 92, Math.max(1, Number(kpis.examPassRate || 90))]} color="#9333ea" />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 space-y-5">
          {/* Row 1 Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card interactive className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-cyan-500" />
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Student Attendance Report</CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {totalPresentInWindow} present • {totalAbsentInWindow} absent ({period})
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone="blue" className="capitalize">{period}</Badge>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => handleDownloadCsv('attendance', 'csv-attendance')}
                    title="Export Attendance CSV"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </Button>
                </div>
              </CardHeader>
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

            <Card interactive className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-amber-500" />
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Fee Collection Report (₹ in Thousands)</CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Realized: {formatShortINR(kpis.feesCollected)} • {kpis.collectionRate ?? 0}% of billed
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone="emerald" className="capitalize">{period}</Badge>
                  {canViewFees && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => handleDownloadCsv('fees', 'csv-fees')}
                      title="Export Fee Collection CSV"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </Button>
                  )}
                </div>
              </CardHeader>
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

          {/* Row 2: Batch-wise Performance + Teacher Workload */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="overflow-hidden flex flex-col justify-between">
              <div>
                <div className="h-1 w-full bg-gradient-to-r from-indigo-600 to-blue-500" />
                <CardHeader className="flex-wrap gap-2">
                  <div>
                    <CardTitle>Batch-wise Performance</CardTitle>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Click headers to sort • real attendance &amp; exam outcomes
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px]">
                    {[
                      { k: 'all', l: `All (${batches.length})` },
                      { k: 'top', l: 'Top ≥90%' },
                      { k: 'watch', l: 'Watch <85%' },
                    ].map((f) => (
                      <button
                        key={f.k}
                        type="button"
                        onClick={() => {
                          setBatchFilter(f.k);
                          setPage(1);
                        }}
                        className={cn(
                          'px-2 py-1 rounded-lg font-semibold transition-all cursor-pointer',
                          batchFilter === f.k ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                        )}
                      >
                        {f.l}
                      </button>
                    ))}
                  </div>
                </CardHeader>

                <div className="px-5 pb-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={batchSearch}
                      onChange={(e) => {
                        setBatchSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Filter batch name..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <CardContent>
                  {pagedBatches.length === 0 ? (
                    <EmptyState
                      icon={GraduationCap}
                      title="No batches match your filter"
                      description="Clear the search box or switch back to All Batches."
                      action={
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            setBatchSearch('');
                            setBatchFilter('all');
                          }}
                        >
                          Reset Filter
                        </Button>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-500">
                            <th className="py-2 pr-2 font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleSort('batchName')}
                                className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                              >
                                Batch <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="py-2 pr-2 font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleSort('totalStudents')}
                                className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                              >
                                Students <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="py-2 pr-2 font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleSort('avgAttendance')}
                                className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                              >
                                Attend <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="py-2 pr-2 font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleSort('avgTestScore')}
                                className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                              >
                                Avg Score <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="py-2 pr-2 font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleSort('passRate')}
                                className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                              >
                                Pass <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                            <th className="py-2 font-semibold">Shape</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pagedBatches.map((b) => {
                            const att = Number(b.avgAttendance || 0);
                            const score = Number(b.avgTestScore || 0);
                            const pass = Number(b.passRate || 0);
                            return (
                              <tr key={b.id} className="hover:bg-blue-50/40 transition-colors">
                                <td className="py-2.5 pr-2 font-semibold text-slate-900">{b.batchName}</td>
                                <td className="py-2.5 pr-2 text-slate-600">{b.totalStudents}</td>
                                <td className="py-2.5 pr-2">
                                  <div className="font-semibold text-slate-800">{att}%</div>
                                  <div className="h-1 w-14 rounded-full bg-slate-100 overflow-hidden mt-0.5">
                                    <div
                                      className={cn(
                                        'h-full rounded-full',
                                        att >= 85 ? 'bg-emerald-500' : att >= 70 ? 'bg-amber-500' : 'bg-rose-500'
                                      )}
                                      style={{ width: `${Math.min(100, att)}%` }}
                                    />
                                  </div>
                                </td>
                                <td className="py-2.5 pr-2 text-slate-700 font-medium">{score}%</td>
                                <td className="py-2.5 pr-2">
                                  <Badge tone={pass >= 90 ? 'emerald' : pass >= 75 ? 'blue' : 'amber'}>
                                    {pass}%
                                  </Badge>
                                </td>
                                <td className="py-2.5">
                                  <MiniSparkline
                                    width={48}
                                    height={18}
                                    data={[att, score, pass]}
                                    color={pass >= 85 ? '#16a34a' : '#d97706'}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </div>

              <div className="px-5 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Showing {pagedBatches.length} of {filteredBatches.length} batches
                </span>
                <div className="flex gap-1">
                  {Array.from({ length: totalPages }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPage(idx + 1)}
                      className={cn(
                        'h-6 w-6 rounded-lg font-semibold transition-all cursor-pointer',
                        safePage === idx + 1
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      )}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-violet-600 to-pink-500" />
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Teacher Workload Report</CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Assigned classes, student load &amp; coursework tasks
                  </p>
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => handleDownloadCsv('teachers', 'csv-teachers')}
                  title="Export Teacher Workload CSV"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {teachers.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No faculty members mapped yet"
                    description="Assign faculty members to batches in Classes & Academics."
                  />
                ) : (
                  teachers.map((t, i) => {
                    const barColors = [
                      'from-rose-500 to-pink-500',
                      'from-amber-500 to-orange-500',
                      'from-blue-500 to-indigo-500',
                      'from-emerald-500 to-teal-500',
                    ];
                    const pct = Number(t.workloadPct || 0);
                    return (
                      <div
                        key={t.id}
                        className="group rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-blue-200 p-2.5 text-xs transition-all space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center shrink-0 shadow-xs">
                              {t.name
                                .split(' ')
                                .map((w) => w[0])
                                .join('')
                                .slice(0, 2)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{t.name}</div>
                              <div className="text-[11px] text-slate-500 truncate">{t.subject || 'Faculty'}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 text-center">
                            <div>
                              <div className="font-bold text-slate-800">{t.classes}</div>
                              <div className="text-[10px] text-slate-400">Batches</div>
                            </div>
                            <div>
                              <div className="font-bold text-slate-800">{t.students}</div>
                              <div className="text-[10px] text-slate-400">Students</div>
                            </div>
                            <div>
                              <div className="font-bold text-indigo-700">{t.assignments || 0}</div>
                              <div className="text-[10px] text-slate-400">Tasks</div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-slate-200/70 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ${barColors[i % barColors.length]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-extrabold text-slate-800 w-9 text-right">{pct}%</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 3 Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card interactive className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Exam Result Analytics</CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Overall pass rate: {kpis.examPassRate ?? 0}% across evaluated tests
                  </p>
                </div>
                {hasPermission('exams.view') && (
                  <Link to="/exams" className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1">
                    Open Exams <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </CardHeader>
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

            <Card interactive className="overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-purple-600 to-indigo-600" />
              <CardHeader className="flex-wrap gap-2">
                <div>
                  <CardTitle>Enrollment Growth</CardTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    New admissions vs cumulative growth ({period})
                  </p>
                </div>
                {hasPermission('students.view') && (
                  <Link to="/students" className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1">
                    Directory <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </CardHeader>
              <CardContent>
                <ComboBarLineChart data={data?.enrollmentGrowth || []} />
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right Summary Rail */}
        <div className="xl:col-span-3 space-y-5">
          {/* Quick Export Center */}
          <Card className="overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-600" /> Instant Report Exports
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <button
                type="button"
                disabled={Boolean(downloadingKey)}
                onClick={() => handleDownloadPdf('quick-pdf')}
                className="w-full flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-2.5 text-left font-semibold text-blue-900 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" /> Executive Summary PDF
                </span>
                <Download className="h-3.5 w-3.5 text-blue-600" />
              </button>

              {[
                { type: 'attendance', label: 'Attendance Trend CSV', show: true },
                { type: 'batch_performance', label: 'Batch Mastery CSV', show: true },
                { type: 'teachers', label: 'Teacher Workload CSV', show: true },
                { type: 'fees', label: 'Fee Collection CSV', show: canViewFees },
              ]
                .filter((x) => x.show)
                .map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => handleDownloadCsv(item.type, `quick-${item.type}`)}
                    className="w-full flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 hover:bg-white hover:border-emerald-300 px-3 py-2 text-left font-semibold text-slate-700 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> {item.label}
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                ))}
            </CardContent>
          </Card>

          <Card interactive>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" /> Live Telemetry Snapshot
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Exports Generated</span>
                <span className="font-bold text-slate-900">{kpis.totalReportsGenerated ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fee Realization Rate</span>
                <span className="font-bold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {kpis.collectionRate ?? 0}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending Fees Due</span>
                <span className="font-bold text-amber-600">{formatShortINR(kpis.pendingFees)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">MySQL Engine Sync</span>
                <Badge tone="emerald" pulse>Real-time</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pending Actions</CardTitle>
              <Link to={homeRoute} className="text-[11px] font-semibold text-blue-600 hover:underline">
                Workspace Home
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {data?.pendingTasks?.map((t) => {
                const allowed = !t.permission || hasPermission(t.permission);
                if (!allowed) {
                  return (
                    <div
                      key={t.label}
                      title="Managed by institute admin/accountant"
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2 text-xs text-slate-400"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <Lock className="h-3 w-3" /> {t.label}
                      </span>
                      <Badge tone="slate">{t.count}</Badge>
                    </div>
                  );
                }
                return (
                  <Link
                    key={t.label}
                    to={t.route}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs transition-all hover:translate-x-1 hover:border-blue-300 hover:bg-blue-50/50"
                  >
                    <span className="text-slate-700 font-semibold">{t.label}</span>
                    <Badge tone={t.tone}>{t.count}</Badge>
                  </Link>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Exports</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data?.recentExports?.length ? (
                data.recentExports.map((exp) => {
                  const csvType = inferCsvExportType(exp);
                  const blockedFee = exp.format !== 'pdf' && csvType === 'fees' && !canViewFees;
                  return (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-2.5 text-xs hover:border-blue-200 hover:bg-blue-50/30 transition-all"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{exp.title}</div>
                        <div className="text-[10px] text-slate-400">
                          {String(exp.format).toUpperCase()} • {exp.file_size_label}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={blockedFee}
                        onClick={() =>
                          exp.format === 'pdf'
                            ? handleDownloadPdf(`recent-${exp.id}`)
                            : handleDownloadCsv(csvType, `recent-${exp.id}`)
                        }
                        className={cn(
                          'rounded-xl p-1.5 transition-colors shrink-0',
                          blockedFee
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'text-slate-500 hover:bg-blue-600 hover:text-white cursor-pointer'
                        )}
                        title={blockedFee ? 'Requires Finance role' : `Download ${exp.title}`}
                      >
                        {blockedFee ? <Lock className="h-3.5 w-3.5" /> : <Download className="h-4 w-4" />}
                      </button>
                    </div>
                  );
                })
              ) : (
                <p className="py-4 text-center text-xs text-slate-400">No exports generated yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
