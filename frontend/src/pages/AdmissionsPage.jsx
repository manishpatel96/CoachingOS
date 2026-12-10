import React, { useEffect, useState } from 'react';
import { UserPlus, Calendar, Phone, Plus, ExternalLink, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  Textarea,
  PageHero,
  PageSkeleton,
} from '../components/ui/Primitives';

export default function AdmissionsPage() {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const canManage = hasPermission('admissions.manage');

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('enquiries');
  const [stageFilter, setStageFilter] = useState('all');
  const [enquiries, setEnquiries] = useState([]);
  const [visits, setVisits] = useState([]);
  const [branches, setBranches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [feePlans, setFeePlans] = useState([]);

  const [enqOpen, setEnqOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [admitOpen, setAdmitOpen] = useState(false);

  const [enqForm, setEnqForm] = useState({ student_name: '', parent_name: '', phone: '', source: 'walk_in', notes: '' });
  const [visitForm, setVisitForm] = useState({
    parent_name: '',
    student_name: '',
    phone: '',
    visit_date: new Date().toISOString().slice(0, 16),
    purpose: 'Admission Counseling',
    follow_up_date: '',
    notes: '',
  });
  const [admitForm, setAdmitForm] = useState({
    student_name: '',
    student_phone: '',
    student_email: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    branch_id: '',
    course_id: '',
    batch_id: '',
    fee_plan_id: '',
    discount_amount: 0,
    enquiry_id: null,
  });

  const loadData = async () => {
    try {
      const [eRes, vRes, brRes, cRes, btRes, fpRes] = await Promise.all([
        api.get('/admissions/enquiries'),
        api.get('/admissions/visits'),
        api.get('/institute/branches'),
        api.get('/institute/courses'),
        api.get('/institute/batches'),
        api.get('/fees/plans').catch(() => ({ data: { data: [] } })),
      ]);
      setEnquiries(eRes.data.data);
      setVisits(vRes.data.data);
      setBranches(brRes.data.data);
      setCourses(cRes.data.data);
      setBatches(btRes.data.data);
      setFeePlans(fpRes.data.data || []);

      setAdmitForm((prev) => ({
        ...prev,
        branch_id: prev.branch_id || brRes.data.data?.[0]?.id || '',
        course_id: prev.course_id || cRes.data.data?.[0]?.id || '',
        batch_id: prev.batch_id || btRes.data.data?.[0]?.id || '',
        fee_plan_id: prev.fee_plan_id || fpRes.data.data?.[0]?.id || '',
      }));
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load admissions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const createEnquiry = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admissions/enquiries', enqForm);
      toast('Enquiry logged!');
      setEnqOpen(false);
      setEnqForm({ student_name: '', parent_name: '', phone: '', source: 'walk_in', notes: '' });
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const createVisit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admissions/visits', visitForm);
      toast('Parent visit scheduled!');
      setVisitOpen(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const updateVisitStatus = async (id, status, outcome = '') => {
    try {
      await api.patch(`/admissions/visits/${id}`, { status, outcome: outcome || undefined });
      toast(`Visit marked ${status}`);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not update visit', 'error');
    }
  };

  const updateEnquiryStatus = async (id, status) => {
    try {
      await api.patch(`/admissions/enquiries/${id}`, { status });
      toast(`Enquiry moved to ${status.replace('_', ' ')}`);
      loadData();
    } catch {
      toast('Could not update enquiry status', 'error');
    }
  };

  const confirmAdmission = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admissions/admit', admitForm);
      toast(`Admission Confirmed! Enrollment ID: ${res.data.data.enrollmentId}`);
      setAdmitOpen(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Admission failed', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const stages = ['all', 'new', 'visit_scheduled', 'demo_attended', 'admitted'];
  const filteredEnquiries = stageFilter === 'all' ? enquiries : enquiries.filter((e) => e.status === stageFilter);

  return (
    <div className="space-y-5">
      <PageHero
        badge="Lead & Enrollment Pipeline"
        icon={UserPlus}
        title="Admissions, Enquiries"
        highlight="& Parent Visits"
        subtitle="Track walk-in, website & Instagram leads, manage parent counseling visits, and generate instant enrollment IDs."
        pills={[
          { label: 'Enquiries', value: enquiries.length, className: 'text-cyan-200' },
          { label: 'Scheduled Visits', value: visits.filter((v) => v.status === 'scheduled').length, className: 'text-amber-200' },
          { label: 'Admitted', value: enquiries.filter((e) => e.status === 'admitted').length, className: 'text-emerald-200' },
        ]}
        actions={
          <>
            {user?.tenant?.slug && (
              <a href={`/apply/${user.tenant.slug}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="secondary">
                  <ExternalLink className="h-3.5 w-3.5 text-blue-600" /> Public Online Form
                </Button>
              </a>
            )}
            {canManage && (
              <>
                <Button size="sm" onClick={() => setEnqOpen(true)} className="bg-white/18 hover:bg-white/28 border-white/25 backdrop-blur-xs">
                  <Plus className="h-3.5 w-3.5" /> New Enquiry
                </Button>
                <Button size="sm" onClick={() => setVisitOpen(true)} className="bg-white/18 hover:bg-white/28 border-white/25 backdrop-blur-xs">
                  <Calendar className="h-3.5 w-3.5" /> Schedule Visit
                </Button>
                <Button size="sm" onClick={() => setAdmitOpen(true)} className="btn-shine shadow-lg">
                  <UserPlus className="h-3.5 w-3.5" /> Confirm Admission
                </Button>
              </>
            )}
          </>
        }
      />

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'enquiries', label: `Enquiries (${enquiries.length})`, icon: Phone },
          { key: 'visits', label: `Parent Visits (${visits.length})`, icon: Calendar },
        ]}
      />

      {tab === 'enquiries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {stages.map((st) => {
              const cnt = st === 'all' ? enquiries.length : enquiries.filter((e) => e.status === st).length;
              return (
                <button
                  key={st}
                  onClick={() => setStageFilter(st)}
                  className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold capitalize transition-all cursor-pointer ${
                    stageFilter === st
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {st.replace('_', ' ')} ({cnt})
                </button>
              );
            })}
          </div>

          <Card>
            <CardHeader><CardTitle>Admission Enquiries Pipeline</CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 pr-3">Student &amp; Parent</th>
                      <th className="py-2 pr-3">Phone</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Course</th>
                      <th className="py-2 pr-3">Notes</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEnquiries.map((e) => (
                      <tr key={e.id} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-slate-900">{e.student_name}</div>
                          <div className="text-[11px] text-slate-500">{e.parent_name || e.instagram_username || '-'}</div>
                        </td>
                        <td className="py-3 pr-3 font-mono">{e.phone}</td>
                        <td className="py-3 pr-3">
                          <Badge tone={e.source === 'instagram' ? 'purple' : e.source === 'website' ? 'blue' : 'slate'}>
                            {e.source.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">{e.course_name || 'General'}</td>
                        <td className="py-3 pr-3 max-w-xs truncate text-slate-600">{e.notes}</td>
                        <td className="py-3 pr-3">
                          {canManage ? (
                            <select
                              value={e.status}
                              onChange={(ev) => updateEnquiryStatus(e.id, ev.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium capitalize cursor-pointer"
                            >
                              {['new', 'contacted', 'visit_scheduled', 'demo_attended', 'admitted', 'lost'].map((st) => (
                                <option key={st} value={st}>{st.replace('_', ' ')}</option>
                              ))}
                            </select>
                          ) : (
                            <Badge tone={e.status === 'admitted' ? 'emerald' : 'amber'}>{e.status.replace('_', ' ')}</Badge>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {canManage && e.status !== 'admitted' && (
                            <Button
                              size="xs"
                              onClick={() => {
                                setAdmitForm((prev) => ({
                                  ...prev,
                                  student_name: e.student_name,
                                  student_phone: e.phone === 'Instagram DM Pending' ? '' : e.phone,
                                  parent_name: e.parent_name || '',
                                  parent_phone: e.phone === 'Instagram DM Pending' ? '' : e.phone,
                                  enquiry_id: e.id,
                                }));
                                setAdmitOpen(true);
                              }}
                            >
                              Convert to Admission
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'visits' && (
        <div className="grid md:grid-cols-2 gap-4">
          {visits.map((v) => (
            <Card key={v.id} interactive className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    {v.parent_name} {v.student_name ? `— ${v.student_name}` : ''}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {v.purpose} • {v.phone}
                  </div>
                  <div className="text-xs text-blue-700 font-medium mt-1">
                    Scheduled: {new Date(v.visit_date).toLocaleString('en-IN')}
                  </div>
                  {v.outcome && <div className="text-xs text-emerald-700 mt-1.5 font-medium">Outcome: {v.outcome}</div>}
                </div>
                <Badge tone={v.status === 'completed' || v.status === 'converted' ? 'emerald' : 'blue'}>
                  {v.status.replace('_', ' ')}
                </Badge>
              </div>
              {canManage && v.status === 'scheduled' && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                  <Button size="xs" variant="emerald" onClick={() => updateVisitStatus(v.id, 'completed')}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={enqOpen} onClose={() => setEnqOpen(false)} title="Log New Enquiry" icon={Phone} badge="Lead Capture">
        <form onSubmit={createEnquiry} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Student Name *" value={enqForm.student_name} onChange={(e) => setEnqForm({ ...enqForm, student_name: e.target.value })} required />
            <Input label="Parent Name" value={enqForm.parent_name} onChange={(e) => setEnqForm({ ...enqForm, parent_name: e.target.value })} />
            <Input label="Phone *" value={enqForm.phone} onChange={(e) => setEnqForm({ ...enqForm, phone: e.target.value })} required />
            <Select label="Source" value={enqForm.source} onChange={(e) => setEnqForm({ ...enqForm, source: e.target.value })}>
              <option value="walk_in">Walk-in</option>
              <option value="website">Website</option>
              <option value="instagram">Instagram</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="call">Phone Call</option>
              <option value="referral">Referral</option>
            </Select>
            <Select label="Course Interested" value={enqForm.course_id || ''} onChange={(e) => setEnqForm({ ...enqForm, course_id: e.target.value })}>
              <option value="">General / Undecided</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <Textarea label="Counseling Notes" value={enqForm.notes} onChange={(e) => setEnqForm({ ...enqForm, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEnqOpen(false)}>Cancel</Button>
            <Button type="submit">Save Enquiry</Button>
          </div>
        </form>
      </Modal>

      <Modal open={visitOpen} onClose={() => setVisitOpen(false)} title="Schedule Parent Visit" icon={Calendar} badge="Counseling">
        <form onSubmit={createVisit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Parent Name *" value={visitForm.parent_name} onChange={(e) => setVisitForm({ ...visitForm, parent_name: e.target.value })} required />
            <Input label="Student Name" value={visitForm.student_name} onChange={(e) => setVisitForm({ ...visitForm, student_name: e.target.value })} />
            <Input label="Phone *" value={visitForm.phone} onChange={(e) => setVisitForm({ ...visitForm, phone: e.target.value })} required />
            <Input label="Visit Date & Time *" type="datetime-local" value={visitForm.visit_date} onChange={(e) => setVisitForm({ ...visitForm, visit_date: e.target.value })} required />
          </div>
          <Input label="Purpose *" value={visitForm.purpose} onChange={(e) => setVisitForm({ ...visitForm, purpose: e.target.value })} required />
          <Textarea label="Notes" value={visitForm.notes} onChange={(e) => setVisitForm({ ...visitForm, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVisitOpen(false)}>Cancel</Button>
            <Button type="submit">Schedule Visit</Button>
          </div>
        </form>
      </Modal>

      <Modal open={admitOpen} onClose={() => setAdmitOpen(false)} title="Confirm Student Admission" subtitle="Generates Enrollment ID, Parent & Student portal logins, and Fee Installment schedule" icon={UserPlus} badge="Instant Enrollment">
        <form onSubmit={confirmAdmission} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Student Name *" value={admitForm.student_name} onChange={(e) => setAdmitForm({ ...admitForm, student_name: e.target.value })} required />
            <Input label="Student Phone *" value={admitForm.student_phone} onChange={(e) => setAdmitForm({ ...admitForm, student_phone: e.target.value })} required />
            <Input label="Student Email (optional login)" type="email" value={admitForm.student_email} onChange={(e) => setAdmitForm({ ...admitForm, student_email: e.target.value })} />
            <Select label="Branch *" value={admitForm.branch_id} onChange={(e) => setAdmitForm({ ...admitForm, branch_id: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Select label="Course *" value={admitForm.course_id} onChange={(e) => setAdmitForm({ ...admitForm, course_id: e.target.value })}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select label="Batch *" value={admitForm.batch_id} onChange={(e) => setAdmitForm({ ...admitForm, batch_id: e.target.value })}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Select label="Fee Plan" value={admitForm.fee_plan_id} onChange={(e) => setAdmitForm({ ...admitForm, fee_plan_id: e.target.value })}>
              <option value="">Default Course Fee</option>
              {feePlans.map((fp) => <option key={fp.id} value={fp.id}>{fp.name} (₹{fp.total_amount})</option>)}
            </Select>
            <Input label="Discount (INR)" type="number" value={admitForm.discount_amount} onChange={(e) => setAdmitForm({ ...admitForm, discount_amount: e.target.value })} />
          </div>
          <div className="pt-2 border-t border-slate-100 grid sm:grid-cols-3 gap-3">
            <Input label="Parent Name *" value={admitForm.parent_name} onChange={(e) => setAdmitForm({ ...admitForm, parent_name: e.target.value })} required />
            <Input label="Parent Phone *" value={admitForm.parent_phone} onChange={(e) => setAdmitForm({ ...admitForm, parent_phone: e.target.value })} required />
            <Input label="Parent Email (optional login)" type="email" value={admitForm.parent_email} onChange={(e) => setAdmitForm({ ...admitForm, parent_email: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAdmitOpen(false)}>Cancel</Button>
            <Button type="submit">Confirm &amp; Enroll Student</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
