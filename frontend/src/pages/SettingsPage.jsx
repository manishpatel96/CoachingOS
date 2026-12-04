import React, { useEffect, useState } from 'react';
import { Settings, Users, Shield, Plus, Palette, Receipt, LifeBuoy, ExternalLink, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, Tabs, Modal, Input, Select, Textarea, formatINR } from '../components/ui/Primitives';

export default function SettingsPage() {
  const { toast } = useToast();
  const { hasPermission, refreshMe } = useAuth();

  const [tab, setTab] = useState('branding');
  const [tenant, setTenant] = useState(null);
  const [geminiKey, setGeminiKey] = useState('');
  const [staff, setStaff] = useState([]);
  const [rolesData, setRolesData] = useState({ roles: [], availablePermissions: [] });
  const [branches, setBranches] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [tickets, setTickets] = useState([]);

  const [userOpen, setUserOpen] = useState(false);
  const [userForm, setUserForm] = useState({ name: '', email: '', phone: '', password: '', roleSlug: 'teacher', designation: '', branchId: '' });
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'technical', priority: 'medium', description: '' });
  const [payInvoice, setPayInvoice] = useState(null);
  const [manualUtr, setManualUtr] = useState('');

  const loadAll = async () => {
    try {
      const [tRes, uRes, rRes, bRes, iRes, tkRes] = await Promise.all([
        api.get('/tenants/current'),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        api.get('/roles').catch(() => ({ data: { data: { roles: [], availablePermissions: [] } } })),
        api.get('/institute/branches').catch(() => ({ data: { data: [] } })),
        api.get('/tenants/invoices').catch(() => ({ data: { data: [] } })),
        api.get('/tenants/tickets').catch(() => ({ data: { data: [] } })),
      ]);
      setTenant(tRes.data.data);
      setStaff(uRes.data.data || []);
      setRolesData(rRes.data.data || { roles: [], availablePermissions: [] });
      setBranches(bRes.data.data || []);
      setInvoices(iRes.data.data || []);
      setTickets(tkRes.data.data || []);
    } catch {
      toast('Failed to load settings', 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveInstitute = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/tenants/current', {
        name: tenant.name,
        email: tenant.email,
        phone: tenant.phone,
        address: tenant.address,
        city: tenant.city,
        upi_id: tenant.upi_id,
        instagram_handle: tenant.instagram_handle,
        logo_url: tenant.logo_url || null,
        primary_color: tenant.primary_color,
        secondary_color: tenant.secondary_color,
        tagline: tenant.tagline,
        custom_domain: tenant.custom_domain || null,
        gemini_api_key: geminiKey || undefined,
        whatsapp_enabled: Boolean(tenant.whatsapp_enabled),
        sms_enabled: Boolean(tenant.sms_enabled),
      });
      toast('White-label branding & integrations saved!');
      setGeminiKey('');
      await refreshMe();
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const createStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', userForm);
      toast('Staff account created!');
      setUserOpen(false);
      setUserForm({ name: '', email: '', phone: '', password: '', roleSlug: 'teacher', designation: '', branchId: '' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create staff user', 'error');
    }
  };

  const toggleRolePermission = async (role, permSlug) => {
    const has = role.permissions.includes(permSlug);
    const nextPerms = has ? role.permissions.filter((p) => p !== permSlug) : [...role.permissions, permSlug];
    try {
      await api.put(`/roles/${role.id}/permissions`, { permissions: nextPerms });
      toast(`Updated permissions for ${role.name}`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update role', 'error');
    }
  };

  const submitInvoiceUtr = async (e) => {
    e.preventDefault();
    if (!payInvoice) return;
    try {
      const res = await api.post(`/tenants/invoices/${payInvoice.id}/pay`, { manual_utr: manualUtr });
      toast(res.data.message || 'Payment reference submitted for verification');
      setPayInvoice(null);
      setManualUtr('');
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Submission failed', 'error');
    }
  };

  const submitTicket = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tenants/tickets', ticketForm);
      toast('Support ticket submitted to CoachingOS Maintenance Team!');
      setTicketForm({ subject: '', category: 'technical', priority: 'medium', description: '' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-sm">
              <Settings className="h-4 w-4" />
            </span>
            White-Label Branding, Team, RBAC &amp; Support
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize your coaching logo &amp; test app theme, manage Gemini AI &amp; UPI integrations, team RBAC, billing &amp; support
          </p>
        </div>
        {tenant?.slug && (
          <a href={`/app/${tenant.slug}`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline">
              <ExternalLink className="h-3.5 w-3.5" /> Open Custom Institute Test App
            </Button>
          </a>
        )}
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'branding', label: 'White-Label Branding & AI', icon: Palette },
          { key: 'staff', label: `Staff & Users (${staff.length})`, icon: Users },
          { key: 'roles', label: 'Roles & Permissions', icon: Shield },
          { key: 'billing', label: `Plan, Billing & Support (${tickets.length})`, icon: Receipt },
        ]}
      />

      {tab === 'branding' && tenant && (
        <Card className="max-w-4xl">
          <CardHeader><CardTitle>White-Label Institute App Branding &amp; API Integrations</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={saveInstitute} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <Input label="Institute Name" value={tenant.name || ''} onChange={(e) => setTenant({ ...tenant, name: e.target.value })} />
                <Input label="App Tagline" value={tenant.tagline || ''} onChange={(e) => setTenant({ ...tenant, tagline: e.target.value })} />
                <Input label="Logo Image URL (optional)" placeholder="https://..." value={tenant.logo_url || ''} onChange={(e) => setTenant({ ...tenant, logo_url: e.target.value })} />
                <Input label="Custom App Domain (optional)" placeholder="tests.youracademy.in" value={tenant.custom_domain || ''} onChange={(e) => setTenant({ ...tenant, custom_domain: e.target.value })} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Primary Brand Color" type="color" value={tenant.primary_color || '#2563eb'} onChange={(e) => setTenant({ ...tenant, primary_color: e.target.value })} />
                  <Input label="Secondary Accent" type="color" value={tenant.secondary_color || '#4f46e5'} onChange={(e) => setTenant({ ...tenant, secondary_color: e.target.value })} />
                </div>
                <Input label="Gemini API Key (AI MCQ Generator)" type="password" placeholder={tenant.hasGeminiKey ? '•••••••• (Configured)' : 'Optional AI Studio key'} value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} />
                <Input label="Merchant UPI ID (Fee Collection)" value={tenant.upi_id || ''} onChange={(e) => setTenant({ ...tenant, upi_id: e.target.value })} />
                <Input label="Instagram Handle" value={tenant.instagram_handle || ''} onChange={(e) => setTenant({ ...tenant, instagram_handle: e.target.value })} />
              </div>
              <Input label="Campus Address" value={tenant.address || ''} onChange={(e) => setTenant({ ...tenant, address: e.target.value })} />
              <div className="flex flex-wrap gap-4 text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 hover:bg-slate-50">
                  <input type="checkbox" checked={Boolean(tenant.whatsapp_enabled)} onChange={(e) => setTenant({ ...tenant, whatsapp_enabled: e.target.checked })} />
                  WhatsApp Business API Enabled
                </label>
                <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 hover:bg-slate-50">
                  <input type="checkbox" checked={Boolean(tenant.sms_enabled)} onChange={(e) => setTenant({ ...tenant, sms_enabled: e.target.checked })} />
                  SMS Gateway Enabled
                </label>
              </div>
              {hasPermission('institute.manage') && (
                <div className="flex justify-end"><Button type="submit">Save Branding &amp; Settings</Button></div>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'staff' && (
        <Card>
          <CardHeader>
            <CardTitle>Team &amp; Portal Users</CardTitle>
            {hasPermission('users.manage') && <Button size="sm" onClick={() => setUserOpen(true)}><Plus className="h-4 w-4" /> Add Staff Account</Button>}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.map((u) => (
                    <tr key={u.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3 font-bold text-slate-900">{u.name}<div className="text-[11px] font-normal text-slate-500">{u.designation}</div></td>
                      <td className="py-2.5 pr-3">{u.email}</td>
                      <td className="py-2.5 pr-3"><Badge tone="blue">{u.role_names}</Badge></td>
                      <td className="py-2.5 pr-3">{u.branch_name || 'All Branches'}</td>
                      <td className="py-2.5"><Badge pulse tone="emerald">{u.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          {rolesData.roles.map((role) => (
            <Card key={role.id} interactive className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div><h3 className="text-sm font-bold text-slate-900">{role.name}</h3><p className="text-xs text-slate-500">{role.description}</p></div>
                <Badge tone="indigo">{role.permissions.length} permissions</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {rolesData.availablePermissions.map((perm) => {
                  const active = role.permissions.includes(perm.slug);
                  return (
                    <button
                      key={perm.id}
                      disabled={!hasPermission('roles.manage')}
                      onClick={() => toggleRolePermission(role, perm.slug)}
                      className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold border cursor-pointer transition-all active:scale-95 ${
                        active ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {perm.slug}
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'billing' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Subscription Invoices (Setup &amp; Monthly Support)</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {invoices.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{inv.title}</div>
                    <div className="text-slate-500">{inv.invoice_no} • Due {new Date(inv.due_date).toLocaleDateString('en-IN')}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900">{formatINR(inv.amount)}</span>
                    {inv.status === 'paid' ? (
                      <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Paid</Badge>
                    ) : inv.status === 'pending_verification' ? (
                      <Badge tone="blue">Verifying ({inv.payment_ref})</Badge>
                    ) : (
                      <Button size="xs" onClick={() => { setPayInvoice(inv); setManualUtr(''); }}>
                        Submit UTR
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader><CardTitle className="flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-blue-600" /> Support &amp; Maintenance Desk</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={submitTicket} className="space-y-3">
                <Input label="Subject *" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} required />
                <div className="grid grid-cols-2 gap-2">
                  <Select label="Category" value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}>
                    <option value="technical">Technical</option>
                    <option value="ai_test">AI Test Engine</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="branding">Branding</option>
                    <option value="billing">Billing</option>
                  </Select>
                  <Select label="Priority" value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </Select>
                </div>
                <Textarea label="Description *" rows={2} value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} required />
                <Button type="submit" size="sm" className="w-full">Raise Support Ticket</Button>
              </form>

              <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 flex justify-between">
                    <div><div className="font-semibold text-slate-900">{t.subject}</div><div className="text-slate-500">{t.category}</div></div>
                    <Badge tone={t.status === 'resolved' ? 'emerald' : 'amber'}>{t.status}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Modal open={userOpen} onClose={() => setUserOpen(false)} title="Create Staff User">
        <form onSubmit={createStaff} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Full Name *" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} required />
            <Input label="Email *" type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
            <Input label="Phone" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} />
            <Input label="Temporary Password (optional — blank sends invite)" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
            <Select label="Role *" value={userForm.roleSlug} onChange={(e) => setUserForm({ ...userForm, roleSlug: e.target.value })}>
              <option value="branch_admin">Branch Admin</option>
              <option value="receptionist">Receptionist</option>
              <option value="teacher">Teacher</option>
              <option value="accountant">Accountant</option>
            </Select>
            <Select label="Branch" value={userForm.branchId} onChange={(e) => setUserForm({ ...userForm, branchId: e.target.value })}>
              <option value="">All / Main</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
          <Input label="Designation" placeholder="e.g. Chemistry Faculty" value={userForm.designation} onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUserOpen(false)}>Cancel</Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title="Submit Subscription Payment Reference"
        subtitle={payInvoice ? `${payInvoice.invoice_no} • ${formatINR(payInvoice.amount)}` : ''}
        size="sm"
      >
        <form onSubmit={submitInvoiceUtr} className="space-y-4">
          <Input
            label="Bank / UPI UTR Reference (min 6 chars)"
            placeholder="e.g. UTR412987654321"
            value={manualUtr}
            onChange={(e) => setManualUtr(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayInvoice(null)}>Cancel</Button>
            <Button type="submit">Submit for Verification</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
