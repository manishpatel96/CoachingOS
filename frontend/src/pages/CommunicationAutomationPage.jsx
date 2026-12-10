import React, { useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  MessageSquare,
  Zap,
  Instagram,
  Play,
  Send,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Users,
  Clock,
  Sparkles,
  Filter,
  MessageCircle,
  Smartphone,
  ShieldCheck,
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
  StatCard,
  Badge,
  Tabs,
  Input,
  Select,
  Textarea,
  Modal,
  PageHero,
  PageSkeleton,
  EmptyState,
  AnimatedNumber,
  cn,
} from '../components/ui/Primitives';
import { MiniSparkline } from '../components/ui/Charts';

const NOTICE_TEMPLATES = [
  {
    label: 'Sunday Mock Test',
    title: 'Sunday Special Mock Test Notice',
    audience: 'all_parents',
    priority: 'important',
    message: 'Dear Parents, special offline/online mock test is scheduled this Sunday at 9:00 AM. Please ensure 100% attendance and punctual reporting.',
  },
  {
    label: 'PTM Invitation',
    title: 'Monthly Parent-Teacher Meeting (PTM)',
    audience: 'all_parents',
    priority: 'normal',
    message: 'Dear Parents, you are invited to our monthly PTM this Saturday (10:00 AM – 1:00 PM) to review attendance, test marks, and study plan.',
  },
  {
    label: 'Fee Due Alert',
    title: 'Installment Fee Reminder',
    audience: 'all_parents',
    priority: 'urgent',
    message: 'Reminder: Your ward’s upcoming fee installment due date is approaching. Please pay conveniently via UPI or your Parent Portal.',
  },
  {
    label: 'Extra Revision Class',
    title: 'Extra Doubt & Revision Session',
    audience: 'all_students',
    priority: 'normal',
    message: 'Dear Students, an extra numerical & doubt-solving class will be conducted tomorrow at 4:00 PM. Bring your study notes and test sheets.',
  },
];

const QUICK_MSG_SNIPPETS = [
  { label: 'Absent Alert', subject: 'Absent Follow-up', text: 'Namaste! Your ward was marked absent today. Kindly inform the batch coordinator if on leave.' },
  { label: 'Test Marks', subject: 'Test Performance Update', text: 'Recent test marks & PDF marksheet are now live on CoachingOS Parent Portal. Kindly review.' },
  { label: 'Homework Check', subject: 'Assignment Reminder', text: 'Please remind your ward to submit pending weekly assignment sheets in tomorrow’s class.' },
  { label: 'Fee Counseling', subject: 'Fee Follow-up Call', text: 'Follow-up regarding pending installment verification via UPI/Razorpay.' },
];

const IG_TEST_COMMENTS = [
  { label: 'FEE query', username: '@rohit_jee2026', post_title: 'JEE / NEET Admission Reel', comment_text: 'Please share FEE structure and batch timing!' },
  { label: 'ADMISSION inquiry', username: '@ananya_neet', post_title: '2026 Dropper Batch Highlights', comment_text: 'ADMISSION process and hostel details please!' },
  { label: 'Generic comment', username: '@fan_account', post_title: 'Toppers Celebration', comment_text: 'Great energy in classroom!' },
];

const PRIORITY_META = {
  urgent: { tone: 'rose', label: 'Urgent' },
  important: { tone: 'amber', label: 'Important' },
  normal: { tone: 'blue', label: 'Normal' },
};

const CHANNEL_META = {
  whatsapp: { tone: 'emerald', label: 'WhatsApp' },
  sms: { tone: 'blue', label: 'SMS' },
  call: { tone: 'purple', label: 'Phone Call' },
  in_app: { tone: 'slate', label: 'Portal' },
  email: { tone: 'indigo', label: 'Email' },
  all: { tone: 'indigo', label: 'WhatsApp + Portal' },
};

export default function CommunicationAutomationPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManageComm = hasPermission('communication.manage');
  const canAutomation = hasPermission('automation.manage');
  const canViewStudents = hasPermission('students.view');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('notices');

  const [notices, setNotices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [wfLogs, setWfLogs] = useState([]);
  const [igRules, setIgRules] = useState([]);
  const [igLogs, setIgLogs] = useState([]);

  // Filters & interactive confirmations
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticeAudienceFilter, setNoticeAudienceFilter] = useState('all');
  const [confirmDeleteNoticeId, setConfirmDeleteNoticeId] = useState(null);

  const [logSearch, setLogSearch] = useState('');
  const [logChannelFilter, setLogChannelFilter] = useState('all');

  // Forms
  const [sendingNotice, setSendingNotice] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    message: '',
    audience: 'all_parents',
    batch_id: '',
    channel: 'all',
    priority: 'important',
  });

  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgForm, setMsgForm] = useState({
    recipient_type: 'parent',
    recipient_id: '',
    recipient_name: '',
    recipient_phone: '',
    channel: 'whatsapp',
    subject: 'Parent Follow-up',
    message: '',
    call_duration_sec: 120,
    call_outcome: 'Connected & Positive',
  });

  // Workflow Modal & Form
  const [wfOpen, setWfOpen] = useState(false);
  const [wfForm, setWfForm] = useState({
    name: '',
    trigger_event: 'enquiry_created',
    action_type: 'send_whatsapp',
    template_message: '',
  });

  // Instagram Simulator & Rule Form
  const [igSim, setIgSim] = useState({
    username: '@rohit_jee2026',
    post_title: 'New JEE / NEET Batch Admission Reel',
    comment_text: 'Please share FEE structure and batch timing!',
  });
  const [lastIgResult, setLastIgResult] = useState(null);
  const [newRule, setNewRule] = useState({
    keyword: '',
    match_type: 'contains',
    reply_template: 'Hi {{username}}! Thanks for commenting. Check details & admission link in your DM!',
    auto_capture_lead: true,
    send_dm_link: true,
  });

  const loadAll = async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    try {
      const baseRequests = [
        api.get('/communication/notices'),
        api.get('/communication/logs').catch(() => ({ data: { data: [] } })),
        api.get('/institute/batches').catch(() => ({ data: { data: [] } })),
      ];
      if (canViewStudents) {
        baseRequests.push(api.get('/students').catch(() => ({ data: { data: [] } })));
      }
      const [nRes, lRes, bRes, sRes] = await Promise.all(baseRequests);
      setNotices(nRes.data.data || []);
      setLogs(lRes.data.data || []);
      setBatches(bRes.data.data || []);
      if (sRes) setStudents(sRes.data.data || []);

      if (canAutomation) {
        const [wfRes, igRes] = await Promise.all([
          api.get('/automation/workflows').catch(() => ({ data: { data: { workflows: [], logs: [] } } })),
          api.get('/automation/instagram').catch(() => ({ data: { data: { rules: [], logs: [] } } })),
        ]);
        setWorkflows(wfRes.data.data.workflows || []);
        setWfLogs(wfRes.data.data.logs || []);
        setIgRules(igRes.data.data.rules || []);
        setIgLogs(igRes.data.data.logs || []);
      }
    } catch {
      toast('Failed to load communication hub', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const metrics = useMemo(() => {
    const waCount = logs.filter((l) => l.channel === 'whatsapp').length;
    const smsCount = logs.filter((l) => l.channel === 'sms').length;
    const callCount = logs.filter((l) => l.channel === 'call').length;
    const noticeReach = notices.reduce((sum, n) => sum + Number(n.sent_count || 0), 0);
    const uniqueContacts = new Set(
      logs.map((l) => l.recipient_phone || l.recipient_name).filter(Boolean)
    ).size;
    const activeWf = workflows.filter((w) => w.is_active).length;
    const activeIg = igRules.filter((r) => r.is_active).length;
    const waShare = logs.length ? Math.round((waCount / logs.length) * 100) : 0;

    return {
      waCount,
      smsCount,
      callCount,
      noticeReach,
      uniqueContacts,
      activeWf,
      activeIg,
      waShare,
    };
  }, [notices, logs, workflows, igRules]);

  const filteredNotices = useMemo(() => {
    const q = noticeSearch.trim().toLowerCase();
    return notices.filter((n) => {
      if (noticeAudienceFilter !== 'all' && n.audience !== noticeAudienceFilter) return false;
      if (q) {
        const hay = `${n.title || ''} ${n.message || ''} ${n.batch_name || ''} ${n.created_by_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notices, noticeSearch, noticeAudienceFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logChannelFilter !== 'all' && l.channel !== logChannelFilter) return false;
      if (q) {
        const hay = `${l.recipient_name || ''} ${l.recipient_phone || ''} ${l.subject || ''} ${l.message || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logSearch, logChannelFilter]);

  const sendNotice = async (e) => {
    e.preventDefault();
    if (noticeForm.audience === 'batch' && !noticeForm.batch_id) {
      toast('Please select a target batch first', 'error');
      return;
    }
    setSendingNotice(true);
    try {
      const payload = {
        ...noticeForm,
        batch_id: noticeForm.audience === 'batch' ? noticeForm.batch_id || null : null,
      };
      const res = await api.post('/communication/notices', payload);
      toast(`Notice delivered to ${res.data.data.sentCount} recipients!`);
      setNoticeForm({
        title: '',
        message: '',
        audience: 'all_parents',
        batch_id: '',
        channel: 'all',
        priority: 'important',
      });
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to broadcast notice', 'error');
    } finally {
      setSendingNotice(false);
    }
  };

  const deleteNotice = async (id) => {
    try {
      await api.delete(`/communication/notices/${id}`);
      setConfirmDeleteNoticeId(null);
      toast('Notice removed from history');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete notice', 'error');
    }
  };

  const handleSelectStudentContact = (stuId) => {
    if (!stuId) return;
    const stu = students.find((s) => String(s.id) === String(stuId));
    if (!stu) return;
    const targetIsParent = msgForm.recipient_type === 'parent' && stu.parent_phone;
    setMsgForm((prev) => ({
      ...prev,
      recipient_id: stu.id,
      recipient_name: targetIsParent ? stu.parent_name || `${stu.name} (Parent)` : stu.name,
      recipient_phone: targetIsParent ? stu.parent_phone : stu.phone || stu.parent_phone || '',
    }));
  };

  const sendMessageOrCall = async (e) => {
    e.preventDefault();
    setSendingMsg(true);
    try {
      const payload = {
        ...msgForm,
        recipient_id: msgForm.recipient_id || null,
        call_duration_sec: msgForm.channel === 'call' ? Number(msgForm.call_duration_sec || 60) : null,
        call_outcome: msgForm.channel === 'call' ? msgForm.call_outcome : null,
      };
      await api.post('/communication/send', payload);
      toast(`${msgForm.channel.toUpperCase()} logged & queued successfully!`);
      setMsgForm((prev) => ({
        ...prev,
        recipient_id: '',
        recipient_name: '',
        recipient_phone: '',
        message: '',
      }));
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Dispatch failed', 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const toggleWorkflow = async (id) => {
    try {
      await api.patch(`/automation/workflows/${id}/toggle`);
      toast('Workflow status updated');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to toggle workflow', 'error');
    }
  };

  const runWorkflow = async (id) => {
    try {
      const res = await api.post(`/automation/workflows/${id}/run`);
      toast(res.data.data.summary);
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to run workflow', 'error');
    }
  };

  const deleteWorkflow = async (id) => {
    try {
      await api.delete(`/automation/workflows/${id}`);
      toast('Workflow deleted');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete workflow', 'error');
    }
  };

  const simulateInstagram = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/automation/instagram/simulate', igSim);
      const d = res.data.data;
      setLastIgResult(d);
      if (d.matched) {
        toast(`Auto-Replied to ${igSim.username} (Keyword: ${d.ruleKeyword})${d.leadId ? ` & Captured Lead #${d.leadId}` : ''}!`);
      } else {
        toast('Comment logged — no matching active keyword rule found', 'info');
      }
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Simulation failed', 'error');
    }
  };

  const addIgRule = async (e) => {
    e.preventDefault();
    try {
      await api.post('/automation/instagram/rules', newRule);
      toast('Instagram auto-reply rule created!');
      setNewRule((prev) => ({ ...prev, keyword: '' }));
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save rule', 'error');
    }
  };

  const toggleIgRule = async (id) => {
    try {
      await api.patch(`/automation/instagram/rules/${id}/toggle`);
      toast('Instagram rule toggled');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to toggle rule', 'error');
    }
  };

  const deleteIgRule = async (id) => {
    try {
      await api.delete(`/automation/instagram/rules/${id}`);
      toast('Instagram rule deleted');
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete rule', 'error');
    }
  };

  const createWorkflow = async (e) => {
    e.preventDefault();
    try {
      await api.post('/automation/workflows', wfForm);
      toast('Automation workflow created!');
      setWfOpen(false);
      setWfForm({ name: '', trigger_event: 'enquiry_created', action_type: 'send_whatsapp', template_message: '' });
      loadAll({ silent: true });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create workflow', 'error');
    }
  };

  if (loading) return <PageSkeleton />;

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (metrics.waShare / 100) * ringCircumference;

  return (
    <div className="space-y-5">
      <PageHero
        badge={canAutomation ? 'Omnichannel Messaging & Automation' : 'Omnichannel Parent & Student Messaging'}
        icon={MessageSquare}
        title="Communication,"
        highlight={canAutomation ? 'Workflows & Instagram' : 'Notices & Alerts'}
        subtitle={
          canAutomation
            ? 'Broadcast one-click notices, inspect WhatsApp/SMS & parent call logs, automate triggers, and capture Instagram comment leads.'
            : 'Broadcast batch & institute notices in one click, send direct WhatsApp/SMS updates, and maintain complete parent call logs.'
        }
        pills={[
          { label: 'Notices', value: notices.length, className: 'text-cyan-200' },
          { label: 'Delivery Logs', value: logs.length, className: 'text-emerald-200' },
          ...(canAutomation
            ? [
                { label: 'Workflows', value: workflows.length, className: 'text-amber-200' },
                { label: 'IG Rules', value: igRules.length, className: 'text-pink-200' },
              ]
            : [
                { label: 'WhatsApp', value: metrics.waCount, className: 'text-amber-200' },
                { label: 'Calls / SMS', value: metrics.callCount + metrics.smsCount, className: 'text-pink-200' },
              ]),
        ]}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadAll({ silent: true })}
              className="bg-white/12 text-white border-white/25 hover:bg-white/20 hover:text-white"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Sync Hub
            </Button>
            {canManageComm && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setTab('logs')}
              >
                <PhoneCall className="h-3.5 w-3.5 text-indigo-600" /> Log Call / SMS
              </Button>
            )}
            {canAutomation && (
              <Button
                size="sm"
                className="btn-shine shadow-lg"
                onClick={() => {
                  setTab('workflows');
                  setWfOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> New Workflow
              </Button>
            )}
          </>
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
                    <span className="text-base font-extrabold leading-none">{metrics.waShare}%</span>
                    <span className="text-[9px] uppercase tracking-wider text-emerald-200 mt-0.5">WhatsApp</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                    Dispatch Telemetry
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {logs.length} Messages &amp; Calls
                  </div>
                  <div className="text-[11px] text-white/75 mt-0.5">
                    {metrics.noticeReach.toLocaleString('en-IN')} notice deliveries
                  </div>
                </div>
              </div>
              <Badge tone="emerald" pulse className="bg-emerald-500/20 text-emerald-100 border-emerald-300/40 shrink-0">
                Active
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{metrics.waCount}</div>
                <div className="text-[10px] text-emerald-100">WhatsApp</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{metrics.smsCount}</div>
                <div className="text-[10px] text-cyan-100">SMS Logs</div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-center">
                <div className="text-sm font-extrabold text-white">{metrics.callCount}</div>
                <div className="text-[10px] text-amber-100">Parent Calls</div>
              </div>
            </div>
          </div>
        }
      />

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="blue"
          icon={Megaphone}
          title="Notices Broadcast"
          value={<AnimatedNumber value={notices.length} />}
          subtext={`${metrics.noticeReach.toLocaleString('en-IN')} recipient notifications`}
          rightSlot={<MiniSparkline data={[5, 8, 12, 15, 18, Math.max(1, notices.length)]} color="#2563eb" />}
          delayClass="delay-1"
          onClick={() => setTab('notices')}
        />
        <StatCard
          tone="emerald"
          icon={MessageCircle}
          title="WhatsApp Dispatches"
          value={<AnimatedNumber value={metrics.waCount} />}
          subtext={`${metrics.waShare}% of total outreach mix`}
          rightSlot={<MiniSparkline data={[12, 24, 40, 62, 85, Math.max(1, metrics.waCount)]} color="#059669" />}
          delayClass="delay-2"
          onClick={() => {
            setTab('logs');
            setLogChannelFilter('whatsapp');
          }}
        />
        <StatCard
          tone="amber"
          icon={PhoneCall}
          title="Parent Calls & SMS"
          value={<AnimatedNumber value={metrics.callCount + metrics.smsCount} />}
          subtext={`${metrics.callCount} calls • ${metrics.smsCount} SMS alerts`}
          rightSlot={<MiniSparkline data={[2, 4, 6, 8, 9, Math.max(1, metrics.callCount + metrics.smsCount)]} color="#d97706" />}
          delayClass="delay-3"
          onClick={() => {
            setTab('logs');
            setLogChannelFilter('call');
          }}
        />
        {canAutomation ? (
          <StatCard
            tone="purple"
            icon={Zap}
            title="Live Automations"
            value={<AnimatedNumber value={metrics.activeWf + metrics.activeIg} />}
            subtext={`${workflows.length} workflows • ${igRules.length} IG rules`}
            rightSlot={<MiniSparkline data={[1, 2, 3, 4, 5, Math.max(1, metrics.activeWf + metrics.activeIg)]} color="#7c3aed" />}
            delayClass="delay-4"
            onClick={() => setTab('workflows')}
          />
        ) : (
          <StatCard
            tone="purple"
            icon={Users}
            title="Contacts Reached"
            value={<AnimatedNumber value={metrics.uniqueContacts} />}
            subtext="Parents, students & staff reached"
            rightSlot={<MiniSparkline data={[6, 10, 14, 18, 22, Math.max(1, metrics.uniqueContacts)]} color="#7c3aed" />}
            delayClass="delay-4"
            onClick={() => {
              setTab('logs');
              setLogChannelFilter('all');
            }}
          />
        )}
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'notices', label: `One-Click Notice (${notices.length})`, icon: Megaphone },
          { key: 'logs', label: `WhatsApp / SMS / Calls (${logs.length})`, icon: MessageSquare },
          ...(canAutomation
            ? [
                { key: 'workflows', label: `Automation Workflows (${workflows.length})`, icon: Zap },
                { key: 'instagram', label: `Instagram Auto Comments (${igRules.length})`, icon: Instagram },
              ]
            : []),
        ]}
      />

      {/* TAB 1: ONE-CLICK NOTICE */}
      {tab === 'notices' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <Card className="lg:col-span-5 overflow-hidden h-fit">
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Megaphone className="h-4 w-4" />
                </span>
                <div>
                  <div>Broadcast One-Click Notice</div>
                  <div className="text-[11px] font-normal text-slate-500">
                    Delivers portal bell + WhatsApp/SMS queue instantly
                  </div>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {canManageComm ? (
                <>
                  {/* Quick Notice Templates */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      1-Click Notice Templates
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {NOTICE_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() =>
                            setNoticeForm((prev) => ({
                              ...prev,
                              title: tpl.title,
                              audience: tpl.audience,
                              priority: tpl.priority,
                              message: tpl.message,
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200/80 bg-blue-50/70 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" /> {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={sendNotice} className="space-y-3.5">
                    <Input
                      label="Title *"
                      placeholder="e.g. Sunday Special Test — Class 10 Mathematics"
                      value={noticeForm.title}
                      onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                      required
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <Select
                        label="Target Audience"
                        value={noticeForm.audience}
                        onChange={(e) => setNoticeForm({ ...noticeForm, audience: e.target.value })}
                      >
                        <option value="all_parents">All Parents</option>
                        <option value="all_students">All Students</option>
                        <option value="batch">Specific Batch</option>
                        <option value="staff">Staff Only</option>
                        <option value="all">Everyone (All Roles)</option>
                      </Select>
                      <Select
                        label="Delivery Channel"
                        value={noticeForm.channel}
                        onChange={(e) => setNoticeForm({ ...noticeForm, channel: e.target.value })}
                      >
                        <option value="all">WhatsApp + Portal</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="sms">SMS Alert</option>
                        <option value="in_app">Portal Bell Only</option>
                      </Select>
                    </div>

                    {noticeForm.audience === 'batch' && (
                      <Select
                        label="Select Batch *"
                        value={noticeForm.batch_id}
                        onChange={(e) => setNoticeForm({ ...noticeForm, batch_id: e.target.value })}
                        required
                      >
                        <option value="">Choose target batch...</option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </Select>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Notice Priority</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['normal', 'important', 'urgent'].map((pri) => {
                          const active = noticeForm.priority === pri;
                          return (
                            <button
                              key={pri}
                              type="button"
                              onClick={() => setNoticeForm({ ...noticeForm, priority: pri })}
                              className={cn(
                                'rounded-xl border py-2 px-3 text-xs font-bold capitalize transition-all cursor-pointer',
                                active
                                  ? pri === 'urgent'
                                    ? 'border-rose-500 bg-rose-50 text-rose-700 ring-2 ring-rose-500/20'
                                    : pri === 'important'
                                    ? 'border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-500/20'
                                    : 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-500/20'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              )}
                            >
                              {pri}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Textarea
                      label="Announcement Message *"
                      rows={4}
                      placeholder="Write a clear message for students, parents, or batch..."
                      value={noticeForm.message}
                      onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
                      required
                    />

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{noticeForm.message.length} characters</span>
                      <span className="font-semibold text-emerald-700 flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5" /> Portal + Delivery Logs synced
                      </span>
                    </div>

                    <Button type="submit" disabled={sendingNotice} className="w-full btn-shine">
                      <Megaphone className="h-4 w-4" />
                      {sendingNotice ? 'Broadcasting Notice...' : 'Send Notice Now'}
                    </Button>
                  </form>
                </>
              ) : (
                <EmptyState
                  icon={Megaphone}
                  title="Broadcast permission restricted"
                  description="Your role can review delivered notice history on the right."
                />
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
            <CardHeader className="flex-wrap gap-2">
              <div>
                <CardTitle>Sent Notice History ({filteredNotices.length})</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">Search broadcasts, filter by audience, or clean up drafts</p>
              </div>
            </CardHeader>

            <div className="px-5 pb-3 pt-1 flex flex-wrap items-center gap-2 border-b border-slate-100">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={noticeSearch}
                  onChange={(e) => setNoticeSearch(e.target.value)}
                  placeholder="Search notice title or content..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px]">
                {[
                  { k: 'all', l: 'All' },
                  { k: 'all_parents', l: 'Parents' },
                  { k: 'all_students', l: 'Students' },
                  { k: 'batch', l: 'Batch' },
                  { k: 'staff', l: 'Staff' },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setNoticeAudienceFilter(f.k)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer',
                      noticeAudienceFilter === f.k ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
            </div>

            <CardContent className="space-y-2.5 pt-4 max-h-[640px] overflow-y-auto text-xs">
              {filteredNotices.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No matching notices found"
                  description="Clear filters above or compose a new announcement using 1-Click Templates."
                />
              ) : (
                filteredNotices.map((n) => {
                  const priMeta = PRIORITY_META[n.priority] || PRIORITY_META.normal;
                  const chMeta = CHANNEL_META[n.channel] || CHANNEL_META.all;
                  const confirming = confirmDeleteNoticeId === n.id;
                  return (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-slate-200/80 bg-white hover:border-blue-200 hover:bg-blue-50/20 p-3.5 transition-all space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="font-bold text-slate-900 text-sm">{n.title}</span>
                          <Badge pulse={n.priority === 'urgent'} tone={priMeta.tone}>
                            {priMeta.label}
                          </Badge>
                          <Badge tone={chMeta.tone}>{chMeta.label}</Badge>
                          {n.batch_name && <Badge tone="purple">{n.batch_name}</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge tone="blue">{n.sent_count} Recipients</Badge>
                          {canManageComm && (
                            confirming ? (
                              <button
                                type="button"
                                onClick={() => deleteNotice(n.id)}
                                onMouseLeave={() => setConfirmDeleteNoticeId(null)}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                              >
                                Delete?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteNoticeId(n.id)}
                                title="Delete Notice"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{n.message}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
                        <span className="capitalize">
                          Audience: {n.audience.replace('_', ' ')} {n.created_by_name ? `• By ${n.created_by_name}` : ''}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {new Date(n.created_at).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: WHATSAPP / SMS / CALLS */}
      {tab === 'logs' && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <Card className="lg:col-span-4 overflow-hidden h-fit">
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 to-teal-500" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-emerald-600" /> Send Message / Log Call
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {canManageComm ? (
                <form onSubmit={sendMessageOrCall} className="space-y-3">
                  <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    {[
                      { k: 'whatsapp', l: 'WhatsApp', Icon: MessageCircle },
                      { k: 'sms', l: 'SMS', Icon: Smartphone },
                      { k: 'call', l: 'Phone Call', Icon: PhoneCall },
                    ].map(({ k, l, Icon }) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMsgForm({ ...msgForm, channel: k })}
                        className={cn(
                          'flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
                          msgForm.channel === k ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" /> {l}
                      </button>
                    ))}
                  </div>

                  {students.length > 0 && (
                    <Select
                      label="Quick Autofill from Students"
                      value={msgForm.recipient_id}
                      onChange={(e) => handleSelectStudentContact(e.target.value)}
                    >
                      <option value="">Select student / parent contact (optional)...</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.enrollment_id}) {s.parent_phone ? `• Parent: ${s.parent_phone}` : ''}
                        </option>
                      ))}
                    </Select>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Recipient Type"
                      value={msgForm.recipient_type}
                      onChange={(e) => setMsgForm({ ...msgForm, recipient_type: e.target.value })}
                    >
                      <option value="parent">Parent</option>
                      <option value="student">Student</option>
                      <option value="enquiry">Admission Lead</option>
                      <option value="staff">Staff</option>
                    </Select>
                    <Input
                      label="Subject"
                      value={msgForm.subject}
                      onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })}
                    />
                  </div>

                  <Input
                    label="Recipient Name *"
                    placeholder="e.g. Rajesh Shah"
                    value={msgForm.recipient_name}
                    onChange={(e) => setMsgForm({ ...msgForm, recipient_name: e.target.value })}
                    required
                  />
                  <Input
                    label="Phone Number *"
                    placeholder="e.g. +91-9825010001"
                    value={msgForm.recipient_phone}
                    onChange={(e) => setMsgForm({ ...msgForm, recipient_phone: e.target.value })}
                    required
                  />

                  {msgForm.channel === 'call' && (
                    <div className="grid grid-cols-2 gap-3">
                      <Select
                        label="Call Outcome"
                        value={msgForm.call_outcome}
                        onChange={(e) => setMsgForm({ ...msgForm, call_outcome: e.target.value })}
                      >
                        <option value="Connected & Positive">Connected &amp; Positive</option>
                        <option value="Callback Requested">Callback Requested</option>
                        <option value="No Answer / Busy">No Answer / Busy</option>
                        <option value="Fee Follow-up Agreed">Fee Follow-up Agreed</option>
                        <option value="PTM Confirmed">PTM Confirmed</option>
                      </Select>
                      <Input
                        label="Duration (sec)"
                        type="number"
                        min="5"
                        value={msgForm.call_duration_sec}
                        onChange={(e) => setMsgForm({ ...msgForm, call_duration_sec: e.target.value })}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500">Quick Follow-up Snippets</div>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_MSG_SNIPPETS.map((sn) => (
                        <button
                          key={sn.label}
                          type="button"
                          onClick={() => setMsgForm((p) => ({ ...p, subject: sn.subject, message: sn.text }))}
                          className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 hover:bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 cursor-pointer"
                        >
                          {sn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Textarea
                    label="Message / Call Notes *"
                    rows={3}
                    placeholder="Enter WhatsApp message, SMS text, or summary of parent call..."
                    value={msgForm.message}
                    onChange={(e) => setMsgForm({ ...msgForm, message: e.target.value })}
                    required
                  />
                  <Button type="submit" disabled={sendingMsg} className="w-full btn-shine">
                    <Send className="h-4 w-4" />
                    {sendingMsg ? 'Dispatching...' : msgForm.channel === 'call' ? 'Save Call Log' : `Send ${msgForm.channel.toUpperCase()}`}
                  </Button>
                </form>
              ) : (
                <EmptyState
                  icon={MessageSquare}
                  title="Send/Log permission restricted"
                  description="Review outbound communication logs on the right."
                />
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-8 overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 to-blue-600" />
            <CardHeader className="flex-wrap gap-2">
              <div>
                <CardTitle>Communication Audit Log ({filteredLogs.length})</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">Filter by channel or search recipient phone &amp; message</p>
              </div>
            </CardHeader>

            <div className="px-5 pb-3 pt-1 flex flex-wrap items-center gap-2 border-b border-slate-100">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search recipient, phone, subject or notes..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px]">
                {[
                  { k: 'all', l: `All (${logs.length})` },
                  { k: 'whatsapp', l: `WhatsApp (${metrics.waCount})` },
                  { k: 'sms', l: `SMS (${metrics.smsCount})` },
                  { k: 'call', l: `Calls (${metrics.callCount})` },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setLogChannelFilter(f.k)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer',
                      logChannelFilter === f.k ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
            </div>

            <CardContent className="divide-y divide-slate-100 text-xs max-h-[600px] overflow-y-auto pt-2">
              {filteredLogs.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No communication logs match"
                  description="Send a direct WhatsApp/SMS message or adjust channel filters above."
                />
              ) : (
                filteredLogs.map((l) => {
                  const cMeta = CHANNEL_META[l.channel] || CHANNEL_META.whatsapp;
                  return (
                    <div key={l.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors flex justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{l.recipient_name}</span>
                          {l.recipient_phone && <span className="text-slate-500 font-mono text-[11px]">{l.recipient_phone}</span>}
                          {l.subject && <Badge tone="slate">{l.subject}</Badge>}
                        </div>
                        <div className="text-slate-600">{l.message}</div>
                        {l.call_outcome && (
                          <div className="text-[11px] text-purple-700 font-semibold">
                            Outcome: {l.call_outcome} {l.call_duration_sec ? `(${l.call_duration_sec}s)` : ''}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="flex items-center justify-end gap-1">
                          <Badge tone={cMeta.tone}>{cMeta.label}</Badge>
                          <Badge tone="emerald">
                            <CheckCircle2 className="h-3 w-3" /> {l.status}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(l.created_at).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: AUTOMATION WORKFLOWS */}
      {tab === 'workflows' && canAutomation && (
        <div className="space-y-4 animate-fade-in">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Automated Trigger Workflows</h3>
              <p className="text-xs text-slate-500">
                Execute event-driven parent WhatsApp alerts, fee reminders, and absence triggers
              </p>
            </div>
            <Button size="sm" className="btn-shine" onClick={() => setWfOpen(true)}>
              <Plus className="h-4 w-4" /> Create Workflow
            </Button>
          </Card>

          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              {workflows.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={Zap}
                    title="No automation workflows configured"
                    description="Create your first trigger rule (e.g., Fee Overdue Reminder or Absent Alert)."
                    action={
                      <Button size="sm" onClick={() => setWfOpen(true)}>
                        <Plus className="h-4 w-4" /> Create Workflow
                      </Button>
                    }
                  />
                </Card>
              ) : (
                workflows.map((w) => (
                  <Card key={w.id} interactive className="overflow-hidden">
                    <div className={cn('h-1 w-full', w.is_active ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-200')} />
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{w.name}</h3>
                          <Badge pulse={Boolean(w.is_active)} tone={w.is_active ? 'emerald' : 'slate'}>
                            {w.is_active ? 'Live' : 'Paused'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Trigger: <span className="font-mono font-semibold text-blue-700">{w.trigger_event}</span> → Action:{' '}
                          <span className="font-semibold text-slate-700">{w.action_type}</span>
                        </p>
                        <p className="text-xs text-slate-600 mt-2 rounded-xl bg-slate-50 p-2.5 border border-slate-100">
                          {w.template_message}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <Button size="xs" variant="secondary" onClick={() => toggleWorkflow(w.id)}>
                          {w.is_active ? 'Pause' : 'Enable'}
                        </Button>
                        <Button size="xs" onClick={() => runWorkflow(w.id)}>
                          <Play className="h-3 w-3" /> Run ({w.runs_count})
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => deleteWorkflow(w.id)} title="Delete Workflow">
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>

            <Card className="lg:col-span-5 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-indigo-500 to-violet-600" />
              <CardHeader><CardTitle>Automation Execution Logs</CardTitle></CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs max-h-[520px] overflow-y-auto">
                {wfLogs.length === 0 ? (
                  <p className="py-8 text-center text-slate-400">Run a workflow to inspect execution results here</p>
                ) : (
                  wfLogs.map((al) => (
                    <div key={al.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{al.workflow_name}</span>
                        <Badge tone="emerald">{al.status}</Badge>
                      </div>
                      <div className="text-slate-600">{al.result_summary}</div>
                      <div className="text-[10px] text-slate-400">{new Date(al.created_at).toLocaleString('en-IN')}</div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: INSTAGRAM AUTO COMMENTS */}
      {tab === 'instagram' && canAutomation && (
        <div className="grid lg:grid-cols-12 gap-5 animate-fade-in">
          <div className="lg:col-span-5 space-y-5">
            <Card className="border-pink-200/80 overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Instagram className="h-4 w-4 text-pink-600" /> Test Instagram Comment Webhook
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {IG_TEST_COMMENTS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => setIgSim({ username: c.username, post_title: c.post_title, comment_text: c.comment_text })}
                      className="rounded-lg border border-pink-200 bg-pink-50/70 hover:bg-pink-100 px-2.5 py-1 text-[11px] font-semibold text-pink-700 cursor-pointer"
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={simulateInstagram} className="space-y-3">
                  <Input
                    label="Instagram Handle"
                    value={igSim.username}
                    onChange={(e) => setIgSim({ ...igSim, username: e.target.value })}
                    required
                  />
                  <Input
                    label="Reel / Post Title"
                    value={igSim.post_title}
                    onChange={(e) => setIgSim({ ...igSim, post_title: e.target.value })}
                  />
                  <Textarea
                    label="Incoming Comment Text"
                    rows={2}
                    value={igSim.comment_text}
                    onChange={(e) => setIgSim({ ...igSim, comment_text: e.target.value })}
                    required
                  />
                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-pink-600 to-rose-600 border-pink-600 hover:from-pink-700 hover:to-rose-700 btn-shine"
                  >
                    Simulate Auto-Reply + Lead Capture
                  </Button>
                </form>

                {lastIgResult && (
                  <div
                    className={cn(
                      'rounded-xl border p-3 text-xs space-y-1',
                      lastIgResult.matched ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-700'
                    )}
                  >
                    <div className="font-bold">
                      {lastIgResult.matched
                        ? `Matched Keyword "${lastIgResult.ruleKeyword}"`
                        : 'No Keyword Rule Matched'}
                    </div>
                    {lastIgResult.reply && <div>Auto-Reply: &ldquo;{lastIgResult.reply}&rdquo;</div>}
                    {lastIgResult.leadId && (
                      <div className="font-semibold text-blue-700">Captured Admission Lead #{lastIgResult.leadId}</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Add Keyword Auto-Reply Rule</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={addIgRule} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Trigger Keyword *"
                      placeholder="e.g. SCHOLARSHIP"
                      value={newRule.keyword}
                      onChange={(e) => setNewRule({ ...newRule, keyword: e.target.value })}
                      required
                    />
                    <Select
                      label="Match Mode"
                      value={newRule.match_type}
                      onChange={(e) => setNewRule({ ...newRule, match_type: e.target.value })}
                    >
                      <option value="contains">Contains Keyword</option>
                      <option value="exact">Exact Match</option>
                    </Select>
                  </div>
                  <Textarea
                    label="Auto-Reply Template *"
                    rows={3}
                    value={newRule.reply_template}
                    onChange={(e) => setNewRule({ ...newRule, reply_template: e.target.value })}
                    required
                  />
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRule.auto_capture_lead}
                        onChange={(e) => setNewRule({ ...newRule, auto_capture_lead: e.target.checked })}
                      />
                      Auto-Capture Lead
                    </label>
                    <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRule.send_dm_link}
                        onChange={(e) => setNewRule({ ...newRule, send_dm_link: e.target.checked })}
                      />
                      Send Admission DM
                    </label>
                  </div>
                  <Button type="submit" variant="secondary" className="w-full">
                    Save Auto-Comment Rule
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <Card>
              <CardHeader><CardTitle>Active Keyword Rules ({igRules.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {igRules.length === 0 ? (
                  <EmptyState
                    icon={Instagram}
                    title="No Instagram keyword rules yet"
                    description="Create a keyword rule like FEE, BATCH, or SCHOLARSHIP on the left."
                  />
                ) : (
                  igRules.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 p-3 flex justify-between gap-3 hover:border-pink-200 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="purple">Keyword: {r.keyword}</Badge>
                          <Badge tone="slate">{r.match_type || 'contains'}</Badge>
                          {r.auto_capture_lead ? <Badge tone="blue">Lead Capture</Badge> : null}
                          <span className="text-slate-400">{r.triggers_count} replies sent</span>
                        </div>
                        <p className="text-slate-700 mt-1.5">{r.reply_template}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge pulse={Boolean(r.is_active)} tone={r.is_active ? 'emerald' : 'slate'}>
                          {r.is_active ? 'Live' : 'Off'}
                        </Badge>
                        <Button size="xs" variant="secondary" onClick={() => toggleIgRule(r.id)}>
                          {r.is_active ? 'Pause' : 'Enable'}
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => deleteIgRule(r.id)} title="Delete Rule">
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Instagram Auto-Reply &amp; Lead Logs</CardTitle></CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs max-h-80 overflow-y-auto">
                {igLogs.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">No Instagram comments processed yet</p>
                ) : (
                  igLogs.map((l) => (
                    <div key={l.id} className="py-2.5 space-y-1">
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-bold text-slate-900">{l.instagram_username}</span>
                        <div className="flex items-center gap-1.5">
                          {l.lead_enquiry_id && <Badge tone="blue">Lead #{l.lead_enquiry_id}</Badge>}
                          <Badge tone={l.status === 'replied' ? 'emerald' : 'slate'}>{l.status}</Badge>
                        </div>
                      </div>
                      <div className="text-slate-600">Comment: &ldquo;{l.comment_text}&rdquo;</div>
                      {l.auto_reply_text && (
                        <div className="text-blue-700 font-medium bg-blue-50/70 rounded-lg px-2.5 py-1">
                          Auto-Reply: &ldquo;{l.auto_reply_text}&rdquo;
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Create Automation Workflow Modal */}
      <Modal
        open={wfOpen}
        onClose={() => setWfOpen(false)}
        title="Create Automation Workflow"
        subtitle="Automate WhatsApp, SMS, and staff notifications on institute events"
        icon={Zap}
        badge="Auto Trigger"
      >
        <form onSubmit={createWorkflow} className="space-y-3.5">
          <Input
            label="Workflow Name *"
            placeholder="e.g. Daily Absent Alert to Parents"
            value={wfForm.name}
            onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })}
            required
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              label="Trigger Event"
              value={wfForm.trigger_event}
              onChange={(e) => setWfForm({ ...wfForm, trigger_event: e.target.value })}
            >
              <option value="enquiry_created">Enquiry Created</option>
              <option value="student_absent">Student Absent</option>
              <option value="fee_overdue">Fee Overdue</option>
              <option value="exam_published">Exam Published</option>
              <option value="admission_confirmed">Admission Confirmed</option>
              <option value="instagram_comment">Instagram Comment</option>
            </Select>
            <Select
              label="Action"
              value={wfForm.action_type}
              onChange={(e) => setWfForm({ ...wfForm, action_type: e.target.value })}
            >
              <option value="send_whatsapp">Send WhatsApp</option>
              <option value="send_sms">Send SMS</option>
              <option value="create_followup">Create Follow-up</option>
              <option value="notify_staff">Notify Staff</option>
            </Select>
          </div>
          <Textarea
            label="Message Template *"
            rows={3}
            placeholder="Dear Parent, ..."
            value={wfForm.template_message}
            onChange={(e) => setWfForm({ ...wfForm, template_message: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setWfOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="btn-shine">
              Create Workflow
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
