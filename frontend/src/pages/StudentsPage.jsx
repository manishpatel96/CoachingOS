import React, { useEffect, useState } from 'react';
import { Users, Search, Eye, Download, Edit3 } from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import { Button, Card, CardContent, Badge, Modal, Select, Input, formatINR } from '../components/ui/Primitives';

export default function StudentsPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('students.manage');
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [editStudent, setEditStudent] = useState(null);

  const loadStudents = async () => {
    try {
      const [sRes, bRes] = await Promise.all([
        api.get('/students', { params: { batchId: batchId || undefined, search: search || undefined } }),
        api.get('/institute/batches'),
      ]);
      setStudents(sRes.data.data);
      setBatches(bRes.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load students', 'error');
    }
  };

  useEffect(() => {
    loadStudents();
  }, [batchId, search]);

  const openProfile = async (id) => {
    try {
      const res = await api.get(`/students/${id}`);
      setDetail(res.data.data);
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Users className="h-4 w-4" />
            </span>
            Student Management ({students.length})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Student profiles, enrollment IDs, batches, parent contacts, fees, results &amp; history
          </p>
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, enrollment ID or phone..."
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2 text-xs focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 focus:outline-none"
          />
        </div>
        <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-60">
          <option value="">All Batches</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </Card>

      <Card>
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
                  <th className="py-2.5 pr-3">Fee Status</th>
                  <th className="py-2.5 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => {
                  const initials = s.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
                  return (
                    <tr key={s.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3 pr-3 font-mono font-bold text-blue-700">{s.enrollment_id}</td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold flex items-center justify-center text-[11px] shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{s.name}</div>
                            <div className="text-[11px] text-slate-500">{s.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-slate-700 font-medium">{s.batch_name || '-'}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-800">{s.parent_name || '-'}</div>
                        <div className="text-[11px] text-slate-500">{s.parent_phone}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${Number(s.attendance_pct) >= 80 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                              style={{ width: `${Math.min(100, s.attendance_pct)}%` }}
                            />
                          </div>
                          <span className="font-semibold text-slate-800">{s.attendance_pct}%</span>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge tone={s.fee_status === 'paid' ? 'emerald' : s.fee_status === 'overdue' ? 'rose' : 'amber'}>
                          {s.fee_status || 'unpaid'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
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
                          <Button size="xs" variant="secondary" onClick={() => openProfile(s.id)}>
                            <Eye className="h-3.5 w-3.5" /> View 360°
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

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.student?.name || 'Student Profile'} subtitle={`${detail?.student?.enrollment_id} • ${detail?.student?.batch_name || ''}`} size="xl">
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/70 border border-blue-100 p-4">
                <div className="text-blue-700 font-semibold">Course &amp; Branch</div>
                <div className="font-bold text-slate-900 text-sm mt-1">{detail.student.course_name}</div>
                <div className="text-slate-600">{detail.student.branch_name}</div>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-100 p-4">
                <div className="text-emerald-700 font-semibold">Attendance Summary</div>
                <div className="font-bold text-slate-900 text-sm mt-1">
                  {detail.attendanceSummary?.present_days || 0} / {detail.attendanceSummary?.total_days || 0} Present
                </div>
                <div className="text-slate-600">Absent: {detail.attendanceSummary?.absent_days || 0} days</div>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/70 border border-amber-100 p-4">
                <div className="text-amber-700 font-semibold">Fee Account</div>
                <div className="font-bold text-slate-900 text-sm mt-1">
                  Paid {formatINR(detail.feeAccount?.paid_amount)} / {formatINR(detail.feeAccount?.net_fee)}
                </div>
                <Badge tone={detail.feeAccount?.status === 'paid' ? 'emerald' : 'amber'}>{detail.feeAccount?.status || 'N/A'}</Badge>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Parents / Guardians</h4>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {detail.parents.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-200 p-3 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-slate-900">{p.name} ({p.relationship})</div>
                      <div className="text-slate-500">{p.phone} • {p.email}</div>
                    </div>
                    <Badge tone="emerald" pulse>WhatsApp Ready</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Exam Results &amp; Rank Cards</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl px-4">
                {detail.results.length ? detail.results.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{r.exam_title}</div>
                      <div className="text-slate-500">Score: {r.total_marks}/{r.max_total_marks} ({r.percentage}%) • Grade {r.grade} • Rank #{r.rank_in_exam}</div>
                    </div>
                    <Button size="xs" variant="outline" onClick={() => downloadProtectedFile(`/exams/${r.exam_id}/students/${detail.student.id}/rank-card.pdf`, `RankCard-${detail.student.enrollment_id}.pdf`)}>
                      <Download className="h-3.5 w-3.5" /> Rank Card PDF
                    </Button>
                  </div>
                )) : <p className="py-4 text-center text-slate-400">No published exam results yet</p>}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Student History Timeline</h4>
              <div className="space-y-2">
                {detail.history.map((h) => (
                  <div key={h.id} className="flex justify-between rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2.5">
                    <div><span className="font-bold text-slate-800">{h.title}:</span> {h.description}</div>
                    <span className="text-slate-400">{new Date(h.created_at).toLocaleDateString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editStudent)} onClose={() => setEditStudent(null)} title="Edit Student Profile">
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
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
