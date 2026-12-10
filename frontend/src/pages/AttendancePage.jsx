import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckCheck, Bell } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, Select, Tabs, PageHero, EmptyState } from '../components/ui/Primitives';

export default function AttendancePage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('attendance.manage');

  const [tab, setTab] = useState('daily');
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [roster, setRoster] = useState([]);
  const [notifyAbsent, setNotifyAbsent] = useState(true);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [monthlyRows, setMonthlyRows] = useState([]);

  useEffect(() => {
    api
      .get('/institute/batches')
      .then((res) => {
        setBatches(res.data.data || []);
        if (res.data.data?.[0]) setBatchId(String(res.data.data[0].id));
      })
      .catch(() => toast('Failed to load batches', 'error'));
  }, []);

  const loadDaily = async () => {
    if (!batchId) return;
    try {
      const res = await api.get('/attendance', { params: { batchId, date } });
      setRoster((res.data.data.roster || []).map((r) => ({ ...r, status: r.status || 'present' })));
    } catch {
      toast('Failed to load batch roster', 'error');
    }
  };

  const loadMonthly = async () => {
    try {
      const res = await api.get('/attendance/monthly', { params: { batchId: batchId || undefined, month } });
      setMonthlyRows(res.data.data.students || []);
    } catch {
      toast('Failed to load monthly report', 'error');
    }
  };

  useEffect(() => {
    if (tab === 'daily') loadDaily();
    else loadMonthly();
  }, [batchId, date, month, tab]);

  const setStatus = (studentId, status) => {
    setRoster((prev) => prev.map((r) => (r.student_id === studentId ? { ...r, status } : r)));
  };

  const markAllPresent = () => setRoster((prev) => prev.map((r) => ({ ...r, status: 'present' })));

  const saveAttendance = async () => {
    try {
      const res = await api.post('/attendance/mark', {
        batch_id: Number(batchId),
        attendance_date: date,
        notify_absent_parents: notifyAbsent,
        entries: roster.map((r) => ({ student_id: r.student_id, status: r.status })),
      });
      toast(
        `Attendance saved for ${res.data.data.markedCount} students! ${
          res.data.data.absentAlertsSent ? `${res.data.data.absentAlertsSent} Absent Alert(s) sent to Parents.` : ''
        }`
      );
      loadDaily();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save attendance', 'error');
    }
  };

  const counts = {
    present: roster.filter((r) => r.status === 'present').length,
    absent: roster.filter((r) => r.status === 'absent').length,
    late: roster.filter((r) => r.status === 'late').length,
    leave: roster.filter((r) => r.status === 'leave').length,
  };

  return (
    <div className="space-y-5">
      <PageHero
        badge="Daily Register & Parent Alerts"
        icon={CalendarCheck}
        title="Batch Attendance"
        highlight="& Absent Notifications"
        subtitle="Mark daily student attendance in one click and automatically send WhatsApp/SMS absence alerts to parents."
        pills={
          tab === 'daily'
            ? [
                { label: 'Present', value: counts.present, className: 'text-emerald-200' },
                { label: 'Absent', value: counts.absent, className: 'text-rose-200' },
                { label: 'Late', value: counts.late, className: 'text-amber-200' },
                { label: 'Leave', value: counts.leave, className: 'text-cyan-200' },
              ]
            : [{ label: 'Tracked Students', value: monthlyRows.length, className: 'text-emerald-200' }]
        }
      />

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'daily', label: 'Daily Attendance Register' },
          { key: 'monthly', label: 'Monthly Attendance Report' },
        ]}
      />

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-60">
            {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
          {tab === 'daily' ? (
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          ) : (
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          )}
        </div>

        {tab === 'daily' && canManage && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5">
              <input type="checkbox" checked={notifyAbsent} onChange={(e) => setNotifyAbsent(e.target.checked)} className="rounded border-slate-300" />
              <Bell className="h-3.5 w-3.5 text-amber-600" /> Auto-Notify Absent Parents
            </label>
            <Button size="sm" variant="secondary" onClick={markAllPresent}>
              <CheckCheck className="h-4 w-4 text-emerald-600" /> Mark All Present
            </Button>
            <Button size="sm" onClick={saveAttendance}>Save Attendance</Button>
          </div>
        )}
      </Card>

      {tab === 'daily' ? (
        <Card>
          <CardHeader><CardTitle>Batch Roster ({roster.length} Students)</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {roster.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title={batches.length === 0 ? 'No batches created yet' : 'No students enrolled in this batch yet'}
                description="Create a batch or admit students to begin marking daily register attendance."
              />
            ) : (
              roster.map((r) => (
              <div key={r.student_id} className="py-3 px-2 rounded-xl hover:bg-blue-50/30 transition-colors flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {r.student_name} <span className="font-mono text-blue-600">({r.enrollment_id})</span>
                  </div>
                  <div className="text-slate-500">Parent: {r.parent_name || '-'} • {r.parent_phone}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {['present', 'absent', 'late', 'leave'].map((st) => (
                    <button
                      key={st}
                      disabled={!canManage}
                      onClick={() => setStatus(r.student_id, st)}
                      className={`px-3.5 py-1.5 rounded-xl capitalize font-semibold border text-xs cursor-pointer transition-all duration-150 active:scale-95 ${
                        r.status === st
                          ? st === 'present'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-500/20'
                            : st === 'absent'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-500/20'
                            : st === 'late'
                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20'
                            : 'bg-slate-600 text-white border-slate-600 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Monthly Attendance Summary ({month})</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Enrollment ID</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Present</th>
                    <th className="py-2 pr-3">Absent</th>
                    <th className="py-2 pr-3">Leave</th>
                    <th className="py-2">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyRows.map((m) => (
                    <tr key={m.student_id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700">{m.enrollment_id}</td>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">{m.student_name}</td>
                      <td className="py-2.5 pr-3 text-emerald-700 font-bold">{m.present_days}</td>
                      <td className="py-2.5 pr-3 text-rose-600 font-bold">{m.absent_days}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{m.leave_days}</td>
                      <td className="py-2.5">
                        <Badge tone={Number(m.attendance_pct) >= 85 ? 'emerald' : 'amber'}>{m.attendance_pct}%</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
