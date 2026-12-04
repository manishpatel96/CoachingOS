import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  IndianRupee,
  Plus,
  Activity,
  Receipt,
  LifeBuoy,
  CheckCircle2,
  ExternalLink,
  Brain,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  StatCard,
  AnimatedNumber,
  PageSkeleton,
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  formatINR,
} from '../components/ui/Primitives';

export default function SuperAdminDashboard() {
  const { toast } = useToast();
  const [tab, setTab] = useState('institutes');
  const [overview, setOverview] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    city: 'Ahmedabad',
    state: 'Gujarat',
    plan: 'growth',
    status: 'active',
    setup_fee: 5000,
    monthly_support_fee: 500,
    primary_color: '#2563eb',
    ownerName: '',
    ownerEmail: '',
    ownerPassword: '',
  });
  const [invForm, setInvForm] = useState({
    tenant_id: '',
    billing_type: 'monthly_support',
    title: 'Monthly Maintenance & AI Test Support',
    amount: 500,
    due_date: new Date().toISOString().slice(0, 10),
  });

  const loadData = async () => {
    try {
      const [ovRes, tRes, iRes, tkRes, plRes] = await Promise.all([
        api.get('/platform/overview'),
        api.get('/platform/tenants'),
        api.get('/platform/invoices'),
        api.get('/platform/tickets'),
        api.get('/platform/plans'),
      ]);
      setOverview(ovRes.data.data);
      const tList = tRes.data.data || [];
      setTenants(tList);
      setInvoices(iRes.data.data || []);
      setTickets(tkRes.data.data || []);
      setPlans(plRes.data.data || []);
      if (tList[0] && !invForm.tenant_id) {
        setInvForm((p) => ({ ...p, tenant_id: tList[0].id }));
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load platform data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    try {
      await api.post('/platform/tenants', form);
      toast('Institute onboarded with White-Label Test App & Setup/Support invoices!');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Creation failed', 'error');
    }
  };

  const updateTenant = async (id, patch) => {
    await api.patch(`/platform/tenants/${id}`, patch);
    toast('Institute updated');
    loadData();
  };

  const [verifyInv, setVerifyInv] = useState(null);
  const [verifyForm, setVerifyForm] = useState({ payment_ref: '', payment_method: 'bank_transfer' });

  const markInvoicePaid = async (e) => {
    e.preventDefault();
    if (!verifyInv) return;
    try {
      await api.patch(`/platform/invoices/${verifyInv.id}/pay`, verifyForm);
      toast('Invoice verified and marked paid!');
      setVerifyInv(null);
      setVerifyForm({ payment_ref: '', payment_method: 'bank_transfer' });
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Verification failed', 'error');
    }
  };

  const createInvoice = async (e) => {
    e.preventDefault();
    try {
      await api.post('/platform/invoices', invForm);
      toast('SaaS invoice created!');
      setInvOpen(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const resolveTicket = async (id, status) => {
    await api.patch(`/platform/tickets/${id}`, {
      status,
      resolution_notes: status === 'resolved' ? 'Resolved by Platform Support Team' : 'In progress',
    });
    toast(`Ticket marked ${status}`);
    loadData();
  };

  if (loading) return <PageSkeleton />;
  const stats = overview?.stats || {};

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="indigo" className="bg-white/10 text-blue-200 border-white/15 mb-2">
            CoachingOS SaaS Business Control Plane
          </Badge>
          <h1 className="text-2xl font-extrabold tracking-tight">Super Admin — Institutes, AI Tests &amp; Revenue</h1>
          <p className="text-xs text-blue-200 mt-0.5">
            White-label institute onboarding (Setup + Monthly Support billing), AI Test volume, and support tickets
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="shadow-lg">
          <Plus className="h-4 w-4" /> Onboard Coaching Institute
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Coaching Institutes"
          value={<AnimatedNumber value={stats.totalTenants || 0} />}
          subtext={`${stats.activeTenants || 0} active • ${stats.trialTenants || 0} trial`}
          icon={Building2}
          tone="blue"
          delayClass="stagger-1"
        />
        <StatCard
          title="SaaS Setup + Support Rev"
          value={<AnimatedNumber value={stats.saasRevenueCollected || 0} prefix="₹" />}
          subtext={`Pending: ${formatINR(stats.saasRevenuePending)} • MRR: ${formatINR(stats.projectedMrr)}`}
          icon={IndianRupee}
          tone="emerald"
          delayClass="stagger-2"
        />
        <StatCard
          title="AI Online Tests & Students"
          value={<AnimatedNumber value={stats.totalOnlineTests || 0} />}
          subtext={`${stats.totalStudents || 0} students across tenants`}
          icon={Brain}
          tone="purple"
          delayClass="stagger-3"
        />
        <StatCard
          title="Open Support Tickets"
          value={<AnimatedNumber value={stats.openSupportTickets || 0} />}
          subtext="Maintenance & branding SLA"
          icon={LifeBuoy}
          tone="amber"
          delayClass="stagger-4"
        />
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'institutes', label: `Institutes (${tenants.length})`, icon: Building2 },
          { key: 'billing', label: `SaaS Billing & Invoices (${invoices.length})`, icon: Receipt },
          { key: 'tickets', label: `Support & Maintenance (${tickets.length})`, icon: LifeBuoy },
          { key: 'plans', label: 'SaaS Packages', icon: Users },
        ]}
      />

      {tab === 'institutes' && (
        <Card>
          <CardHeader><CardTitle>Onboarded Coaching Institutes &amp; White-Label Apps</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2.5 pr-4">Institute &amp; White-Label App</th>
                    <th className="py-2.5 pr-4">Setup / Monthly</th>
                    <th className="py-2.5 pr-4">Students / Tests</th>
                    <th className="py-2.5 pr-4">Plan</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tenants.map((t) => (
                    <tr key={t.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3 pr-4">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full inline-block" style={{ backgroundColor: t.primary_color || '#2563eb' }} />
                          {t.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>/{t.slug} • {t.city}</span>
                          <a href={`/app/${t.slug}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-0.5 font-semibold">
                            Test App <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-slate-800">
                        {formatINR(t.setup_fee)} + {formatINR(t.monthly_support_fee)}/mo
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{t.student_count} students • {t.test_count} AI tests</td>
                      <td className="py-3 pr-4">
                        <select value={t.plan} onChange={(e) => updateTenant(t.id, { plan: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white">
                          <option value="starter">Starter</option>
                          <option value="growth">Growth</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge pulse={t.status === 'active'} tone={t.status === 'active' ? 'emerald' : t.status === 'trial' ? 'amber' : 'rose'}>
                          {t.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {t.status !== 'active' && <Button size="xs" variant="emerald" onClick={() => updateTenant(t.id, { status: 'active' })}>Activate</Button>}
                          {t.status !== 'suspended' && <Button size="xs" variant="danger" onClick={() => updateTenant(t.id, { status: 'suspended' })}>Suspend</Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'billing' && (
        <Card>
          <CardHeader>
            <CardTitle>Platform Setup &amp; Monthly Support Invoices</CardTitle>
            <Button size="xs" onClick={() => setInvOpen(true)}><Plus className="h-3.5 w-3.5" /> Generate Invoice</Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Institute</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3 font-mono font-bold text-blue-700">{inv.invoice_no}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{inv.tenant_name}</td>
                      <td className="py-2.5 pr-3">{inv.title}</td>
                      <td className="py-2.5 pr-3 font-extrabold text-slate-900">{formatINR(inv.amount)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={inv.status === 'paid' ? 'emerald' : inv.status === 'pending_verification' ? 'blue' : 'amber'}>
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {inv.status !== 'paid' ? (
                          <Button
                            size="xs"
                            variant="emerald"
                            onClick={() => {
                              setVerifyInv(inv);
                              setVerifyForm({
                                payment_ref: inv.payment_ref || '',
                                payment_method: inv.payment_method || 'bank_transfer',
                              });
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Verify Paid
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">{inv.payment_ref}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'tickets' && (
        <Card>
          <CardHeader><CardTitle>Institute Support &amp; Maintenance Requests</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {tickets.map((tk) => (
              <div key={tk.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{tk.subject}</span>
                    <Badge tone="blue">{tk.category}</Badge>
                    <Badge tone={tk.priority === 'urgent' || tk.priority === 'high' ? 'rose' : 'amber'}>{tk.priority}</Badge>
                  </div>
                  <div className="text-slate-600 mt-1">{tk.tenant_name} • {tk.description}</div>
                  {tk.resolution_notes && <div className="text-emerald-700 mt-1 font-medium">Resolution: {tk.resolution_notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={tk.status === 'resolved' || tk.status === 'closed' ? 'emerald' : 'amber'}>{tk.status.replace('_', ' ')}</Badge>
                  {tk.status !== 'resolved' && (
                    <Button size="xs" variant="emerald" onClick={() => resolveTicket(tk.id, 'resolved')}>Resolve</Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'plans' && (
        <div className="grid sm:grid-cols-3 gap-4">
          {plans.map((p) => (
            <Card key={p.id} interactive className="p-5 space-y-2">
              <Badge tone="indigo">{p.slug}</Badge>
              <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
              <div className="text-xs text-slate-600">
                Setup Fee: <strong className="text-slate-900">{formatINR(p.setup_fee)}</strong> • Support: <strong className="text-emerald-700">{formatINR(p.monthly_support_fee)}/mo</strong>
              </div>
              <div className="text-xs text-slate-500">Up to {p.max_students} students • {p.ai_credits_monthly} AI questions/mo</div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-blue-600" /> Recent Platform Audit Logs</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100 text-xs">
          {overview?.recentLogs?.map((log) => (
            <div key={log.id} className="py-2 flex items-center justify-between">
              <div><span className="font-bold text-slate-900">{log.action}</span> <span className="text-slate-500">• {log.actor_name || 'System'} ({log.tenant_name || 'Platform'})</span></div>
              <span className="text-slate-400">{new Date(log.created_at).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Onboard New Coaching Institute" subtitle="Provisions White-Label Test App, RBAC, Owner account & Setup/Support invoices">
        <form onSubmit={handleCreateTenant} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Institute Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <Input label="Institute Email *" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <Input label="Brand Color" type="color" value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} />
            <Input label="One-Time Setup Fee (INR)" type="number" value={form.setup_fee} onChange={(e) => setForm({ ...form, setup_fee: e.target.value })} />
            <Input label="Monthly Support Fee (INR)" type="number" value={form.monthly_support_fee} onChange={(e) => setForm({ ...form, monthly_support_fee: e.target.value })} />
          </div>
          <div className="pt-2 border-t border-slate-100 grid sm:grid-cols-3 gap-3">
            <Input label="Owner Name *" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required />
            <Input label="Owner Email *" type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} required />
            <Input label="Owner Password *" type="password" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Onboard Institute</Button>
          </div>
        </form>
      </Modal>

      <Modal open={invOpen} onClose={() => setInvOpen(false)} title="Generate SaaS Invoice" size="sm">
        <form onSubmit={createInvoice} className="space-y-3">
          <Select label="Institute" value={invForm.tenant_id} onChange={(e) => setInvForm({ ...invForm, tenant_id: e.target.value })}>
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select label="Billing Type" value={invForm.billing_type} onChange={(e) => setInvForm({ ...invForm, billing_type: e.target.value })}>
            <option value="monthly_support">Monthly Support (₹500)</option>
            <option value="setup_fee">One-Time Setup (₹5,000)</option>
            <option value="plan_upgrade">Plan Upgrade</option>
          </Select>
          <Input label="Title" value={invForm.title} onChange={(e) => setInvForm({ ...invForm, title: e.target.value })} required />
          <Input label="Amount (INR)" type="number" value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: e.target.value })} required />
          <Input label="Due Date" type="date" value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} required />
          <Button type="submit" className="w-full">Create Invoice</Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(verifyInv)}
        onClose={() => setVerifyInv(null)}
        title="Verify SaaS Invoice Payment"
        subtitle={verifyInv ? `${verifyInv.invoice_no} • ${verifyInv.tenant_name}` : ''}
        size="sm"
      >
        <form onSubmit={markInvoicePaid} className="space-y-3">
          <Select
            label="Payment Method"
            value={verifyForm.payment_method}
            onChange={(e) => setVerifyForm({ ...verifyForm, payment_method: e.target.value })}
          >
            <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
            <option value="upi">Verified UPI</option>
            <option value="razorpay">Razorpay Settlement</option>
            <option value="cheque">Cheque</option>
          </Select>
          <Input
            label="Verified Transaction / UTR Reference *"
            placeholder="Min 6 characters"
            value={verifyForm.payment_ref}
            onChange={(e) => setVerifyForm({ ...verifyForm, payment_ref: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setVerifyInv(null)}>Cancel</Button>
            <Button type="submit" variant="emerald">Confirm Verified Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
