import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Search,
  Eye,
  Download,
  Edit3,
  UserPlus,
  LayoutGrid,
  List,
  CalendarCheck,
  IndianRupee,
  AlertTriangle,
  RefreshCw,
  FileSpreadsheet,
  Phone,
  GraduationCap,
  Clock,
  Receipt,
  Award,
} from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardContent,
  StatCard,
  AnimatedNumber,
  Badge,
  Modal,
  Select,
  Input,
  PageHero,
  PageSkeleton,
  EmptyState,
  formatINR,
  formatShortINR,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

export default function StudentsPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('students.manage');
  const canAdmit = hasPermission('admissions.manage');
  const canViewFees = hasPermission('fees.view');

  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [batchId, setBatchId] = useState('');
  const [search, setSearch] = useState('');
  const [feeFilter, setFeeFilter] = useState('all');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'

  const [detail, setDetail] = useState(null);
  const [detailTab, setDetailTab] = useState('overview');
  const [editStudent, setEditStudent] = useState(null);

  const loadStudents = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [sRes, bRes] = await Promise.all([
        api.get('/students', { params: { batchId: batchId || undefined, search: search || undefined } }),
        api.get('/institute/batches'),
      ]);
      setStudents(sRes.data.data || []);
      setBatches(bRes.data.data || []);
      if (manual) toast('Student directory synced cleanly');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load students', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [batchId, search]);

  const openProfile = async (id) => {
    try {
      const res = await api.get(`/students/${id}`);
      setDetail(res.data.data);
      setDetailTab('overview');
    } catch {
      toast('Could not load student profile', 'error');
    }
  };

  const saveStudentEdit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/students/${editStudent.id}`, {
        name: editStudent.name,
        phone: editStudent.phone,
        email: editStudent.email,
        batch_id: editStudent.batch_id || null,
        status: editStudent.status,
        school_name: editStudent.school_name,
        address: editStudent.address,
      });
      toast('Student profile updated!');
      setEditStudent(null);
      loadStudents();
    } catch (err) {
      toast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const visibleStudents = students.filter((s) => {
    if (feeFilter === 'all') return true;
    if (feeFilter === 'attention') {
      return Number(s.attendance_pct || 0) < 75 || s.fee_status === 'overdue' || s.fee_status === 'unpaid';
    }
    return (s.fee_status || 'unpaid') === feeFilter;
  });

  const exportCsv = () => {
    const header = ['Enrollment ID,Student Name,Phone,Batch,Parent Name,Parent Phone,Attendance %,Paid INR,Net Fee INR,Fee Status'];
    const rows = visibleStudents.map(
      (s) =>
        `"${s.enrollment_id}","${s.name}","${s.phone || ''}","${s.batch_name || ''}","${s.parent_name || ''}","${s.parent_phone || ''}",${Number(s.attendance_pct || 0)},${Number(s.paid_amount || 0)},${Number(s.net_fee || 0)},"${s.fee_status || 'unpaid'}"`
    );
    const blob = new Blob([[...header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CoachingOS-Students-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    toast(`Exported ${visibleStudents.length} student records to CSV`);
  };

  if (loading) return <PageSkeleton />;

  const totalCount = students.length;
  const avgAttendance = totalCount
    ? Number((students.reduce((sum, s) => sum + Number(s.attendance_pct || 0), 0) / totalCount).toFixed(1))
    : 100;
  const totalNet = students.reduce((sum, s) => sum + Number(s.net_fee || 0), 0);
  const totalPaid = students.reduce((sum, s) => sum + Number(s.paid_amount || 0), 0);
  const feeRecoveryPct = totalNet > 0 ? Math.round((totalPaid / totalNet) * 100) : 100;
  const paidAccounts = students.filter((s) => s.fee_status === 'paid').length;
  const attentionCount = students.filter(
    (s) => Number(s.attendance_pct || 0) < 75 || s.fee_status === 'overdue' || s.fee_status === 'unpaid'
  ).length;

  return (
    <div className="space-y-5">
      <PageHero
        badge="Student 360° Directory"
        icon={Users}
        title="Student Profiles,"
        highlight="Batches & History"
        subtitle="Inspect live attendance percentages, parent WhatsApp contacts, fee balances, rank cards, and complete student timelines."
        pills={[
          { label: 'Active Roster', value: totalCount, className: 'text-cyan-200' },
          { label: 'Active Batches', value: batches.length, className: 'text-emerald-200' },
          { label: 'Fully Paid', value: paidAccounts, className: 'text-amber-200' },
        ]}
        actions={
          <>
            {canAdmit && (
              <Link to="/admissions">
                <Button size="sm" variant="secondary" className="btn-shine shadow-md">
                  <UserPlus className="h-3.5 w-3.5 text-blue-600" /> Admit Student
                </Button>
              </Link>
            )}
            <Button
              size="sm"
              onClick={exportCsv}
              className="bg-white/15 border-white/25 hover:bg-white/25 backdrop-blur-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadStudents(true)}
              disabled={refreshing}
              className="bg-white/12 text-white border-white/25 hover:bg-white/22 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Sync
            </Button>
          </>
        }
        rightPanel={
          <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-4 sm:p-5 shadow-xl space-y-3.5">
            <div className="flex items-center gap-3.5">
              <div className="relative h-14 w-14 shrink-0">
                <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3.5" />
                  <circle
                    cx="18"
                    cy="18"
                    r="15.5"
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray="97.4"
                    strokeDashoffset={97.4 - (97.4 * Math.min(100, feeRecoveryPct)) / 100}
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-white">
                  {feeRecoveryPct}%
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
                  Cohort Fee Recovery
                </div>
                <div className="text-lg font-extrabold text-white truncate">
                  {formatShortINR(totalPaid)} / {formatShortINR(totalNet)}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">
                  Avg Attendance: {avgAttendance}% across roster
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-1.5">
                <span className="text-white/70">Needs Attention:</span>{' '}
                <strong className="text-amber-300">{attentionCount}</strong>
              </div>
              <div className="rounded-xl bg-black/20 border border-white/12 px-3 py-1.5">
                <span className="text-white/70">Shown Now:</span>{' '}
                <strong className="text-cyan-200">{visibleStudents.length}</strong>
              </div>
            </div>
          </div>
        }
      />

      {/* Animated KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Students"
          value={<AnimatedNumber value={totalCount} />}
          subtext={`${batches.length} batches active`}
          icon={Users}
          tone="blue"
          delayClass="stagger-1"
          onClick={() => setFeeFilter('all')}
          rightSlot={<MiniSparkline data={[12, 16, 18, 21, 23, Math.max(24, totalCount)]} color="#2563eb" />}
        />
        <StatCard
          title="Average Attendance"
          value={<AnimatedNumber value={avgAttendance} decimals={1} suffix="%" />}
          subtext={`${students.filter((s) => Number(s.attendance_pct) >= 80).length} above 80%`}
          icon={CalendarCheck}
          tone="emerald"
          delayClass="stagger-2"
          rightSlot={<MiniSparkline data={[79, 82, 84, 83, 86, avgAttendance]} color="#16a34a" />}
        />
        <StatCard
          title="Fee Collected"
          value={<AnimatedNumber value={totalPaid} prefix="₹" />}
          subtext={`${paidAccounts} cleared • ${feeRecoveryPct}% recovered`}
          icon={IndianRupee}
          tone="amber"
          delayClass="stagger-3"
          onClick={() => setFeeFilter('paid')}
          rightSlot={<MiniSparkline data={[150, 240, 320, 410, 490, Math.max(500, Math.round(totalPaid / 1000))]} color="#d97706" />}
        />
        <StatCard
          title="Follow-up Queue"
          value={<AnimatedNumber value={attentionCount} />}
          subtext="Overdue, unpaid or <75% att."
          icon={AlertTriangle}
          tone="rose"
          delayClass="stagger-4"
          onClick={() => setFeeFilter(feeFilter === 'attention' ? 'all' : 'attention')}
          rightSlot={<MiniSparkline data={[9, 8, 7, 6, 6, attentionCount]} color="#e11d48" />}
        />
      </div>

      {/* Filter & View Controls */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name, enrollment ID or phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3 py-2 text-xs focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-56">
              <option value="">All Batches ({batches.length})</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Table View"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                  viewMode === 'table' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                title="Card Grid View"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                  viewMode === 'cards' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Fee Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          {[
            { key: 'all', label: `All (${students.length})` },
            { key: 'paid', label: `Paid (${students.filter((s) => s.fee_status === 'paid').length})` },
            { key: 'partial', label: `Partial (${students.filter((s) => s.fee_status === 'partial').length})` },
            { key: 'overdue', label: `Overdue (${students.filter((s) => s.fee_status === 'overdue').length})` },
            { key: 'unpaid', label: `Unpaid (${students.filter((s) => (s.fee_status || 'unpaid') === 'unpaid').length})` },
            { key: 'attention', label: `Follow-up (${attentionCount})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFeeFilter(f.key)}
              className={`rounded-xl border px-3 py-1 text-[11px] font-semibold cursor-pointer transition-all ${
                feeFilter === f.key
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Empty State */}
      {visibleStudents.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={Users}
            title="No students match your current filter"
            description="Clear the search box or switch the fee/batch filter to inspect more student profiles."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setBatchId('');
                  setFeeFilter('all');
                }}
              >
                Reset All Filters
              </Button>
            }
          />
        </Card>
      ) : viewMode === 'cards' ? (
        /* Animated 3-Column Card Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleStudents.map((s) => {
            const initials = s.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
            const attPct = Math.min(100, Number(s.attendance_pct || 0));
            const net = Number(s.net_fee || 0);
            const paid = Number(s.paid_amount || 0);
            const feePct = net > 0 ? Math.min(100, Math.round((paid / net) * 100)) : 100;
            const barTop =
              s.fee_status === 'paid'
                ? 'from-emerald-500 to-teal-500'
                : s.fee_status === 'overdue'
                ? 'from-rose-500 to-red-500'
                : 'from-amber-500 to-orange-500';
            return (
              <Card key={s.id} interactive className="overflow-hidden flex flex-col justify-between animate-fade-up">
                <div>
                  <div className={`h-1.5 w-full bg-gradient-to-r ${barTop}`} />
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-extrabold flex items-center justify-center text-xs shadow-md shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm truncate">{s.name}</div>
                          <div className="font-mono text-[11px] font-bold text-blue-700 truncate">{s.enrollment_id}</div>
                        </div>
                      </div>
                      <Badge tone={s.fee_status === 'paid' ? 'emerald' : s.fee_status === 'overdue' ? 'rose' : 'amber'}>
                        {s.fee_status || 'unpaid'}
                      </Badge>
                    </div>

                    <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="truncate font-semibold text-slate-800">{s.batch_name || 'Unassigned Batch'}</span>
                        <span className="text-[11px] text-slate-500 shrink-0">{s.phone}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Parent: <strong className="text-slate-700">{s.parent_name || '-'}</strong> • {s.parent_phone || '-'}
                      </div>
                    </div>

                    <div className="space-y-2.5 text-[11px]">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-500 font-medium">Attendance</span>
                          <span className={`font-bold ${attPct >= 80 ? 'text-emerald-700' : attPct >= 65 ? 'text-amber-700' : 'text-rose-700'}`}>
                            {attPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${attPct >= 80 ? 'bg-emerald-500' : attPct >= 65 ? 'bg-amber-500' : 'bg-rose-500'}`}
                            style={{ width: `${attPct}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-500 font-medium">Fee Paid</span>
                          <span className="font-bold text-slate-800">
                            {formatINR(paid)} / {formatINR(net)} ({feePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-700"
                            style={{ width: `${feePct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2">
                  {canManage && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() =>
                        setEditStudent({
                          id: s.id,
                          name: s.name,
                          phone: s.phone,
                          email: s.email || '',
                          batch_id: s.batch_id || '',
                          status: s.status || 'active',
                          school_name: s.school_name || '',
                          address: s.address || '',
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                  )}
                  <Button size="xs" variant="secondary" onClick={() => openProfile(s.id)} className="hover:border-blue-300">
                    <Eye className="h-3.5 w-3.5 text-blue-600" /> View 360°
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Upgraded Interactive Table View */
        <Card className="animate-fade-up">
          <CardContent className="pt-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2.5 pr-3">Enrollment ID</th>
                    <th className="py-2.5 pr-3">Student</th>
                    <th className="py-2.5 pr-3">Batch</th>
                    <th className="py-2.5 pr-3">Parent Contact</th>
                    <th className="py-2.5 pr-3">Attendance</th>
                    <th className="py-2.5 pr-3">Fee Progress</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleStudents.map((s) => {
                    const initials = s.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
                    const attPct = Math.min(100, Number(s.attendance_pct || 0));
                    return (
                      <tr key={s.id} className="group hover:bg-gradient-to-r hover:from-blue-50/50 hover:to-indigo-50/30 transition-all">
                        <td className="py-3.5 pr-3 font-mono font-bold text-blue-700">{s.enrollment_id}</td>
                        <td className="py-3.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center text-[11px] shadow-2xs shrink-0 transition-transform group-hover:scale-105">
                              {initials}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{s.name}</div>
                              <div className="text-[11px] text-slate-500">{s.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 pr-3 text-slate-700 font-medium">{s.batch_name || '-'}</td>
                        <td className="py-3.5 pr-3">
                          <div className="font-medium text-slate-800">{s.parent_name || '-'}</div>
                          <div className="text-[11px] text-slate-500">{s.parent_phone}</div>
                        </td>
                        <td className="py-3.5 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${attPct >= 80 ? 'bg-emerald-500' : attPct >= 65 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                style={{ width: `${attPct}%` }}
                              />
                            </div>
                            <span className="font-semibold text-slate-800">{s.attendance_pct}%</span>
                          </div>
                        </td>
                        <td className="py-3.5 pr-3">
                          <div className="font-bold text-slate-900">{formatShortINR(s.paid_amount)}</div>
                          <div className="text-[10px] text-slate-400">of {formatShortINR(s.net_fee)}</div>
                        </td>
                        <td className="py-3.5 pr-3">
                          <Badge tone={s.fee_status === 'paid' ? 'emerald' : s.fee_status === 'overdue' ? 'rose' : 'amber'}>
                            {s.fee_status || 'unpaid'}
                          </Badge>
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex gap-1.5">
                            {canManage && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() =>
                                  setEditStudent({
                                    id: s.id,
                                    name: s.name,
                                    phone: s.phone,
                                    email: s.email || '',
                                    batch_id: s.batch_id || '',
                                    status: s.status || 'active',
                                    school_name: s.school_name || '',
                                    address: s.address || '',
                                  })
                                }
                              >
                                <Edit3 className="h-3.5 w-3.5" /> Edit
                              </Button>
                            )}
                            <Button size="xs" variant="secondary" onClick={() => openProfile(s.id)} className="hover:border-blue-300">
                              <Eye className="h-3.5 w-3.5 text-blue-600" /> View 360°
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enhanced 360 Student Dossier Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.student?.name || 'Student Profile'}
        subtitle={`${detail?.student?.enrollment_id} • ${detail?.student?.batch_name || 'Unassigned'} (${detail?.student?.timing_label || 'Regular'})`}
        size="xl"
        icon={GraduationCap}
        badge="360° Student Dossier"
      >
        {detail && (() => {
          const st = detail.student;
          const attTot = Number(detail.attendanceSummary?.total_days || 0);
          const attPres = Number(detail.attendanceSummary?.present_days || 0);
          const attPctModal = attTot > 0 ? Math.round((attPres / attTot) * 100) : 100;
          const dueBal = Math.max(0, Number(detail.feeAccount?.net_fee || 0) - Number(detail.feeAccount?.paid_amount || 0));

          return (
            <div className="space-y-5 text-xs">
              {/* Branded Banner Header inside Dossier */}
              <div className="rounded-2xl brand-hero-bg p-5 text-white flex flex-wrap items-center justify-between gap-4 shadow-lg">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 border border-white/25 text-base font-extrabold">
                    {st.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-base font-extrabold">{st.name}</div>
                    <div className="text-[11px] text-white/80 font-mono">
                      {st.enrollment_id} • {st.course_name || 'Course'} • {st.branch_name || 'Main Campus'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-white/15 border border-white/20 px-3 py-1.5 font-semibold">
                    Attendance: <strong className="text-emerald-300">{attPctModal}%</strong>
                  </span>
                  <span className="rounded-xl bg-white/15 border border-white/20 px-3 py-1.5 font-semibold">
                    Balance: <strong className="text-amber-300">{formatINR(dueBal)}</strong>
                  </span>
                </div>
              </div>

              {/* Dossier Tabs */}
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                {[
                  { key: 'overview', label: 'Overview & Parents' },
                  { key: 'fees', label: `Installments & Receipts (${detail.payments?.length || 0})` },
                  { key: 'academics', label: `Results & Timeline (${detail.results?.length || 0})` },
                ].map((dt) => (
                  <button
                    key={dt.key}
                    type="button"
                    onClick={() => setDetailTab(dt.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                      detailTab === dt.key ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {dt.label}
                  </button>
                ))}
              </div>

              {detailTab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/70 border border-blue-100 p-4">
                      <div className="text-blue-700 font-semibold">Course &amp; Branch</div>
                      <div className="font-bold text-slate-900 text-sm mt-1">{st.course_name || '-'}</div>
                      <div className="text-slate-600 mt-0.5">{st.branch_name || '-'} • {st.school_name || 'Coaching'}</div>
                    </div>
                    <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-100 p-4">
                      <div className="text-emerald-700 font-semibold">Attendance Summary</div>
                      <div className="font-bold text-slate-900 text-sm mt-1">
                        {attPres} / {attTot} Present ({attPctModal}%)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        Absent: {detail.attendanceSummary?.absent_days || 0} • Late: {detail.attendanceSummary?.late_days || 0}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/70 border border-amber-100 p-4">
                      <div className="text-amber-700 font-semibold">Fee Account</div>
                      <div className="font-bold text-slate-900 text-sm mt-1">
                        Paid {formatINR(detail.feeAccount?.paid_amount)} / {formatINR(detail.feeAccount?.net_fee)}
                      </div>
                      <Badge className="mt-1" tone={detail.feeAccount?.status === 'paid' ? 'emerald' : 'amber'}>
                        {detail.feeAccount?.status || 'N/A'}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-2">Parents / Guardians</h4>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {detail.parents.length ? detail.parents.map((p) => (
                        <div key={p.id} className="rounded-xl border border-slate-200 p-3 flex justify-between items-center bg-slate-50/60">
                          <div>
                            <div className="font-bold text-slate-900">{p.name} ({p.relationship})</div>
                            <div className="text-slate-500 flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3" /> {p.phone} {p.email ? `• ${p.email}` : ''}
                            </div>
                          </div>
                          <Badge tone="emerald" pulse>WhatsApp Ready</Badge>
                        </div>
                      )) : <p className="text-slate-400">No parent records linked</p>}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'fees' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-amber-600" /> Installment Schedule
                    </h4>
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      {detail.installments?.length ? detail.installments.map((inst) => (
                        <div key={inst.id} className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-slate-900">Installment #{inst.installment_no}</span>
                            <Badge tone={inst.status === 'paid' ? 'emerald' : inst.status === 'overdue' ? 'rose' : 'amber'}>
                              {inst.status}
                            </Badge>
                          </div>
                          <div className="font-extrabold text-slate-900 mt-1">{formatINR(inst.amount)}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Due {new Date(inst.due_date).toLocaleDateString('en-IN')} • Paid {formatINR(inst.paid_amount)}
                          </div>
                        </div>
                      )) : <p className="text-slate-400">No installment schedule generated</p>}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5 text-emerald-600" /> Payment Receipts
                    </h4>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl px-4">
                      {detail.payments?.length ? detail.payments.map((p) => (
                        <div key={p.id} className="py-3 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{formatINR(p.amount)} <span className="font-mono text-blue-700">({p.receipt_no})</span></div>
                            <div className="text-slate-500">{String(p.payment_method).toUpperCase()} • {new Date(p.paid_at).toLocaleDateString('en-IN')}</div>
                          </div>
                          {canViewFees && (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                downloadProtectedFile(`/fees/payments/${p.id}/receipt.pdf`, `Receipt-${p.receipt_no}.pdf`).catch(
                                  () => toast('Failed to download Receipt PDF', 'error')
                                )
                              }
                            >
                              <Download className="h-3.5 w-3.5" /> Receipt PDF
                            </Button>
                          )}
                        </div>
                      )) : <p className="py-4 text-center text-slate-400">No fee payments recorded yet</p>}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'academics' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-purple-600" /> Exam Results &amp; Rank Cards
                    </h4>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl px-4">
                      {detail.results.length ? detail.results.map((r) => (
                        <div key={r.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="font-bold text-slate-900">{r.exam_title}</div>
                            <div className="text-slate-500">Score: {r.total_marks}/{r.max_total_marks} ({r.percentage}%) • Grade {r.grade} • Rank #{r.rank_in_exam}</div>
                          </div>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              downloadProtectedFile(`/exams/${r.exam_id}/students/${st.id}/rank-card.pdf`, `RankCard-${st.enrollment_id}.pdf`).catch(
                                () => toast('Failed to download Rank Card PDF', 'error')
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" /> Rank Card PDF
                          </Button>
                        </div>
                      )) : <p className="py-4 text-center text-slate-400">No published exam results yet</p>}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 mb-2">Student History Timeline</h4>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {detail.history.map((h) => (
                        <div key={h.id} className="flex justify-between rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2.5">
                          <div><span className="font-bold text-slate-800">{h.title}:</span> {h.description}</div>
                          <span className="text-slate-400 shrink-0 ml-2">{new Date(h.created_at).toLocaleDateString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <Modal open={Boolean(editStudent)} onClose={() => setEditStudent(null)} title="Edit Student Profile" icon={Edit3} badge="Update Record">
        {editStudent && (
          <form onSubmit={saveStudentEdit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Student Name *" value={editStudent.name} onChange={(e) => setEditStudent({ ...editStudent, name: e.target.value })} required />
              <Input label="Phone *" value={editStudent.phone} onChange={(e) => setEditStudent({ ...editStudent, phone: e.target.value })} required />
              <Input label="Email" type="email" value={editStudent.email} onChange={(e) => setEditStudent({ ...editStudent, email: e.target.value })} />
              <Select label="Assigned Batch" value={editStudent.batch_id} onChange={(e) => setEditStudent({ ...editStudent, batch_id: e.target.value })}>
                <option value="">Unassigned</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Select label="Status" value={editStudent.status} onChange={(e) => setEditStudent({ ...editStudent, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="alumni">Alumni</option>
                <option value="dropped">Dropped</option>
              </Select>
              <Input label="School Name" value={editStudent.school_name} onChange={(e) => setEditStudent({ ...editStudent, school_name: e.target.value })} />
            </div>
            <Input label="Address" value={editStudent.address} onChange={(e) => setEditStudent({ ...editStudent, address: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditStudent(null)}>Cancel</Button>
              <Button type="submit" className="btn-shine">Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
