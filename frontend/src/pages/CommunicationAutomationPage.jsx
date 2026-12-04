import React, { useEffect, useState } from 'react';
import { Megaphone, MessageSquare, Zap, Instagram, Play, Send, PhoneCall, Plus } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, Tabs, Input, Select, Textarea, Modal } from '../components/ui/Primitives';

export default function CommunicationAutomationPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canAutomation = hasPermission('automation.manage');
  const [tab, setTab] = useState('notices');
  const [wfOpen, setWfOpen] = useState(false);
  const [wfForm, setWfForm] = useState({ name: '', trigger_event: 'enquiry_created', action_type: 'send_whatsapp', template_message: '' });

  const [notices, setNotices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [wfLogs, setWfLogs] = useState([]);
  const [igRules, setIgRules] = useState([]);
  const [igLogs, setIgLogs] = useState([]);

  const [noticeForm, setNoticeForm] = useState({ title: '', message: '', audience: 'all_parents', channel: 'all', priority: 'important' });
  const [msgForm, setMsgForm] = useState({ recipient_name: '', recipient_phone: '', channel: 'whatsapp', subject: 'Parent Follow-up', message: '', call_duration_sec: 120, call_outcome: 'Connected & Positive' });
  const [igSim, setIgSim] = useState({ username: '@rohit_jee2026', post_title: 'New JEE / NEET Batch Admission Reel', comment_text: 'Please share FEE structure and batch timing!' });
  const [newRule, setNewRule] = useState({ keyword: '', reply_template: 'Hi {{username}}! Thanks for commenting. We sent our details in your DM!', auto_capture_lead: true });

  const loadAll = async () => {
    try {
      const [nRes, lRes] = await Promise.all([
        api.get('/communication/notices'),
        api.get('/communication/logs').catch(() => ({ data: { data: [] } })),
      ]);
      setNotices(nRes.data.data || []);
      setLogs(lRes.data.data || []);

      const [wfRes, igRes] = await Promise.all([
        api.get('/automation/workflows').catch(() => ({ data: { data: { workflows: [], logs: [] } } })),
        api.get('/automation/instagram').catch(() => ({ data: { data: { rules: [], logs: [] } } })),
      ]);
      setWorkflows(wfRes.data.data.workflows || []);
      setWfLogs(wfRes.data.data.logs || []);
      setIgRules(igRes.data.data.rules || []);
      setIgLogs(igRes.data.data.logs || []);
    } catch {
      toast('Failed to load communication hub', 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const sendNotice = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/communication/notices', noticeForm);
      toast(`Notice sent to ${res.data.data.sentCount} recipients!`);
      setNoticeForm({ title: '', message: '', audience: 'all_parents', channel: 'all', priority: 'important' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const sendMessageOrCall = async (e) => {
    e.preventDefault();
    try {
      await api.post('/communication/send', msgForm);
      toast(`${msgForm.channel.toUpperCase()} logged & dispatched!`);
      setMsgForm({ ...msgForm, recipient_name: '', recipient_phone: '', message: '' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const toggleWorkflow = async (id) => {
    await api.patch(`/automation/workflows/${id}/toggle`);
    loadAll();
  };

  const runWorkflow = async (id) => {
    const res = await api.post(`/automation/workflows/${id}/run`);
    toast(res.data.data.summary);
    loadAll();
  };

  const simulateInstagram = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/automation/instagram/simulate', igSim);
      const d = res.data.data;
      if (d.matched) toast(`Auto-Replied to ${igSim.username} (Keyword: ${d.ruleKeyword}) & Captured Lead #${d.leadId}!`);
      else toast('No keyword rule matched this comment', 'info');
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Simulation failed', 'error');
    }
  };

  const addIgRule = async (e) => {
    e.preventDefault();
    try {
      await api.post('/automation/instagram/rules', newRule);
      toast('Instagram auto-reply rule created!');
      setNewRule({ ...newRule, keyword: '' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const toggleIgRule = async (id) => {
    await api.patch(`/automation/instagram/rules/${id}/toggle`);
    toast('Instagram rule toggled');
    loadAll();
  };

  const createWorkflow = async (e) => {
    e.preventDefault();
    try {
      await api.post('/automation/workflows', wfForm);
      toast('Automation workflow created!');
      setWfOpen(false);
      setWfForm({ name: '', trigger_event: 'enquiry_created', action_type: 'send_whatsapp', template_message: '' });
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
            <MessageSquare className="h-4 w-4" />
          </span>
          Communication, Workflows &amp; Instagram Automation
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          One-Click Notices, WhatsApp &amp; SMS gateway logs, Parent Call tracking, Workflows &amp; Instagram Auto-Comments
        </p>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'notices', label: 'One-Click Notice', icon: Megaphone },
          { key: 'logs', label: 'WhatsApp / SMS / Calls', icon: MessageSquare },
          ...(canAutomation
            ? [
                { key: 'workflows', label: 'Automation Workflows', icon: Zap },
                { key: 'instagram', label: 'Instagram Auto Comments', icon: Instagram },
              ]
            : []),
        ]}
      />

      {tab === 'notices' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader><CardTitle>Broadcast One-Click Notice</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={sendNotice} className="space-y-3">
                <Input label="Title *" value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} required />
                <div className="grid grid-cols-2 gap-3">
                  <Select label="Audience" value={noticeForm.audience} onChange={(e) => setNoticeForm({ ...noticeForm, audience: e.target.value })}>
                    <option value="all_parents">All Parents</option>
                    <option value="all_students">All Students</option>
                    <option value="staff">Staff</option>
                    <option value="all">Everyone</option>
                  </Select>
                  <Select label="Channel" value={noticeForm.channel} onChange={(e) => setNoticeForm({ ...noticeForm, channel: e.target.value })}>
                    <option value="all">WhatsApp + Portal</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="sms">SMS</option>
                    <option value="in_app">Portal Only</option>
                  </Select>
                </div>
                <Textarea label="Announcement Message *" rows={4} value={noticeForm.message} onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })} required />
                <Button type="submit" className="w-full"><Megaphone className="h-4 w-4" /> Send Notice Now</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Sent Notice History</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {notices.map((n) => (
                <div key={n.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900 text-sm">{n.title}</span>
                    <Badge tone="blue">{n.sent_count} recipients</Badge>
                  </div>
                  <p className="text-slate-600 mt-1">{n.message}</p>
                  <div className="text-[11px] text-slate-400 mt-1">{n.audience.replace('_', ' ')} • {n.channel} • {new Date(n.created_at).toLocaleString('en-IN')}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'logs' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4">
            <CardHeader><CardTitle className="flex items-center gap-2"><PhoneCall className="h-4 w-4 text-blue-600" /> Send Message / Log Call</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={sendMessageOrCall} className="space-y-3">
                <Input label="Recipient Name *" value={msgForm.recipient_name} onChange={(e) => setMsgForm({ ...msgForm, recipient_name: e.target.value })} required />
                <Input label="Phone *" value={msgForm.recipient_phone} onChange={(e) => setMsgForm({ ...msgForm, recipient_phone: e.target.value })} required />
                <Select label="Channel" value={msgForm.channel} onChange={(e) => setMsgForm({ ...msgForm, channel: e.target.value })}>
                  <option value="whatsapp">WhatsApp Business</option>
                  <option value="sms">SMS</option>
                  <option value="call">Phone Call Log</option>
                </Select>
                {msgForm.channel === 'call' && (
                  <Input label="Call Outcome" value={msgForm.call_outcome} onChange={(e) => setMsgForm({ ...msgForm, call_outcome: e.target.value })} />
                )}
                <Textarea label="Message / Call Notes *" rows={3} value={msgForm.message} onChange={(e) => setMsgForm({ ...msgForm, message: e.target.value })} required />
                <Button type="submit" className="w-full"><Send className="h-4 w-4" /> Dispatch / Log</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader><CardTitle>Communication Audit Log</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs max-h-[520px] overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 px-2 rounded-xl hover:bg-slate-50 transition-colors flex justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{l.recipient_name} <span className="text-slate-400">({l.recipient_phone})</span></div>
                    <div className="text-slate-600 mt-0.5">{l.message}</div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <Badge tone={l.channel === 'whatsapp' ? 'emerald' : l.channel === 'call' ? 'indigo' : 'blue'}>{l.channel}</Badge>
                    <div className="text-[10px] text-slate-400">{new Date(l.created_at).toLocaleString('en-IN')}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'workflows' && canAutomation && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setWfOpen(true)}><Plus className="h-4 w-4" /> Create Workflow</Button>
          </div>
          <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {workflows.map((w) => (
              <Card key={w.id} interactive className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{w.name}</h3>
                      <Badge pulse={Boolean(w.is_active)} tone={w.is_active ? 'emerald' : 'slate'}>
                        {w.is_active ? 'Live' : 'Paused'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Trigger: <span className="font-mono font-semibold text-blue-700">{w.trigger_event}</span> → Action: {w.action_type}
                    </p>
                    <p className="text-xs text-slate-600 mt-2 rounded-xl bg-slate-50 p-2.5 border border-slate-100">{w.template_message}</p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Button size="xs" variant="secondary" onClick={() => toggleWorkflow(w.id)}>{w.is_active ? 'Pause' : 'Enable'}</Button>
                    <Button size="xs" onClick={() => runWorkflow(w.id)}><Play className="h-3 w-3" /> Run ({w.runs_count})</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <Card className="lg:col-span-5">
            <CardHeader><CardTitle>Automation Execution Logs</CardTitle></CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {wfLogs.map((al) => (
                <div key={al.id} className="py-2.5">
                  <div className="font-bold text-slate-900">{al.workflow_name}</div>
                  <div className="text-slate-600">{al.result_summary}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{new Date(al.created_at).toLocaleString('en-IN')}</div>
                </div>
              ))}
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {tab === 'instagram' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-5">
            <Card className="border-pink-200/80 overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500" />
              <CardHeader><CardTitle className="flex items-center gap-2"><Instagram className="h-4 w-4 text-pink-600" /> Test Instagram Comment Webhook</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={simulateInstagram} className="space-y-3">
                  <Input label="Instagram Handle" value={igSim.username} onChange={(e) => setIgSim({ ...igSim, username: e.target.value })} required />
                  <Input label="Reel / Post Title" value={igSim.post_title} onChange={(e) => setIgSim({ ...igSim, post_title: e.target.value })} />
                  <Textarea label="Incoming Comment Text" rows={2} value={igSim.comment_text} onChange={(e) => setIgSim({ ...igSim, comment_text: e.target.value })} required />
                  <Button type="submit" className="w-full bg-gradient-to-r from-pink-600 to-rose-600 border-pink-600 hover:from-pink-700 hover:to-rose-700">
                    Simulate Auto-Reply + Lead Capture
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Add Keyword Auto-Reply Rule</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={addIgRule} className="space-y-3">
                  <Input label="Trigger Keyword *" placeholder="e.g. SCHOLARSHIP" value={newRule.keyword} onChange={(e) => setNewRule({ ...newRule, keyword: e.target.value })} required />
                  <Textarea label="Auto-Reply Template *" rows={3} value={newRule.reply_template} onChange={(e) => setNewRule({ ...newRule, reply_template: e.target.value })} required />
                  <Button type="submit" variant="secondary" className="w-full">Save Auto-Comment Rule</Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <Card>
              <CardHeader><CardTitle>Active Keyword Rules</CardTitle></CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {igRules.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex justify-between gap-3 hover:border-pink-200 transition-colors">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone="purple">Keyword: {r.keyword}</Badge>
                        <span className="text-slate-400">{r.triggers_count} auto-replies sent</span>
                      </div>
                      <p className="text-slate-700 mt-1.5">{r.reply_template}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge pulse={Boolean(r.is_active)} tone={r.is_active ? 'emerald' : 'slate'}>{r.is_active ? 'Live' : 'Off'}</Badge>
                      <Button size="xs" variant="secondary" onClick={() => toggleIgRule(r.id)}>
                        {r.is_active ? 'Pause' : 'Enable'}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Instagram Auto-Reply &amp; Lead Logs</CardTitle></CardHeader>
              <CardContent className="divide-y divide-slate-100 text-xs">
                {igLogs.map((l) => (
                  <div key={l.id} className="py-2.5">
                    <div className="flex justify-between">
                      <span className="font-bold text-slate-900">{l.instagram_username}</span>
                      <Badge tone={l.status === 'replied' ? 'emerald' : 'slate'}>{l.status}</Badge>
                    </div>
                    <div className="text-slate-600 mt-0.5">Comment: &ldquo;{l.comment_text}&rdquo;</div>
                    {l.auto_reply_text && <div className="text-blue-700 font-medium mt-1">Auto-Reply: &ldquo;{l.auto_reply_text}&rdquo;</div>}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
      <Modal open={wfOpen} onClose={() => setWfOpen(false)} title="Create Automation Workflow">
        <form onSubmit={createWorkflow} className="space-y-3">
          <Input label="Workflow Name *" value={wfForm.name} onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Trigger Event" value={wfForm.trigger_event} onChange={(e) => setWfForm({ ...wfForm, trigger_event: e.target.value })}>
              <option value="enquiry_created">Enquiry Created</option>
              <option value="student_absent">Student Absent</option>
              <option value="fee_overdue">Fee Overdue</option>
              <option value="exam_published">Exam Published</option>
              <option value="admission_confirmed">Admission Confirmed</option>
            </Select>
            <Select label="Action" value={wfForm.action_type} onChange={(e) => setWfForm({ ...wfForm, action_type: e.target.value })}>
              <option value="send_whatsapp">Send WhatsApp</option>
              <option value="send_sms">Send SMS</option>
              <option value="notify_staff">Notify Staff</option>
            </Select>
          </div>
          <Textarea label="Message Template *" rows={3} value={wfForm.template_message} onChange={(e) => setWfForm({ ...wfForm, template_message: e.target.value })} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setWfOpen(false)}>Cancel</Button>
            <Button type="submit">Create Workflow</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
