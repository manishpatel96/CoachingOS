import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { GraduationCap, CheckCircle2, ArrowLeft, Sparkles, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { Button, Card, CardContent, Input, Select, Textarea, Badge } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';

export default function PublicAdmissionPage() {
  const { tenantSlug } = useParams();
  const { toast } = useToast();

  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState('admission');
  const [confirmation, setConfirmation] = useState(null);
  const [form, setForm] = useState({
    branch_id: '',
    course_id: '',
    batch_id: '',
    student_name: '',
    student_email: '',
    student_phone: '',
    dob: '2010-05-15',
    gender: 'male',
    school_name: '',
    address: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    notes: '',
  });

  useEffect(() => {
    api
      .get(`/public/${tenantSlug}/info`)
      .then((res) => {
        const d = res.data.data;
        setInfo(d);
        setForm((prev) => ({
          ...prev,
          branch_id: d.branches?.[0]?.id || '',
          course_id: d.courses?.[0]?.id || '',
          batch_id: d.batches?.[0]?.id || '',
        }));
      })
      .catch(() => setInfo({ error: true }));
  }, [tenantSlug]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (mode === 'admission') {
        const res = await api.post(`/public/${tenantSlug}/admission`, form);
        setConfirmation({ type: 'admission', ...res.data.data });
        toast('Online Admission Confirmed!');
      } else {
        const res = await api.post(`/public/${tenantSlug}/enquiry`, {
          student_name: form.student_name,
          parent_name: form.parent_name,
          phone: form.student_phone,
          email: form.student_email,
          course_id: form.course_id,
          notes: form.notes,
        });
        setConfirmation({ type: 'enquiry', ...res.data.data });
        toast('Enquiry submitted!');
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Submission failed', 'error');
    }
  };

  if (info?.error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <p className="text-lg font-bold text-slate-800">Institute portal not found</p>
        <Link to="/login" className="mt-3 text-sm text-blue-600 hover:underline">
          Back to CoachingOS Login
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-10 px-4 animate-fade-up">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-6 text-white shadow-2xl flex flex-wrap items-center justify-between gap-4">
          <div className="animate-orb absolute -top-16 right-10 h-44 w-44 rounded-full bg-white/15 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/18 backdrop-blur border border-white/25 shadow-inner">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold">{info?.institute?.name || 'Loading Institute...'}</h1>
              <p className="text-xs text-blue-100">
                {info?.institute?.city}, {info?.institute?.state} • Online Admission &amp; Enquiry Portal
              </p>
            </div>
          </div>
          <Link to="/login" className="relative z-10">
            <Button variant="secondary" size="sm" className="btn-shine">
              <ArrowLeft className="h-3.5 w-3.5" /> ERP Login
            </Button>
          </Link>
        </div>

        {confirmation ? (
          <Card className="p-8 text-center animate-scale-in">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {confirmation.type === 'admission' ? 'Admission Confirmed!' : 'Enquiry Received!'}
            </h2>
            {confirmation.enrollmentId && (
              <div className="mt-4 inline-block rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 px-8 py-4 shadow-xs">
                <div className="text-xs text-blue-600 font-semibold uppercase tracking-wider">Official Enrollment ID</div>
                <div className="text-2xl font-extrabold text-blue-800 tracking-wide mt-0.5">
                  {confirmation.enrollmentId}
                </div>
              </div>
            )}
            <p className="mt-4 text-sm text-slate-600 max-w-md mx-auto">
              {confirmation.confirmationMessage ||
                'Thank you! Our admission counselor has received your details and sent a WhatsApp confirmation.'}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button onClick={() => setConfirmation(null)} variant="secondary">
                Submit Another Form
              </Button>
              <Link to="/login">
                <Button>Go to Parent / Student Portal</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-blue-600" />
                {mode === 'admission' ? 'Online Admission Application' : 'Quick Course Enquiry'}
              </div>
              <div className="flex rounded-xl bg-slate-200/70 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setMode('admission')}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    mode === 'admission' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Direct Admission
                </button>
                <button
                  type="button"
                  onClick={() => setMode('enquiry')}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    mode === 'enquiry' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Enquiry Only
                </button>
              </div>
            </div>

            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input label="Student Full Name *" value={form.student_name} onChange={(e) => setForm({ ...form, student_name: e.target.value })} required />
                  <Input label="Student Mobile *" value={form.student_phone} onChange={(e) => setForm({ ...form, student_phone: e.target.value })} required />
                  <Input label="Student Email (creates student login)" type="email" value={form.student_email} onChange={(e) => setForm({ ...form, student_email: e.target.value })} />
                  <Select label="Course *" value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
                    {info?.courses?.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} (₹{Number(c.default_fee).toLocaleString('en-IN')})</option>
                    ))}
                  </Select>

                  {mode === 'admission' && (
                    <>
                      <Select label="Preferred Branch" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
                        {info?.branches?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </Select>
                      <Select label="Batch" value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                        {info?.batches?.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.timing_label})</option>)}
                      </Select>
                    </>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Parent / Guardian Details</h4>
                    <Badge tone="emerald"><ShieldCheck className="h-3 w-3" /> Instant WhatsApp Confirmation</Badge>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <Input label="Parent Name *" value={form.parent_name} onChange={(e) => setForm({ ...form, parent_name: e.target.value })} required={mode === 'admission'} />
                    <Input label="Parent WhatsApp Phone *" value={form.parent_phone} onChange={(e) => setForm({ ...form, parent_phone: e.target.value })} required={mode === 'admission'} />
                    <Input label="Parent Email (creates parent login)" type="email" value={form.parent_email} onChange={(e) => setForm({ ...form, parent_email: e.target.value })} />
                  </div>
                </div>

                {mode === 'admission' ? (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input label="School / College Name" value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} />
                    <Input label="Residential Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                ) : (
                  <Textarea label="Questions / Preferred Timings" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                )}

                <div className="pt-2 flex justify-end">
                  <Button type="submit" size="lg">
                    {mode === 'admission' ? 'Confirm Admission & Generate Enrollment ID' : 'Submit Enquiry'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
