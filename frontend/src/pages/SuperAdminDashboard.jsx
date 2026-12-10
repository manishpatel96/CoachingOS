import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  Globe,
  Search,
  RefreshCw,
  TrendingUp,
  Sparkles,
  ShieldCheck,
  UserPlus,
  Clock,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Wand2,
  Mail,
  Palette,
  Layers,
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
  ColorSwatchPicker,
  EmptyState,
  formatINR,
  formatShortINR,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

function parsePlanFeatures(featuresJson) {
  if (!featuresJson) return [];
  if (Array.isArray(featuresJson)) return featuresJson;
  try {
    const parsed = JSON.parse(featuresJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function SuperAdminDashboard() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const activeView = ['institutes', 'billing', 'tickets', 'plans'].includes(urlTab) ? urlTab : 'overview';
  const [tab, setTab] = useState(
    ['institutes', 'billing', 'tickets', 'plans'].includes(urlTab) ? urlTab : 'institutes'
  );

  const [overview, setOverview] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & interactive state
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState('all');
  const [invoiceFilter, setInvoiceFilter] = useState('all');
  const [ticketFilter, setTicketFilter] = useState('all');
  const [projectedInstitutes, setProjectedInstitutes] = useState(15);
  const [simMonthlyRate, setSimMonthlyRate] = useState(500);

  const [createOpen, setCreateOpen] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [showOwnerPass, setShowOwnerPass] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [inspectTenant, setInspectTenant] = useState(null);
  const [editTenantFees, setEditTenantFees] = useState({ setup_fee: 5000, monthly_support_fee: 500, plan: 'growth', status: 'active' });

  const defaultOnboardForm = {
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
  };

  const [form, setForm] = useState(defaultOnboardForm);
  const [invForm, setInvForm] = useState({
    tenant_id: '',
    billing_type: 'monthly_support',
    title: 'Monthly Maintenance & AI Test Support',
    amount: 500,
    due_date: new Date().toISOString().slice(0, 10),
  });
  const [verifyInv, setVerifyInv] = useState(null);
  const [verifyForm, setVerifyForm] = useState({ payment_ref: '', payment_method: 'bank_transfer' });

  useEffect(() => {
    if (['institutes', 'billing', 'tickets', 'plans'].includes(urlTab)) {
      setTab(urlTab);
    } else if (!urlTab) {
      setTab('institutes');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [urlTab]);

  const selectTab = (nextTab) => {
    if (nextTab === 'overview') {
      setSearchParams({});
      setTab('institutes');
      return;
    }
    setTab(nextTab);
    setSearchParams({ tab: nextTab });
  };

  const loadData = async (manual = false) => {
    if (manual) setRefreshing(true);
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
      if (manual) toast('Platform telemetry synced cleanly');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load platform data', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    if (onboarding) return;
    setOnboarding(true);
    try {
      await api.post('/platform/tenants', form);
      toast('Institute onboarded with White-Label Test App & Setup/Support invoices!');
      setCreateOpen(false);
      setForm(defaultOnboardForm);
      setShowOwnerPass(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Creation failed', 'error');
    } finally {
      setOnboarding(false);
    }
  };

  const selectOnboardPlan = (slug) => {
    const matched = plans.find((pl) => pl.slug === slug);
    const fallbackMonthly = slug === 'enterprise' ? 1200 : slug === 'starter' ? 300 : 500;
    const fallbackSetup = slug === 'enterprise' ? 8000 : slug === 'starter' ? 3000 : 5000;
    setForm((prev) => ({
      ...prev,
      plan: slug,
      setup_fee: Number(matched?.setup_fee ?? fallbackSetup),
      monthly_support_fee: Number(matched?.monthly_support_fee ?? fallbackMonthly),
    }));
  };

  const generateOwnerPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let pwd = 'COS#';
    for (let i = 0; i < 8; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setForm((prev) => ({ ...prev, ownerPassword: pwd }));
    setShowOwnerPass(true);
    toast('Strong owner password generated cleanly');
  };

  const updateTenant = async (id, patch) => {
    try {
      await api.patch(`/platform/tenants/${id}`, patch);
      toast('Institute updated');
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const saveInspectedTenant = async (e) => {
    e.preventDefault();
    if (!inspectTenant) return;
    await updateTenant(inspectTenant.id, editTenantFees);
    setInspectTenant(null);
  };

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
    try {
      await api.patch(`/platform/tickets/${id}`, {
        status,
        resolution_notes: status === 'resolved' ? 'Resolved by Platform Support Team' : 'Investigating with engineering SLA team',
      });
      toast(`Ticket marked ${status.replace('_', ' ')}`);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Ticket update failed', 'error');
    }
  };

  if (loading) return <PageSkeleton />;
  const stats = overview?.stats || {};

  const filteredTenants = tenants.filter((t) => {
    const q = tenantSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      (t.city || '').toLowerCase().includes(q);
    const matchesStatus = tenantStatusFilter === 'all' || t.status === tenantStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredInvoices = invoices.filter(
    (inv) => invoiceFilter === 'all' || inv.status === invoiceFilter
  );

  const filteredTickets = tickets.filter((tk) => {
    if (ticketFilter === 'all') return true;
    if (ticketFilter === 'open_only') return tk.status === 'open' || tk.status === 'in_progress';
    return tk.status === ticketFilter;
  });

  const paidInvoicesCount = invoices.filter((i) => i.status === 'paid').length;
  const totalInvoicesVal = Number(stats.saasRevenueCollected || 0) + Number(stats.saasRevenuePending || 0);
  const collectionPct = totalInvoicesVal > 0 ? Math.round((Number(stats.saasRevenueCollected || 0) / totalInvoicesVal) * 100) : 100;
  const maxTenantStudents = Math.max(...tenants.map((t) => Number(t.student_count || 0)), 1);

  const openOnboardWithPlan = (plan) => {
    setForm((prev) => ({
      ...prev,
      plan: plan.slug || 'growth',
      setup_fee: Number(plan.setup_fee || 5000),
      monthly_support_fee: Number(plan.monthly_support_fee || 500),
    }));
    setCreateOpen(true);
  };

  const onboardSlugPreview =
    (form.name || 'your-academy')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'your-academy';
  const onboardYr1Total = Number(form.setup_fee || 0) + Number(form.monthly_support_fee || 0) * 12;
  const onboardPlanCards = [
    { slug: 'starter', title: 'Starter', desc: 'Up to 100 students • 150 AI Qs/mo', defaultSetup: 3000, defaultMonthly: 300 },
    { slug: 'growth', title: 'Growth', desc: 'Up to 500 students • 600 AI Qs/mo', defaultSetup: 5000, defaultMonthly: 500, popular: true },
    { slug: 'enterprise', title: 'Enterprise', desc: 'Unlimited batches • Custom domain', defaultSetup: 8000, defaultMonthly: 1200 },
  ];

  const activeSection = activeView === 'overview' ? 'overview' : activeView;
  const visibleTab = activeView === 'overview' ? tab : activeView;

  const sectionHeaders = {
    institutes: {
      title: 'Coaching Institutes & White-Label Portals',
      subtitle: 'Search tenants, switch subscription plans, inspect websites/test apps, and manage institute lifecycle.',
      badge: `${tenants.length} Onboarded Institutes`,
    },
    billing: {
      title: 'SaaS Setup & Monthly Support Billing',
      subtitle: 'Track setup invoices (₹5,000), recurring monthly support (₹500/mo), UTR references, and payment verification.',
      badge: `${formatINR(stats.saasRevenueCollected || 0)} Collected`,
    },
    tickets: {
      title: 'Support & Maintenance SLA Queue',
      subtitle: 'Manage branding, AI test engine, WhatsApp, and billing support requests across coaching institutes.',
      badge: `${stats.openSupportTickets || 0} Open Tickets`,
    },
    plans: {
      title: 'SaaS Packages & Revenue Simulator',
      subtitle: 'Compare Starter, Growth, and Enterprise SaaS tiers with student caps and monthly AI MCQ credit limits.',
      badge: `${plans.length} Active Tiers`,
    },
  };

  return (
    <div className="space-y-6">
      {activeSection === 'overview' ? (
        <>
          {/* Executive Animated SaaS Control Plane Hero (Theme-Reactive) */}
          <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-6 sm:p-8 text-white shadow-2xl">
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }}
            />
            <div className="animate-orb absolute -top-20 right-16 h-64 w-64 rounded-full bg-white/15 blur-3xl pointer-events-none" />
            <div
              className="animate-orb absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none"
              style={{ animationDelay: '-5s' }}
            />

            <div className="relative z-10 grid lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-[11px] font-semibold text-blue-100 backdrop-blur-xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  CoachingOS SaaS Control Plane • Multi-Tenant Telemetry
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  Institutes, AI Tests &amp;{' '}
                  <span className="bg-gradient-to-r from-cyan-300 via-emerald-200 to-amber-200 bg-clip-text text-transparent">
                    SaaS Revenue
                  </span>
                </h1>
                <p className="text-xs sm:text-sm text-white/80 max-w-xl leading-relaxed">
                  Onboard white-label coaching institutes with automated setup &amp; monthly support billing, monitor AI test volume, and enforce platform SLA.
                </p>

                {/* Quick Telemetry Strip */}
                <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-emerald-200">
                    ARR: {formatINR((stats.projectedMrr || 0) * 12)}/yr
                  </span>
                  <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-cyan-200">
                    Fee Volume: {formatShortINR(stats.totalPlatformCollections || 0)}
                  </span>
                  <span className="rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 font-semibold text-violet-200">
                    {stats.totalUsers || 0} Platform Users
                  </span>
                </div>

                {/* Primary Hero CTA Row */}
                <div className="pt-2 flex flex-wrap items-center gap-2.5">
                  <Button onClick={() => setCreateOpen(true)} className="shadow-xl btn-shine">
                    <Plus className="h-4 w-4" /> Onboard Coaching Institute
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setInvOpen(true)}>
                    <Receipt className="h-3.5 w-3.5 text-blue-600" /> Generate Invoice
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => loadData(true)}
                    disabled={refreshing}
                    className="bg-white/12 text-white border-white/25 hover:bg-white/20 hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    {refreshing ? 'Syncing...' : 'Sync'}
                  </Button>
                </div>
              </div>

              {/* Right Hero Animated Donut & Live Health Deck */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-5 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="relative h-16 w-16 shrink-0">
                        <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
                          <circle
                            cx="18"
                            cy="18"
                            r="15.5"
                            fill="none"
                            stroke="rgba(255,255,255,0.18)"
                            strokeWidth="3.5"
                          />
                          <circle
                            cx="18"
                            cy="18"
                            r="15.5"
                            fill="none"
                            stroke="#34d399"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeDasharray="97.4"
                            strokeDashoffset={97.4 - (97.4 * Math.min(100, collectionPct)) / 100}
                            className="transition-all duration-1000 ease-out"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center text-xs font-extrabold text-white">
                          {collectionPct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                          SaaS Collection Health
                        </div>
                        <div className="text-xl font-extrabold text-white mt-0.5">
                          {formatINR(stats.saasRevenueCollected || 0)}
                        </div>
                        <div className="text-[11px] text-emerald-300 font-semibold">
                          {paidInvoicesCount} of {invoices.length} invoices settled
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-center">
                    <div className="rounded-xl bg-white/10 p-2">
                      <div className="text-[10px] text-white/70">Active</div>
                      <div className="text-sm font-extrabold text-emerald-300">{stats.activeTenants || 0}</div>
                    </div>
                    <div className="rounded-xl bg-white/10 p-2">
                      <div className="text-[10px] text-white/70">Trial</div>
                      <div className="text-sm font-extrabold text-amber-300">{stats.trialTenants || 0}</div>
                    </div>
                    <div className="rounded-xl bg-white/10 p-2">
                      <div className="text-[10px] text-white/70">MRR</div>
                      <div className="text-sm font-extrabold text-cyan-200">{formatINR(stats.projectedMrr || 0)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive KPI Cards with Live Sparklines & Tab Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              onClick={() => selectTab('institutes')}
              title="Institutes"
              value={<AnimatedNumber value={stats.totalTenants || 0} />}
              subtext={`${stats.activeTenants || 0} active • ${stats.trialTenants || 0} trial`}
              icon={Building2}
              tone="blue"
              delayClass="stagger-1"
              rightSlot={<MiniSparkline data={[1, 1, 2, 2, Number(stats.totalTenants || 2)]} color="#2563eb" width={58} height={26} />}
            />
            <StatCard
              onClick={() => selectTab('billing')}
              title="SaaS Revenue"
              value={<AnimatedNumber value={stats.saasRevenueCollected || 0} prefix="₹" />}
              subtext={`Pending: ${formatINR(stats.saasRevenuePending)} • MRR: ${formatINR(stats.projectedMrr)}`}
              icon={IndianRupee}
              tone="emerald"
              delayClass="stagger-2"
              rightSlot={<MiniSparkline data={[5000, 5500, 10000, 10500, Number(stats.saasRevenueCollected || 10500)]} color="#059669" width={58} height={26} />}
            />
            <StatCard
              onClick={() => selectTab('plans')}
              title="AI Online Tests"
              value={<AnimatedNumber value={stats.totalOnlineTests || 0} />}
              subtext={`${stats.totalStudents || 0} students • ${stats.totalUsers || 0} users`}
              icon={Brain}
              tone="purple"
              delayClass="stagger-3"
              rightSlot={<MiniSparkline data={[4, 7, 9, 12, Number(stats.totalOnlineTests || 14)]} color="#7c3aed" width={58} height={26} />}
            />
            <StatCard
              onClick={() => selectTab('tickets')}
              title="Support Tickets"
              value={<AnimatedNumber value={stats.openSupportTickets || 0} />}
              subtext={`${tickets.length} total tickets • SLA`}
              icon={LifeBuoy}
              tone="amber"
              delayClass="stagger-4"
              rightSlot={<MiniSparkline data={[3, 2, 3, 2, Number(stats.openSupportTickets || 1)]} color="#d97706" width={58} height={26} />}
            />
          </div>

          {/* Visual Platform Intelligence Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 overflow-hidden">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600" /> Institute Footprint &amp; Portal Launchpad
                </CardTitle>
                <Badge tone="blue">{tenants.length} Active Workspaces</Badge>
              </CardHeader>
              <CardContent className="space-y-3.5 pt-4">
                {tenants.map((t) => {
                  const barPct = Math.max(8, Math.round((Number(t.student_count || 0) / maxTenantStudents) * 100));
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/90 to-white p-4 hover:border-blue-300 hover:shadow-md transition-all space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-xs font-extrabold shadow-sm"
                            style={{ background: `linear-gradient(135deg, ${t.primary_color || '#2563eb'}, ${t.secondary_color || '#4f46e5'})` }}
                          >
                            {t.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                              {t.name}
                              <Badge pulse={t.status === 'active'} tone={t.status === 'active' ? 'emerald' : t.status === 'trial' ? 'amber' : 'rose'}>
                                {t.status}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-slate-500">{t.city} • {t.plan} • {t.user_count} staff</div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge tone="indigo">{t.student_count} Students</Badge>
                          <Badge tone="purple">{t.test_count} AI Tests</Badge>
                          <Badge tone="emerald">Fees: {formatShortINR(t.total_collected || 0)}</Badge>
                        </div>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${barPct}%`,
                            background: `linear-gradient(90deg, ${t.primary_color || '#2563eb'}, ${t.secondary_color || '#4f46e5'})`,
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <a href={`/site/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100">
                            <Globe className="h-3 w-3" /> Website
                          </a>
                          <a href={`/app/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100">
                            <Brain className="h-3 w-3" /> Test App
                          </a>
                          <a href={`/apply/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100">
                            <UserPlus className="h-3 w-3" /> Admission
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectTenant(t);
                            setEditTenantFees({
                              setup_fee: Number(t.setup_fee || 5000),
                              monthly_support_fee: Number(t.monthly_support_fee || 500),
                              plan: t.plan || 'growth',
                              status: t.status || 'active',
                            });
                          }}
                          className="font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          Configure Plan &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5 overflow-hidden">
              <CardHeader className="border-b border-slate-100 pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600" /> SaaS Scale &amp; Revenue Simulator
                </CardTitle>
                <Badge tone="emerald">{collectionPct}% Paid</Badge>
              </CardHeader>
              <CardContent className="space-y-4 pt-4 text-xs">
                <div className="rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border border-emerald-200/70 p-4 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-slate-700">Invoice Collection Ratio ({paidInvoicesCount}/{invoices.length} paid)</span>
                    <span className="font-extrabold text-emerald-700">{collectionPct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                      style={{ width: `${collectionPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Collected: <strong className="text-slate-900">{formatINR(stats.saasRevenueCollected || 0)}</strong></span>
                    <span>Pending: <strong className="text-amber-700">{formatINR(stats.saasRevenuePending || 0)}</strong></span>
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/60 via-white to-indigo-50/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">SaaS Growth Estimator</span>
                    <Badge tone="blue">{projectedInstitutes} Institutes</Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                    {[
                      { label: 'Starter ₹500', rate: 500 },
                      { label: 'Growth ₹1.5K', rate: 1500 },
                      { label: 'Ent. ₹3K', rate: 3000 },
                    ].map((tier) => (
                      <button
                        key={tier.rate}
                        type="button"
                        onClick={() => setSimMonthlyRate(tier.rate)}
                        className={`rounded-xl py-1.5 border transition-all cursor-pointer ${
                          simMonthlyRate === tier.rate
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={projectedInstitutes}
                    onChange={(e) => setProjectedInstitutes(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-xl bg-white border border-blue-100 p-2.5">
                      <div className="text-[10px] text-slate-500 font-semibold">One-Time Setup (@₹5,000)</div>
                      <div className="text-sm font-extrabold text-slate-900 mt-0.5">{formatINR(projectedInstitutes * 5000)}</div>
                    </div>
                    <div className="rounded-xl bg-white border border-emerald-100 p-2.5">
                      <div className="text-[10px] text-slate-500 font-semibold">Monthly Support (@{formatINR(simMonthlyRate)})</div>
                      <div className="text-sm font-extrabold text-emerald-700 mt-0.5">{formatINR(projectedInstitutes * simMonthlyRate)}/mo</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        /* Focused Section Header when navigated via Sidebar (?tab=...) */
        <div className="relative overflow-hidden rounded-3xl brand-hero-bg p-6 sm:p-7 text-white shadow-2xl animate-fade-up">
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />
          <div className="animate-orb absolute -top-20 right-10 h-56 w-56 rounded-full bg-white/15 blur-3xl pointer-events-none" />
          <div
            className="animate-orb absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none"
            style={{ animationDelay: '-5s' }}
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectTab('overview')}
                  className="text-[11px] font-semibold text-blue-200 hover:text-white underline cursor-pointer"
                >
                  Platform Overview
                </button>
                <span className="text-blue-300/60 text-xs">/</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-xs">
                  <Sparkles className="h-3 w-3" /> {sectionHeaders[activeSection]?.badge}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{sectionHeaders[activeSection]?.title}</h1>
              <p className="text-xs sm:text-sm text-blue-100/85 max-w-2xl">{sectionHeaders[activeSection]?.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadData(true)}
                disabled={refreshing}
                className="bg-white/15 text-white border-white/25 hover:bg-white/25 hover:text-white backdrop-blur-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
              </Button>
              {activeSection === 'billing' ? (
                <Button size="sm" onClick={() => setInvOpen(true)} className="shadow-xl btn-shine">
                  <Plus className="h-4 w-4" /> Generate Invoice
                </Button>
              ) : (
                <Button size="sm" onClick={() => setCreateOpen(true)} className="shadow-xl btn-shine">
                  <Plus className="h-4 w-4" /> Onboard Coaching Institute
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Platform Management Tabs */}
      <Tabs
        active={visibleTab}
        onChange={selectTab}
        tabs={[
          { key: 'institutes', label: `Institutes (${tenants.length})`, icon: Building2 },
          { key: 'billing', label: `SaaS Billing & Invoices (${invoices.length})`, icon: Receipt },
          { key: 'tickets', label: `Support & Maintenance (${tickets.length})`, icon: LifeBuoy },
          { key: 'plans', label: `SaaS Packages (${plans.length})`, icon: Users },
        ]}
      />

      {visibleTab === 'institutes' && (
        <Card className="animate-fade-up">
          <CardHeader className="flex-wrap gap-3">
            <CardTitle>Onboarded Coaching Institutes &amp; White-Label Portals</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={tenantSearch}
                  onChange={(e) => setTenantSearch(e.target.value)}
                  placeholder="Search institute, slug or city..."
                  className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
                {['all', 'active', 'trial', 'suspended'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setTenantStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer transition-all ${
                      tenantStatusFilter === st ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2.5 pr-4">Institute &amp; Public Portals</th>
                    <th className="py-2.5 pr-4">Setup / Support</th>
                    <th className="py-2.5 pr-4">Students / Staff / Tests</th>
                    <th className="py-2.5 pr-4">Plan</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTenants.map((t) => {
                    const stPct = Math.min(100, Math.round(((Number(t.student_count || 0)) / Math.max(1, maxTenantStudents)) * 100));
                    return (
                      <tr key={t.id} className="group hover:bg-gradient-to-r hover:from-blue-50/50 hover:to-indigo-50/30 transition-all duration-150">
                        <td className="py-4 pr-4">
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white font-extrabold text-xs shadow-md transition-transform duration-200 group-hover:scale-105"
                              style={{ background: `linear-gradient(135deg, ${t.primary_color || '#2563eb'}, ${t.secondary_color || '#4f46e5'})` }}
                            >
                              {t.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">{t.name}</span>
                                <span
                                  title={`Theme: ${t.primary_color || '#2563eb'}`}
                                  className="h-2.5 w-2.5 rounded-full border border-black/10 shrink-0"
                                  style={{ backgroundColor: t.primary_color || '#2563eb' }}
                                />
                              </div>
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="font-mono text-slate-500">/{t.slug} • {t.city}</span>
                                <a href={`/site/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 transition-colors">
                                  <Globe className="h-2.5 w-2.5" /> Website
                                </a>
                                <a href={`/app/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100 transition-colors">
                                  <Brain className="h-2.5 w-2.5" /> Test App
                                </a>
                                <a href={`/apply/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200/70 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 transition-colors">
                                  <UserPlus className="h-2.5 w-2.5" /> Admission <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 pr-4 font-semibold text-slate-800">
                          <div>{formatINR(t.setup_fee)} + {formatINR(t.monthly_support_fee)}/mo</div>
                          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Collected: {formatINR(t.total_collected || 0)}</div>
                        </td>
                        <td className="py-4 pr-4 text-slate-700 min-w-[140px]">
                          <div className="font-semibold">{t.student_count} students • {t.user_count} staff</div>
                          <div className="mt-1.5 h-1.5 w-28 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-700"
                              style={{ width: `${Math.max(8, stPct)}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-purple-600 font-semibold mt-1">{t.test_count} AI online tests</div>
                        </td>
                        <td className="py-4 pr-4">
                          <select
                            value={t.plan}
                            onChange={(e) => updateTenant(t.id, { plan: e.target.value })}
                            className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold bg-white cursor-pointer hover:border-blue-300 shadow-2xs"
                          >
                            <option value="starter">Starter</option>
                            <option value="growth">Growth</option>
                            <option value="enterprise">Enterprise</option>
                          </select>
                        </td>
                        <td className="py-4 pr-4">
                          <Badge pulse={t.status === 'active'} tone={t.status === 'active' ? 'emerald' : t.status === 'trial' ? 'amber' : 'rose'}>
                            {t.status}
                          </Badge>
                        </td>
                        <td className="py-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                setInspectTenant(t);
                                setEditTenantFees({
                                  setup_fee: Number(t.setup_fee || 5000),
                                  monthly_support_fee: Number(t.monthly_support_fee || 500),
                                  plan: t.plan || 'growth',
                                  status: t.status || 'active',
                                });
                              }}
                            >
                              <SlidersHorizontal className="h-3 w-3" /> Manage
                            </Button>
                            {t.status !== 'active' && (
                              <Button size="xs" variant="emerald" onClick={() => updateTenant(t.id, { status: 'active' })}>
                                Activate
                              </Button>
                            )}
                            {t.status !== 'suspended' && (
                              <Button size="xs" variant="danger" onClick={() => updateTenant(t.id, { status: 'suspended' })}>
                                Suspend
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredTenants.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          icon={Building2}
                          title="No matching coaching institutes"
                          description="Adjust your search filter or onboard a brand-new coaching institute in seconds."
                          action={
                            <Button size="sm" onClick={() => setCreateOpen(true)}>
                              <Plus className="h-3.5 w-3.5" /> Onboard Institute
                            </Button>
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {visibleTab === 'billing' && (
        <Card className="animate-fade-up">
          <CardHeader className="flex-wrap gap-3">
            <div>
              <CardTitle>Platform Setup &amp; Monthly Support Invoices</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {paidInvoicesCount} paid • {invoices.filter((i) => i.status === 'pending_verification').length} pending verification
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'pending', label: 'Pending' },
                  { key: 'pending_verification', label: 'Verify UTR' },
                  { key: 'paid', label: 'Paid' },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setInvoiceFilter(f.key)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                      invoiceFilter === f.key ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <Button size="xs" onClick={() => setInvOpen(true)}><Plus className="h-3.5 w-3.5" /> Generate Invoice</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Institute</th>
                    <th className="py-2 pr-3">Description &amp; Type</th>
                    <th className="py-2 pr-3">Due Date</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3 pr-3 font-mono font-bold text-blue-700">{inv.invoice_no}</td>
                      <td className="py-3 pr-3 font-semibold text-slate-900">{inv.tenant_name}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-800">{inv.title}</div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{inv.billing_type?.replace('_', ' ')}</span>
                      </td>
                      <td className="py-3 pr-3 text-slate-500">
                        {inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-slate-900">{formatINR(inv.amount)}</td>
                      <td className="py-3 pr-3">
                        <Badge tone={inv.status === 'paid' ? 'emerald' : inv.status === 'pending_verification' ? 'blue' : 'amber'}>
                          {inv.status.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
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
                          <span className="text-[11px] font-mono text-slate-400">{inv.payment_ref || 'Verified'}</span>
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

      {visibleTab === 'tickets' && (
        <Card className="animate-fade-up">
          <CardHeader className="flex-wrap gap-3">
            <CardTitle>Institute Support &amp; Maintenance Requests</CardTitle>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
              {[
                { key: 'all', label: `All (${tickets.length})` },
                { key: 'open_only', label: `Open (${stats.openSupportTickets || 0})` },
                { key: 'resolved', label: 'Resolved' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setTicketFilter(f.key)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                    ticketFilter === f.key ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {filteredTickets.map((tk) => (
              <div key={tk.id} className="py-3.5 px-2 rounded-xl hover:bg-slate-50/70 transition-colors flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{tk.subject}</span>
                    <Badge tone="blue">{tk.category}</Badge>
                    <Badge tone={tk.priority === 'urgent' || tk.priority === 'high' ? 'rose' : 'amber'}>{tk.priority}</Badge>
                  </div>
                  <div className="text-slate-600">{tk.tenant_name} • {tk.description}</div>
                  {tk.resolution_notes && <div className="text-emerald-700 font-medium">Resolution: {tk.resolution_notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={tk.status === 'resolved' || tk.status === 'closed' ? 'emerald' : 'amber'}>{tk.status.replace('_', ' ')}</Badge>
                  {tk.status === 'open' && (
                    <Button size="xs" variant="secondary" onClick={() => resolveTicket(tk.id, 'in_progress')}>
                      Start SLA
                    </Button>
                  )}
                  {tk.status !== 'resolved' && (
                    <Button size="xs" variant="emerald" onClick={() => resolveTicket(tk.id, 'resolved')}>
                      Resolve
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {visibleTab === 'plans' && (
        <div className="grid sm:grid-cols-3 gap-5 animate-fade-up">
          {plans.map((p) => {
            const features = parsePlanFeatures(p.features_json);
            const isPopular = p.slug === 'growth';
            return (
              <Card
                key={p.id}
                interactive
                className={`relative overflow-hidden p-6 flex flex-col justify-between ${
                  isPopular ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-lg' : ''
                }`}
              >
                <div>
                  <div
                    className={`h-1.5 w-full absolute top-0 left-0 ${
                      p.slug === 'enterprise'
                        ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600'
                        : isPopular
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={isPopular ? 'blue' : p.slug === 'enterprise' ? 'purple' : 'emerald'}>
                      {p.slug}
                    </Badge>
                    {isPopular && <Badge tone="amber" pulse>Recommended</Badge>}
                  </div>
                  <h3 className="mt-3 text-lg font-extrabold text-slate-900">{p.name}</h3>
                  <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1">
                    <div className="text-2xl font-extrabold text-slate-900">
                      {formatINR(p.monthly_support_fee)}
                      <span className="text-xs font-medium text-slate-500"> / month support</span>
                    </div>
                    <div className="text-xs font-semibold text-blue-700">
                      + {formatINR(p.setup_fee)} one-time setup &amp; white-label launch
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700">
                    <div className="rounded-xl bg-slate-50 px-3 py-2">Max {p.max_students} Students</div>
                    <div className="rounded-xl bg-purple-50 text-purple-700 px-3 py-2">{p.ai_credits_monthly} AI Qs/mo</div>
                  </div>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600">
                    {features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  className="mt-6 w-full"
                  variant={isPopular ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => openOnboardWithPlan(p)}
                >
                  <Plus className="h-3.5 w-3.5" /> Onboard on {p.slug} Plan
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {/* Platform Audit Timeline (shown cleanly on Platform Overview) */}
      {activeSection === 'overview' && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600" /> Recent Platform Security &amp; Audit Stream
            </CardTitle>
            <Badge tone="slate">Live Audit Trail</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs pt-2">
            {overview?.recentLogs?.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70 rounded-xl px-2 transition-colors">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <span className="font-bold text-slate-900">{log.action}</span>
                    <div className="text-[11px] text-slate-500">
                      {log.actor_name || 'System'} • {log.tenant_name || 'Platform Global'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {new Date(log.created_at).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Institute Inspector & Custom Fee/Plan Modal */}
      <Modal
        open={Boolean(inspectTenant)}
        onClose={() => setInspectTenant(null)}
        title={inspectTenant?.name || 'Institute Details'}
        subtitle={inspectTenant ? `/${inspectTenant.slug} • ${inspectTenant.city}, ${inspectTenant.state || ''}` : ''}
      >
        {inspectTenant && (
          <form onSubmit={saveInspectedTenant} className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">{inspectTenant.tagline || 'White-Label Institute Platform'}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Students: {inspectTenant.student_count} • Staff: {inspectTenant.user_count} • AI Tests: {inspectTenant.test_count}
                </div>
              </div>
              <div className="flex gap-2">
                <a href={`/site/${inspectTenant.slug}`} target="_blank" rel="noreferrer">
                  <Button type="button" size="xs" variant="secondary">Website <ExternalLink className="h-3 w-3" /></Button>
                </a>
                <a href={`/app/${inspectTenant.slug}`} target="_blank" rel="noreferrer">
                  <Button type="button" size="xs" variant="outline">Test App <ExternalLink className="h-3 w-3" /></Button>
                </a>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Select label="Subscription Plan" value={editTenantFees.plan} onChange={(e) => setEditTenantFees({ ...editTenantFees, plan: e.target.value })}>
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="enterprise">Enterprise</option>
              </Select>
              <Select label="Account Status" value={editTenantFees.status} onChange={(e) => setEditTenantFees({ ...editTenantFees, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="suspended">Suspended</option>
              </Select>
              <Input label="Setup Fee (INR)" type="number" value={editTenantFees.setup_fee} onChange={(e) => setEditTenantFees({ ...editTenantFees, setup_fee: e.target.value })} />
              <Input label="Monthly Support Fee (INR)" type="number" value={editTenantFees.monthly_support_fee} onChange={(e) => setEditTenantFees({ ...editTenantFees, monthly_support_fee: e.target.value })} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setInspectTenant(null)}>Close</Button>
              <Button type="submit">Save Institute Settings</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Onboard New Coaching Institute"
        subtitle="Provisions Website, White-Label Test App, RBAC roles, Owner account & SaaS billing"
        icon={Building2}
        badge="Instant SaaS Launch"
        accentColor={form.primary_color}
        size="lg"
      >
        <form onSubmit={handleCreateTenant} className="space-y-4">
          {/* Live Dynamic White-Label Preview Banner */}
          <div
            className="relative overflow-hidden rounded-2xl p-4 sm:p-5 text-white shadow-lg transition-all duration-300"
            style={{
              background: `linear-gradient(135deg, ${form.primary_color || '#2563eb'}, #312e81 72%, #0f172a)`,
            }}
          >
            <div className="animate-orb absolute -top-10 -right-8 h-32 w-32 rounded-full bg-white/15 blur-2xl pointer-events-none" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/18 border border-white/25 text-base font-extrabold shadow-inner backdrop-blur-xs">
                  {(form.name || 'CA').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm sm:text-base truncate">
                      {form.name.trim() || 'Your Coaching Institute Name'}
                    </span>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                      {form.plan}
                    </span>
                  </div>
                  <div className="text-[11px] text-white/85 font-mono truncate mt-0.5">
                    /site/{onboardSlugPreview} • /app/{onboardSlugPreview} • {form.city || 'India'}
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-black/25 border border-white/15 px-3.5 py-2 text-right backdrop-blur-xs">
                <div className="text-[10px] text-white/75 font-semibold uppercase tracking-wide">Year-1 Contract</div>
                <div className="text-base font-extrabold text-emerald-300">{formatINR(onboardYr1Total)}</div>
              </div>
            </div>
          </div>

          {/* Section 1: Institute Identity & Brand Color */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                <Palette className="h-3.5 w-3.5 text-blue-600" /> 1. Institute Profile &amp; Branding
              </span>
              <span className="text-[11px] text-slate-400">White-label theme</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Input
                label="Institute Name *"
                placeholder="e.g. Apex Career Institute"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
              <Input
                label="Institute Email *"
                type="email"
                placeholder="contact@institute.in"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
              <Input
                label="City"
                placeholder="Ahmedabad"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
              <Input
                label="Contact Phone / WhatsApp"
                placeholder="+91 98765 00000"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <ColorSwatchPicker
              label="White-Label Brand Color"
              value={form.primary_color}
              onChange={(hex) => setForm({ ...form, primary_color: hex })}
            />
          </div>

          {/* Section 2: Interactive SaaS Plan Selector & Fees */}
          <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-blue-50/40 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                <Layers className="h-3.5 w-3.5 text-indigo-600" /> 2. SaaS Tier &amp; Commercial Billing
              </span>
              <span className="text-[11px] font-semibold text-blue-700">Auto-generates setup &amp; support invoices</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              {onboardPlanCards.map((pc) => {
                const matched = plans.find((pl) => pl.slug === pc.slug);
                const sFee = Number(matched?.setup_fee ?? pc.defaultSetup);
                const mFee = Number(matched?.monthly_support_fee ?? pc.defaultMonthly);
                const active = form.plan === pc.slug;
                return (
                  <button
                    key={pc.slug}
                    type="button"
                    onClick={() => selectOnboardPlan(pc.slug)}
                    className={`relative rounded-xl border p-3 text-left transition-all duration-150 cursor-pointer hover:-translate-y-0.5 ${
                      active
                        ? 'bg-white border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                        : 'bg-white/75 border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-slate-900">{pc.title}</span>
                      {pc.popular && !active && (
                        <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[9px] font-bold">
                          Popular
                        </span>
                      )}
                      {active && <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />}
                    </div>
                    <div className="text-[11px] font-bold text-blue-700 mt-1">
                      {formatINR(sFee)} + {formatINR(mFee)}/mo
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{pc.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <Input
                label="One-Time Setup Fee (INR)"
                type="number"
                min="0"
                value={form.setup_fee}
                onChange={(e) => setForm({ ...form, setup_fee: e.target.value })}
              />
              <Input
                label="Monthly Support Fee (INR)"
                type="number"
                min="0"
                value={form.monthly_support_fee}
                onChange={(e) => setForm({ ...form, monthly_support_fee: e.target.value })}
              />
              <Select
                label="Initial Workspace Status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active (Live)</option>
                <option value="trial">Trial (30 Days)</option>
              </Select>
            </div>
          </div>

          {/* Section 3: Owner Credentials */}
          <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/45 to-white p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> 3. Institute Owner Portal Login
              </span>
              <div className="flex flex-wrap gap-1.5">
                {form.email && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, ownerEmail: p.email }))}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <Mail className="h-3 w-3" /> Copy Institute Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={generateOwnerPassword}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[10px] font-bold hover:bg-emerald-700 transition-colors cursor-pointer shadow-2xs"
                >
                  <Wand2 className="h-3 w-3" /> Generate Password
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <Input
                label="Owner Name *"
                placeholder="e.g. Rajesh Patel"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                required
              />
              <Input
                label="Owner Email *"
                type="email"
                placeholder="owner@institute.in"
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                required
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Owner Password *</label>
                <div className="relative">
                  <input
                    type={showOwnerPass ? 'text' : 'password'}
                    placeholder="Min 6 characters"
                    minLength={6}
                    value={form.ownerPassword}
                    onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 hover:border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerPass((s) => !s)}
                    aria-label={showOwnerPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showOwnerPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-semibold text-emerald-800">
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-2 py-0.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Public Website &amp; Admission Link
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-2 py-0.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> White-Label AI Test App
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-2 py-0.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> 7 Roles + 24 RBAC Permissions
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={onboarding}
              className="btn-shine shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${form.primary_color || '#2563eb'}, #4f46e5)`,
              }}
            >
              <Sparkles className="h-4 w-4" />
              {onboarding ? 'Provisioning Institute...' : 'Launch & Onboard Institute'}
            </Button>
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
