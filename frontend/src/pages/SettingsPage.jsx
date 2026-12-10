import React, { useEffect, useState } from 'react';
import {
  Users,
  Shield,
  Plus,
  Palette,
  Receipt,
  LifeBuoy,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Globe,
  Brain,
  UserPlus,
  Search,
  Mail,
  Sparkles,
  Check,
  Smartphone,
  KeyRound,
  Trash2,
  Ban,
  Power,
  Lock,
} from 'lucide-react';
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
  ColorSwatchPicker,
  EmptyState,
  PageSkeleton,
  formatINR,
} from '../components/ui/Primitives';

export default function SettingsPage() {
  const { toast } = useToast();
  const { hasPermission, refreshMe } = useAuth();
  const canInstitute = hasPermission('institute.manage');
  const canUsers = hasPermission('users.manage');
  const canRoles = hasPermission('roles.manage');

  const [tab, setTab] = useState('branding');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);

  const [tenant, setTenant] = useState(null);
  const [geminiKey, setGeminiKey] = useState('');
  const [clearGeminiKey, setClearGeminiKey] = useState(false);
  const [staff, setStaff] = useState([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('all');

  const [rolesData, setRolesData] = useState({ roles: [], availablePermissions: [] });
  const [permSearch, setPermSearch] = useState('');
  const [branches, setBranches] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [tickets, setTickets] = useState([]);

  const [userOpen, setUserOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    roleSlug: 'teacher',
    designation: '',
    branchId: '',
  });
  const [roleOpen, setRoleOpen] = useState(false);
  const [newRoleForm, setNewRoleForm] = useState({
    name: '',
    description: '',
    permissions: ['academics.view', 'students.view'],
  });
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'technical',
    priority: 'medium',
    description: '',
  });
  const [payInvoice, setPayInvoice] = useState(null);
  const [manualUtr, setManualUtr] = useState('');
  const [logoError, setLogoError] = useState(false);

  const loadAll = async (manual = false) => {
    if (manual) setRefreshing(true);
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
      setLogoError(false);
      setStaff(uRes.data.data || []);
      setRolesData(rRes.data.data || { roles: [], availablePermissions: [] });
      setBranches(bRes.data.data || []);
      setInvoices(iRes.data.data || []);
      setTickets(tkRes.data.data || []);
      if (manual) toast('Workspace settings synced cleanly');
    } catch {
      toast('Failed to load settings', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveInstitute = async (e) => {
    e.preventDefault();
    if (savingBrand) return;
    setSavingBrand(true);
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
        gemini_api_key: !clearGeminiKey && geminiKey ? geminiKey : undefined,
        clear_gemini_key: clearGeminiKey || undefined,
        whatsapp_enabled: Boolean(tenant.whatsapp_enabled),
        sms_enabled: Boolean(tenant.sms_enabled),
      });
      toast('White-label branding & integrations saved!');
      setGeminiKey('');
      setClearGeminiKey(false);
      await refreshMe();
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    } finally {
      setSavingBrand(false);
    }
  };

  const createStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', userForm);
      toast('Staff account created!');
      setUserOpen(false);
      setUserForm({
        name: '',
        email: '',
        phone: '',
        password: '',
        roleSlug: 'teacher',
        designation: '',
        branchId: '',
      });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create staff user', 'error');
    }
  };

  const toggleStaffStatus = async (u) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/users/${u.id}`, { status: nextStatus });
      toast(`${u.name} marked ${nextStatus}`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not update user status', 'error');
    }
  };

  const resendInvite = async (u) => {
    try {
      const res = await api.post(`/users/${u.id}/invite`);
      toast(res.data.message || `Invite sent to ${u.email}`);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send invite', 'error');
    }
  };

  const toggleRolePermission = async (role, permSlug) => {
    const has = role.permissions.includes(permSlug);
    const nextPerms = has
      ? role.permissions.filter((p) => p !== permSlug)
      : [...role.permissions, permSlug];
    try {
      await api.put(`/roles/${role.id}/permissions`, { permissions: nextPerms });
      toast(`Updated permissions for ${role.name}`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update role', 'error');
    }
  };

  const createCustomRole = async (e) => {
    e.preventDefault();
    try {
      await api.post('/roles', newRoleForm);
      toast(`Custom role "${newRoleForm.name}" created!`);
      setRoleOpen(false);
      setNewRoleForm({ name: '', description: '', permissions: ['academics.view', 'students.view'] });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create role', 'error');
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

  if (loading) return <PageSkeleton />;

  const primaryCol = tenant?.primary_color || '#2563eb';
  const secondaryCol = tenant?.secondary_color || '#4f46e5';

  const filteredStaff = staff.filter((u) => {
    const q = staffSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      (u.role_names || '').toLowerCase().includes(q);
    const matchesRole =
      staffRoleFilter === 'all' || (u.role_slugs || '').split(',').includes(staffRoleFilter);
    return matchesQ && matchesRole;
  });

  // Group available permissions by module
  const permQuery = permSearch.trim().toLowerCase();
  const groupedPerms = (rolesData.availablePermissions || []).reduce((acc, p) => {
    if (
      permQuery &&
      !p.slug.toLowerCase().includes(permQuery) &&
      !p.name.toLowerCase().includes(permQuery) &&
      !p.module.toLowerCase().includes(permQuery)
    ) {
      return acc;
    }
    const mod = p.module || 'other';
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(p);
    return acc;
  }, {});

  const availableTabs = [
    { key: 'branding', label: 'White-Label Branding & AI', icon: Palette },
    ...(canUsers ? [{ key: 'staff', label: `Staff & Users (${staff.length})`, icon: Users }] : []),
    ...(canUsers || canRoles ? [{ key: 'roles', label: `Roles & RBAC (${rolesData.roles.length})`, icon: Shield }] : []),
    ...(canInstitute ? [{ key: 'billing', label: `Plan, Billing & Support (${tickets.length})`, icon: Receipt }] : []),
  ];

  const paidInvCount = invoices.filter((i) => i.status === 'paid').length;

  return (
    <div className="space-y-6">
      {/* Executive Theme-Reactive White-Label Studio Hero */}
      <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-6 sm:p-7 text-white shadow-2xl animate-fade-up">
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="animate-orb absolute -top-20 right-12 h-60 w-60 rounded-full bg-white/15 blur-3xl pointer-events-none" />
        <div
          className="animate-orb absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none"
          style={{ animationDelay: '-5s' }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              {tenant?.name || 'Institute'} • White-Label &amp; RBAC Control Studio
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Branding, AI Integrations,{' '}
              <span className="bg-gradient-to-r from-cyan-200 via-emerald-200 to-amber-200 bg-clip-text text-transparent">
                Team &amp; Permissions
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Customize your public website &amp; test app look, configure encrypted Gemini AI &amp; UPI gateways, manage team roles, and track SaaS billing.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1 font-semibold text-cyan-200 uppercase">
                Plan: {tenant?.plan || 'Growth'}
              </span>
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1 font-semibold text-emerald-200">
                {staff.length} Team &amp; Portal Users
              </span>
              <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1 font-semibold text-amber-200">
                {tenant?.hasGeminiKey ? 'Gemini Key Active' : 'AI Studio Sandbox'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tenant?.slug && (
              <>
                <a href={`/site/${tenant.slug}`} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="secondary" className="shadow-md">
                    <Globe className="h-3.5 w-3.5 text-emerald-600" /> Public Website <ExternalLink className="h-3 w-3" />
                  </Button>
                </a>
                <a href={`/app/${tenant.slug}`} target="_blank" rel="noreferrer">
                  <Button size="sm" className="bg-white/18 hover:bg-white/28 border-white/25 backdrop-blur-xs">
                    <Brain className="h-3.5 w-3.5" /> Test App <ExternalLink className="h-3 w-3" />
                  </Button>
                </a>
                <a href={`/apply/${tenant.slug}`} target="_blank" rel="noreferrer">
                  <Button size="sm" className="bg-slate-950/40 hover:bg-slate-950/60 border-white/20 backdrop-blur-xs">
                    <UserPlus className="h-3.5 w-3.5" /> Admission Form
                  </Button>
                </a>
              </>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="bg-white/12 text-white border-white/25 hover:bg-white/22 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Sync
            </Button>
          </div>
        </div>
      </div>

      <Tabs active={tab} onChange={setTab} tabs={availableTabs} />

      {/* TAB 1: BRANDING + LIVE PREVIEW */}
      {tab === 'branding' && tenant && (
        <div className="grid lg:grid-cols-12 gap-5 items-start animate-fade-up">
          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Palette className="h-4 w-4" />
                </span>
                White-Label Institute Branding &amp; API Integrations
              </CardTitle>
              <Badge tone="emerald" pulse>{tenant.status}</Badge>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={saveInstitute} className="space-y-5">
                {/* Identity */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    1. Institute Identity &amp; Custom Domain
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Institute Name"
                      value={tenant.name || ''}
                      onChange={(e) => setTenant({ ...tenant, name: e.target.value })}
                    />
                    <Input
                      label="App Tagline"
                      value={tenant.tagline || ''}
                      onChange={(e) => setTenant({ ...tenant, tagline: e.target.value })}
                    />
                    <Input
                      label="Logo Image URL (optional)"
                      placeholder="https://yourcdn.com/logo.png"
                      value={tenant.logo_url || ''}
                      onChange={(e) => {
                        setLogoError(false);
                        setTenant({ ...tenant, logo_url: e.target.value });
                      }}
                    />
                    <div>
                      <Input
                        label="Custom App Domain (optional)"
                        placeholder="tests.youracademy.in"
                        value={tenant.custom_domain || ''}
                        onChange={(e) => setTenant({ ...tenant, custom_domain: e.target.value })}
                      />
                      <p className="text-[10px] text-slate-400 mt-1">
                        DNS CNAME target: <span className="font-mono text-slate-600">app.coachingos.com</span>
                      </p>
                    </div>
                  </div>
                  <Input
                    label="Campus Address"
                    value={tenant.address || ''}
                    onChange={(e) => setTenant({ ...tenant, address: e.target.value })}
                  />
                </div>

                {/* Colors */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    2. Theme Colors (Updates Live Preview →)
                  </div>
                  <ColorSwatchPicker
                    label="Primary Brand Color"
                    value={primaryCol}
                    onChange={(hex) => setTenant({ ...tenant, primary_color: hex })}
                  />
                  <ColorSwatchPicker
                    label="Secondary Accent Color"
                    value={secondaryCol}
                    onChange={(hex) => setTenant({ ...tenant, secondary_color: hex })}
                  />
                </div>

                {/* Integrations */}
                <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-indigo-50/30 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      3. Encrypted AI, Payments &amp; Messaging Gateways
                    </span>
                    {tenant.hasGeminiKey && !clearGeminiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          setClearGeminiKey(true);
                          setGeminiKey('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Clear Stored Gemini Key
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div>
                      <Input
                        label="Gemini API Key (Encrypted at Rest)"
                        type="password"
                        placeholder={
                          clearGeminiKey
                            ? 'Key will be cleared on Save'
                            : tenant.hasGeminiKey
                            ? '•••••••••••• (Encrypted & Active)'
                            : 'Optional AI Studio key (AIza...)'
                        }
                        value={geminiKey}
                        onChange={(e) => {
                          setClearGeminiKey(false);
                          setGeminiKey(e.target.value);
                        }}
                      />
                    </div>
                    <Input
                      label="Merchant UPI ID (Fee Collection)"
                      value={tenant.upi_id || ''}
                      onChange={(e) => setTenant({ ...tenant, upi_id: e.target.value })}
                    />
                    <Input
                      label="Instagram Handle"
                      value={tenant.instagram_handle || ''}
                      onChange={(e) => setTenant({ ...tenant, instagram_handle: e.target.value })}
                    />
                    <Input
                      label="Support Phone"
                      value={tenant.phone || ''}
                      onChange={(e) => setTenant({ ...tenant, phone: e.target.value })}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 pt-1 text-xs">
                    <label className="flex items-center justify-between gap-2 cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 hover:border-emerald-300 transition-colors shadow-2xs">
                      <span className="font-semibold text-slate-800">WhatsApp Business API</span>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-emerald-600 cursor-pointer"
                        checked={Boolean(tenant.whatsapp_enabled)}
                        onChange={(e) => setTenant({ ...tenant, whatsapp_enabled: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 hover:border-blue-300 transition-colors shadow-2xs">
                      <span className="font-semibold text-slate-800">SMS Gateway Alerts</span>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-blue-600 cursor-pointer"
                        checked={Boolean(tenant.sms_enabled)}
                        onChange={(e) => setTenant({ ...tenant, sms_enabled: e.target.checked })}
                      />
                    </label>
                  </div>
                </div>

                {canInstitute ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-slate-500">
                      API secrets are AES-encrypted before saving and never returned in responses.
                    </span>
                    <Button type="submit" disabled={savingBrand} className="btn-shine shadow-lg">
                      <Sparkles className="h-4 w-4" />
                      {savingBrand ? 'Saving Settings...' : 'Save Branding & Settings'}
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 font-medium">
                    Read-only view: contact your Institute Owner (`institute.manage`) to edit white-label branding.
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Right Live Interactive Brand Mockup */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
            <Card className="overflow-hidden border-slate-200/90 shadow-lg">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-indigo-600" /> Live White-Label Portal Preview
                </CardTitle>
                <Badge tone="blue" pulse>Live Sync</Badge>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {/* Browser Frame */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-md bg-white">
                  <div className="bg-slate-100 border-b border-slate-200 px-3 py-2 flex items-center gap-2">
                    <div className="flex gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <div className="flex-1 rounded-lg bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-mono text-slate-600 truncate">
                      https://{tenant.custom_domain || `coachingos.app/app/${tenant.slug}`}
                    </div>
                  </div>

                  {/* Dynamic Hero inside Preview */}
                  <div
                    className="p-5 text-white transition-all duration-300"
                    style={{
                      background: `linear-gradient(135deg, ${primaryCol}, ${secondaryCol})`,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      {tenant.logo_url && !logoError ? (
                        <img
                          src={tenant.logo_url}
                          alt={tenant.name}
                          onError={() => setLogoError(true)}
                          className="h-11 w-11 rounded-xl object-cover bg-white/90 p-0.5 shadow-md"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 border border-white/25 font-extrabold text-sm shadow-inner">
                          {(tenant.name || 'CA').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm truncate">{tenant.name || 'Institute Name'}</div>
                        <div className="text-[11px] text-white/80 truncate">
                          {tenant.tagline || 'AI Online Test & Coaching Portal'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-lg bg-white text-slate-900 px-3 py-1.5 text-[11px] font-bold shadow-sm">
                        Launch Online Test →
                      </span>
                      <span className="rounded-lg bg-white/18 border border-white/25 px-3 py-1.5 text-[11px] font-semibold">
                        Admission Enquiry
                      </span>
                    </div>
                  </div>

                  {/* Mini Feature Cards inside Preview */}
                  <div className="p-4 space-y-2.5 text-xs bg-slate-50/70">
                    <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-600 font-medium">UPI Fee Checkout</span>
                      <span className="font-mono font-bold text-slate-900">{tenant.upi_id || 'Not set'}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-600 font-medium">AI Test Generator</span>
                      <Badge tone={tenant.hasGeminiKey && !clearGeminiKey ? 'emerald' : 'purple'}>
                        {tenant.hasGeminiKey && !clearGeminiKey ? 'Custom Gemini Key' : 'Built-in Studio'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-slate-600 font-medium">Parent Alerts</span>
                      <div className="flex gap-1">
                        {Boolean(tenant.whatsapp_enabled) && <Badge tone="emerald">WhatsApp</Badge>}
                        {Boolean(tenant.sms_enabled) && <Badge tone="blue">SMS</Badge>}
                        {!tenant.whatsapp_enabled && !tenant.sms_enabled && <Badge tone="slate">In-App</Badge>}
                      </div>
                    </div>
                  </div>
                </div>

                {tenant.slug && (
                  <div className="grid grid-cols-2 gap-2">
                    <a href={`/site/${tenant.slug}`} target="_blank" rel="noreferrer">
                      <Button type="button" variant="secondary" size="sm" className="w-full">
                        <Globe className="h-3.5 w-3.5 text-emerald-600" /> Open Website
                      </Button>
                    </a>
                    <a href={`/app/${tenant.slug}`} target="_blank" rel="noreferrer">
                      <Button type="button" variant="outline" size="sm" className="w-full">
                        <Brain className="h-3.5 w-3.5" /> Open Test App
                      </Button>
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: STAFF & USERS WITH STATUS + INVITE CONTROLS */}
      {tab === 'staff' && (
        <Card className="animate-fade-up">
          <CardHeader className="flex-wrap gap-3 border-b border-slate-100 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-600" /> Team, Faculty &amp; Portal Users ({filteredStaff.length})
              </CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Invite staff with 48h setup tokens, assign branches, or toggle account status cleanly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Search user or email..."
                  className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <Select
                value={staffRoleFilter}
                onChange={(e) => setStaffRoleFilter(e.target.value)}
                className="w-36 py-1.5 text-xs"
              >
                <option value="all">All Roles</option>
                <option value="institute_owner">Owner</option>
                <option value="branch_admin">Branch Admin</option>
                <option value="teacher">Teacher</option>
                <option value="accountant">Accountant</option>
                <option value="receptionist">Receptionist</option>
                <option value="student">Student</option>
                <option value="parent">Parent</option>
              </Select>
              {canUsers && (
                <Button size="sm" onClick={() => setUserOpen(true)} className="btn-shine">
                  <Plus className="h-4 w-4" /> Add Staff Account
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2.5 pr-3">User &amp; Designation</th>
                    <th className="py-2.5 pr-3">Email</th>
                    <th className="py-2.5 pr-3">Role</th>
                    <th className="py-2.5 pr-3">Branch</th>
                    <th className="py-2.5 pr-3">Status</th>
                    {canUsers && <th className="py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.map((u) => {
                    const isSelfOwner = (u.role_slugs || '').includes('institute_owner');
                    return (
                      <tr key={u.id} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-[11px] shadow-2xs">
                              {String(u.name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{u.name}</div>
                              <div className="text-[11px] text-slate-500">{u.designation || 'Member'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-700 font-medium">{u.email}</td>
                        <td className="py-3 pr-3"><Badge tone="blue">{u.role_names || '-'}</Badge></td>
                        <td className="py-3 pr-3 text-slate-600">{u.branch_name || 'All Branches'}</td>
                        <td className="py-3 pr-3">
                          <Badge pulse={u.status === 'active'} tone={u.status === 'active' ? 'emerald' : 'rose'}>
                            {u.status}
                          </Badge>
                        </td>
                        {canUsers && (
                          <td className="py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <Button size="xs" variant="secondary" onClick={() => resendInvite(u)} title="Send Invite Link">
                                <Mail className="h-3 w-3" /> Invite
                              </Button>
                              {!isSelfOwner && (
                                <Button
                                  size="xs"
                                  variant={u.status === 'active' ? 'danger' : 'emerald'}
                                  onClick={() => toggleStaffStatus(u)}
                                >
                                  {u.status === 'active' ? (
                                    <><Ban className="h-3 w-3" /> Suspend</>
                                  ) : (
                                    <><Power className="h-3 w-3" /> Activate</>
                                  )}
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredStaff.length === 0 && (
                <EmptyState icon={Users} title="No matching users" description="Try another name or role filter." />
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: GROUPED RBAC PERMISSIONS MATRIX */}
      {tab === 'roles' && (
        <div className="space-y-4 animate-fade-up">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Filter permissions (e.g. fees, exams)..."
                  className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs w-64 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {!canRoles && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <Lock className="h-3.5 w-3.5" /> View only (requires `roles.manage`)
                </span>
              )}
            </div>
            {canRoles && (
              <Button size="sm" onClick={() => setRoleOpen(true)} className="btn-shine">
                <Plus className="h-4 w-4" /> Create Custom Role
              </Button>
            )}
          </Card>

          <div className="space-y-4">
            {rolesData.roles.map((role) => (
              <Card key={role.id} interactive className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900">{role.name}</h3>
                      {Boolean(role.is_system) && <Badge tone="slate">Default Role</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{role.description || 'Custom institute role'}</p>
                  </div>
                  <Badge tone="indigo">{role.permissions.length} active permissions</Badge>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(groupedPerms).map(([mod, perms]) => (
                    <div key={mod} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        {mod}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {perms.map((perm) => {
                          const active = role.permissions.includes(perm.slug);
                          return (
                            <button
                              key={perm.id}
                              type="button"
                              title={perm.description}
                              disabled={!canRoles}
                              onClick={() => toggleRolePermission(role, perm.slug)}
                              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold border transition-all active:scale-95 ${
                                canRoles ? 'cursor-pointer' : 'cursor-not-allowed opacity-80'
                              } ${
                                active
                                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-600 shadow-xs'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                              }`}
                            >
                              {active && <Check className="h-3 w-3 shrink-0" />}
                              <span>{perm.slug}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PLAN, BILLING & SUPPORT */}
      {tab === 'billing' && tenant && (
        <div className="space-y-5 animate-fade-up">
          <div className="grid sm:grid-cols-3 gap-4">
            <Card className="p-4 bg-gradient-to-br from-blue-50/80 to-white border-blue-200/70">
              <div className="text-[11px] font-semibold text-blue-700">Active Subscription Tier</div>
              <div className="text-xl font-extrabold text-slate-900 capitalize mt-1">{tenant.plan} Plan</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Support: {formatINR(tenant.monthly_support_fee || 500)}/mo
              </div>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-emerald-50/80 to-white border-emerald-200/70">
              <div className="text-[11px] font-semibold text-emerald-700">Invoices Settled</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {paidInvCount} / {invoices.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Setup &amp; monthly support billing</div>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-amber-50/80 to-white border-amber-200/70">
              <div className="text-[11px] font-semibold text-amber-700">Support SLA Tickets</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">{tickets.length} Total</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Direct CoachingOS Maintenance Desk</div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-blue-600" /> Subscription Invoices (Setup &amp; Monthly Support)
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs pt-2">
                {invoices.length > 0 ? (
                  invoices.map((inv) => (
                    <div key={inv.id} className="py-3.5 px-2 rounded-xl hover:bg-blue-50/30 transition-colors flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">{inv.title}</div>
                        <div className="text-slate-500 mt-0.5">
                          <span className="font-mono font-semibold text-blue-700">{inv.invoice_no}</span> • Due{' '}
                          {new Date(inv.due_date).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-extrabold text-slate-900 text-sm">{formatINR(inv.amount)}</span>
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
                  ))
                ) : (
                  <EmptyState icon={Receipt} title="No invoices yet" description="Platform invoices appear here once generated." />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <LifeBuoy className="h-4 w-4 text-blue-600" /> Support &amp; Maintenance Desk
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <form onSubmit={submitTicket} className="space-y-3">
                  <Input
                    label="Subject *"
                    placeholder="e.g. Custom Domain SSL Setup"
                    value={ticketForm.subject}
                    onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                    required
                  />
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
                  <Textarea
                    label="Description *"
                    rows={2}
                    placeholder="Describe your request..."
                    value={ticketForm.description}
                    onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                    required
                  />
                  <Button type="submit" size="sm" className="w-full btn-shine">Raise Support Ticket</Button>
                </form>

                <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                  {tickets.length > 0 ? (
                    tickets.map((t) => (
                      <div key={t.id} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{t.subject}</div>
                            <div className="text-[11px] text-slate-500 capitalize">{t.category} • {t.priority}</div>
                          </div>
                          <Badge tone={t.status === 'resolved' || t.status === 'closed' ? 'emerald' : 'amber'}>
                            {t.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        {t.resolution_notes && (
                          <div className="text-[11px] font-medium text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1">
                            Resolution: {t.resolution_notes}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-slate-400 py-3">No support tickets raised yet</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Create Staff Modal */}
      <Modal
        open={userOpen}
        onClose={() => setUserOpen(false)}
        title="Create Staff Account"
        subtitle="Creates a tenant-isolated team login or sends an invite token"
        icon={Users}
        badge="Team Onboarding"
      >
        <form onSubmit={createStaff} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Full Name *" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} required />
            <Input label="Email *" type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
            <Input label="Phone" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} />
            <Input label="Temporary Password (blank sends invite)" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
            <Select label="Role *" value={userForm.roleSlug} onChange={(e) => setUserForm({ ...userForm, roleSlug: e.target.value })}>
              <option value="branch_admin">Branch Admin</option>
              <option value="receptionist">Receptionist</option>
              <option value="teacher">Teacher</option>
              <option value="accountant">Accountant</option>
            </Select>
            <Select label="Branch" value={userForm.branchId} onChange={(e) => setUserForm({ ...userForm, branchId: e.target.value })}>
              <option value="">All / Main Campus</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
          <Input label="Designation" placeholder="e.g. Chemistry Faculty" value={userForm.designation} onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setUserOpen(false)}>Cancel</Button>
            <Button type="submit" className="btn-shine">Create Staff Account</Button>
          </div>
        </form>
      </Modal>

      {/* Create Custom Role Modal */}
      <Modal
        open={roleOpen}
        onClose={() => setRoleOpen(false)}
        title="Create Custom Institute Role"
        subtitle="Define a tailored RBAC role for your coaching institute team"
        icon={Shield}
        badge="Custom RBAC"
      >
        <form onSubmit={createCustomRole} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Role Name *"
              placeholder="e.g. Academic Counselor"
              value={newRoleForm.name}
              onChange={(e) => setNewRoleForm({ ...newRoleForm, name: e.target.value })}
              required
            />
            <Input
              label="Description"
              placeholder="Handles walk-in demos & follow-ups"
              value={newRoleForm.description}
              onChange={(e) => setNewRoleForm({ ...newRoleForm, description: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Select Permissions ({newRoleForm.permissions.length} chosen)
            </label>
            <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap gap-1.5">
              {(rolesData.availablePermissions || []).map((perm) => {
                const picked = newRoleForm.permissions.includes(perm.slug);
                return (
                  <button
                    key={perm.id}
                    type="button"
                    onClick={() =>
                      setNewRoleForm((prev) => ({
                        ...prev,
                        permissions: picked
                          ? prev.permissions.filter((s) => s !== perm.slug)
                          : [...prev.permissions, perm.slug],
                      }))
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-all ${
                      picked
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    {picked && <Check className="h-3 w-3" />} {perm.slug}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setRoleOpen(false)}>Cancel</Button>
            <Button type="submit" className="btn-shine">Create Custom Role</Button>
          </div>
        </form>
      </Modal>

      {/* Submit Subscription UTR Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title="Submit Subscription Payment Reference"
        subtitle={payInvoice ? `${payInvoice.invoice_no} • ${formatINR(payInvoice.amount)}` : ''}
        icon={KeyRound}
        badge="UTR Verification"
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
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setPayInvoice(null)}>Cancel</Button>
            <Button type="submit" className="btn-shine">Submit for Verification</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
