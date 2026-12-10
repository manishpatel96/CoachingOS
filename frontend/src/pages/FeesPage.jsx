import React, { useEffect, useState } from 'react';
import { IndianRupee, Download, BellRing, CheckCircle2, XCircle, Plus, QrCode, Wallet, AlertTriangle } from 'lucide-react';
import api, { downloadProtectedFile } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/AuthContext';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  StatCard,
  AnimatedNumber,
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  PageHero,
  formatINR,
} from '../components/ui/Primitives';

export default function FeesPage() {
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('fees.manage');

  const [tab, setTab] = useState('accounts');
  const [accounts, setAccounts] = useState([]);
  const [payments, setPayments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');

  const [collectOpen, setCollectOpen] = useState(false);
  const [collectForm, setCollectForm] = useState({
    student_id: '',
    amount: '',
    payment_method: 'upi',
    transaction_ref: '',
    notes: '',
  });
  const [upiIntent, setUpiIntent] = useState(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    category: 'Operations',
    title: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'upi',
  });
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ name: '', total_amount: '', installments_count: 3, description: '' });

  const loadFees = async () => {
    try {
      const [aRes, pRes, fpRes, exRes] = await Promise.all([
        api.get('/fees/accounts', { params: { status: statusFilter } }),
        api.get('/fees/payments'),
        api.get('/fees/plans'),
        api.get('/fees/expenses'),
      ]);
      setAccounts(aRes.data.data);
      setPayments(pRes.data.data);
      setPlans(fpRes.data.data);
      setExpenses(exRes.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load fees data', 'error');
    }
  };

  useEffect(() => {
    loadFees();
  }, [statusFilter]);

  const handleCollectFee = async (e) => {
    e.preventDefault();
    if (!collectForm.student_id) {
      toast('Please select a student account first', 'error');
      return;
    }
    try {
      const res = await api.post('/fees/collect', collectForm);
      toast(`Payment recorded! Receipt: ${res.data.data.receiptNo}`);
      setCollectOpen(false);
      setUpiIntent(null);
      loadFees();
    } catch (err) {
      toast(err.response?.data?.message || 'Collection failed', 'error');
    }
  };

  const generateUpi = async (studentId, amount) => {
    if (!studentId) {
      toast('Please select a student first', 'error');
      return;
    }
    try {
      const res = await api.post('/fees/upi-intent', { student_id: studentId, amount: amount || 5000 });
      setUpiIntent(res.data.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Could not generate UPI link', 'error');
    }
  };

  const verifyPayment = async (id, status) => {
    try {
      await api.patch(`/fees/payments/${id}/verify`, { status });
      toast(`Payment ${status}`);
      loadFees();
    } catch {
      toast('Verification failed', 'error');
    }
  };

  const sendReminders = async (studentId = null) => {
    try {
      const res = await api.post('/fees/reminders', studentId ? { student_id: studentId } : {});
      toast(`Dispatched ${res.data.data.remindersSent} WhatsApp/SMS fee reminder(s)!`);
    } catch {
      toast('Failed to send reminders', 'error');
    }
  };

  const addExpense = async (e) => {
    e.preventDefault();
    try {
      await api.post('/fees/expenses', expenseForm);
      toast('Expense recorded');
      setExpenseOpen(false);
      loadFees();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed', 'error');
    }
  };

  const createFeePlan = async (e) => {
    e.preventDefault();
    try {
      await api.post('/fees/plans', planForm);
      toast('Fee plan created!');
      setPlanOpen(false);
      setPlanForm({ name: '', total_amount: '', installments_count: 3, description: '' });
      loadFees();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create fee plan', 'error');
    }
  };

  const pendingVerifications = payments.filter((p) => p.verification_status === 'pending_verification');
  const totalNet = accounts.reduce((s, a) => s + Number(a.net_fee || 0), 0);
  const totalPaid = accounts.reduce((s, a) => s + Number(a.paid_amount || 0), 0);
  const totalDue = Math.max(0, totalNet - totalPaid);

  return (
    <div className="space-y-5">
      <PageHero
        badge="Finance, UPI & Receipts Desk"
        icon={IndianRupee}
        title="Fees, Installments"
        highlight="& UPI Verification"
        subtitle="Collect installment payments, verify parent UPI UTRs, issue GST-ready PDF receipts, dispatch fee reminders, and log expenses."
        pills={[
          { label: 'Accounts', value: accounts.length, className: 'text-cyan-200' },
          { label: 'Collected', value: formatINR(totalPaid), className: 'text-emerald-200' },
          { label: 'Pending Verify', value: pendingVerifications.length, className: 'text-amber-200' },
        ]}
        actions={
          canManage && (
            <>
              <Button size="sm" variant="secondary" onClick={() => sendReminders()}>
                <BellRing className="h-4 w-4 text-amber-600" /> Remind All Overdue
              </Button>
              <Button
                size="sm"
                className="btn-shine shadow-lg"
                onClick={() => {
                  const first = accounts.find((a) => Number(a.balance_due) > 0) || accounts[0];
                  setCollectForm({
                    student_id: first?.student_id || '',
                    amount: first ? Math.min(Number(first.balance_due || 6000), 12000) : 6000,
                    payment_method: 'upi',
                    transaction_ref: '',
                    notes: 'Installment collection',
                  });
                  setCollectOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Collect Fee
              </Button>
            </>
          )
        }
      />

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Net Fee Volume" value={<AnimatedNumber value={totalNet} prefix="₹" />} subtext={`${accounts.length} student accounts`} icon={Wallet} tone="blue" delayClass="stagger-1" />
        <StatCard title="Collected (Verified)" value={<AnimatedNumber value={totalPaid} prefix="₹" />} subtext="Receipts generated" icon={CheckCircle2} tone="emerald" delayClass="stagger-2" />
        <StatCard title="Outstanding Balance" value={<AnimatedNumber value={totalDue} prefix="₹" />} subtext={`${pendingVerifications.length} UPI awaiting verification`} icon={AlertTriangle} tone="amber" delayClass="stagger-3" />
      </div>

      {pendingVerifications.length > 0 && canManage && (
        <Card className="border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50/70 p-4 animate-fade-up">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-extrabold text-amber-900 flex items-center gap-2">
              <Badge tone="amber" pulse>Action Required</Badge>
              Pending Online UPI Payment Verifications ({pendingVerifications.length})
            </span>
          </div>
          <div className="space-y-2">
            {pendingVerifications.map((pv) => (
              <div key={pv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-amber-200 p-3 text-xs shadow-2xs">
                <div>
                  <span className="font-bold text-slate-900">{pv.student_name}</span> ({pv.enrollment_id}) •{' '}
                  <span className="font-extrabold text-blue-700">{formatINR(pv.amount)}</span> • UTR:{' '}
                  <span className="font-mono font-semibold">{pv.transaction_ref}</span> ({pv.upi_vpa})
                </div>
                <div className="flex gap-2">
                  <Button size="xs" variant="emerald" onClick={() => verifyPayment(pv.id, 'verified')}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify &amp; Issue Receipt
                  </Button>
                  <Button size="xs" variant="danger" onClick={() => verifyPayment(pv.id, 'rejected')}>
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'accounts', label: `Fee Accounts (${accounts.length})` },
          { key: 'payments', label: `Payments & Receipts (${payments.length})` },
          { key: 'plans', label: `Fee Plans (${plans.length})` },
          { key: 'expenses', label: `Expenses (${expenses.length})` },
        ]}
      />

      {tab === 'accounts' && (
        <Card>
          <CardHeader>
            <CardTitle>Student Fee Ledger</CardTitle>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
              <option value="all">All Statuses</option>
              <option value="overdue">Overdue</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
            </Select>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Batch</th>
                    <th className="py-2 pr-3">Net Fee</th>
                    <th className="py-2 pr-3">Paid</th>
                    <th className="py-2 pr-3">Balance Due</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((a) => (
                    <tr key={a.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900">{a.student_name}</div>
                        <div className="text-[11px] text-slate-500">{a.enrollment_id} • {a.parent_phone}</div>
                      </td>
                      <td className="py-2.5 pr-3">{a.batch_name}</td>
                      <td className="py-2.5 pr-3">{formatINR(a.net_fee)}</td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-700">{formatINR(a.paid_amount)}</td>
                      <td className="py-2.5 pr-3 font-extrabold text-slate-900">{formatINR(a.balance_due)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={a.status === 'paid' ? 'emerald' : a.status === 'overdue' ? 'rose' : 'amber'}>{a.status}</Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {canManage && Number(a.balance_due) > 0 && (
                          <div className="inline-flex gap-1.5">
                            <Button size="xs" variant="secondary" onClick={() => sendReminders(a.student_id)}>Remind</Button>
                            <Button size="xs" onClick={() => { setCollectForm({ student_id: a.student_id, amount: a.balance_due, payment_method: 'upi', transaction_ref: '', notes: 'Fee collection' }); setCollectOpen(true); }}>
                              Collect
                            </Button>
                          </div>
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

      {tab === 'payments' && (
        <Card>
          <CardHeader><CardTitle>Receipts &amp; Transactions</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">Receipt #</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Method &amp; Ref</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">PDF Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 pr-3 font-mono font-bold text-blue-700">{p.receipt_no}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{p.student_name}</div>
                        <div className="text-[11px] text-slate-500">{new Date(p.paid_at).toLocaleDateString('en-IN')}</div>
                      </td>
                      <td className="py-2.5 pr-3 uppercase">{p.payment_method} {p.transaction_ref ? `• ${p.transaction_ref}` : ''}</td>
                      <td className="py-2.5 pr-3 font-extrabold text-slate-900">{formatINR(p.amount)}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={p.verification_status === 'verified' ? 'emerald' : p.verification_status === 'rejected' ? 'rose' : 'amber'}>{p.verification_status}</Badge>
                          {Boolean(p.is_mock) && <Badge tone="amber">Mock Sandbox</Badge>}
                        </div>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            downloadProtectedFile(`/fees/payments/${p.id}/receipt.pdf`, `Receipt-${p.receipt_no}.pdf`).catch(() =>
                              toast('Failed to download receipt PDF', 'error')
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> Receipt PDF
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'plans' && (
        <div className="space-y-4">
          {canManage && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setPlanOpen(true)}><Plus className="h-4 w-4" /> New Fee Plan</Button>
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((fp) => (
              <Card key={fp.id} interactive className="p-5">
                <div className="flex justify-between">
                  <Badge tone="blue">{fp.installments_count} Installments</Badge>
                  <span className="font-extrabold text-slate-900">{formatINR(fp.total_amount)}</span>
                </div>
                <h3 className="mt-2.5 font-bold text-sm text-slate-900">{fp.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{fp.description}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <Card>
          <CardHeader>
            <CardTitle>Institute Expenses</CardTitle>
            {canManage && <Button size="xs" onClick={() => setExpenseOpen(true)}><Plus className="h-3.5 w-3.5" /> Log Expense</Button>}
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {expenses.map((ex) => (
              <div key={ex.id} className="py-3 px-2 rounded-xl hover:bg-slate-50 transition-colors flex justify-between items-center">
                <div>
                  <div className="font-bold text-slate-900">{ex.title}</div>
                  <div className="text-slate-500">{ex.category} • {new Date(ex.expense_date).toLocaleDateString('en-IN')} • {ex.payment_mode}</div>
                </div>
                <span className="font-extrabold text-rose-600">{formatINR(ex.amount)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal open={collectOpen} onClose={() => { setCollectOpen(false); setUpiIntent(null); }} title="Collect Fee & Issue Receipt" icon={IndianRupee} badge="Instant Receipt PDF">
        <form onSubmit={handleCollectFee} className="space-y-4">
          <Select label="Student *" value={collectForm.student_id} onChange={(e) => setCollectForm({ ...collectForm, student_id: e.target.value })}>
            {!accounts.length && <option value="">No fee accounts found</option>}
            {accounts.map((a) => <option key={a.student_id} value={a.student_id}>{a.student_name} ({a.enrollment_id}) — Due: ₹{a.balance_due}</option>)}
          </Select>
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Amount (INR) *" type="number" value={collectForm.amount} onChange={(e) => setCollectForm({ ...collectForm, amount: e.target.value })} required />
            <Select label="Payment Method" value={collectForm.payment_method} onChange={(e) => setCollectForm({ ...collectForm, payment_method: e.target.value })}>
              <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
              <option value="razorpay">Razorpay Gateway</option>
              <option value="cash">Cash Counter</option>
              <option value="bank_transfer">Bank Transfer / NEFT</option>
              <option value="card">Card</option>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input label="Transaction Ref / UTR (optional for cash)" value={collectForm.transaction_ref} onChange={(e) => setCollectForm({ ...collectForm, transaction_ref: e.target.value })} />
            </div>
            <Button type="button" variant="outline" onClick={() => generateUpi(collectForm.student_id, collectForm.amount)}>
              <QrCode className="h-4 w-4" /> Generate UPI Link
            </Button>
          </div>
          {upiIntent && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs space-y-1">
              <div className="font-bold text-blue-900">UPI Deep Link Ready ({upiIntent.upiId})</div>
              <div className="font-mono text-[11px] break-all text-blue-700">{upiIntent.upiUri}</div>
              <div className="text-slate-600">Ref: {upiIntent.transactionRef}</div>
            </div>
          )}
          <Input label="Notes" value={collectForm.notes} onChange={(e) => setCollectForm({ ...collectForm, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCollectOpen(false)}>Cancel</Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>

      <Modal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="Record Institute Expense" size="sm" icon={Wallet} badge="Expense Ledger">
        <form onSubmit={addExpense} className="space-y-3">
          <Input label="Category" value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} required />
          <Input label="Title *" value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} required />
          <Input label="Amount (INR) *" type="number" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} required />
          <Input label="Date" type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} required />
          <Button type="submit" className="w-full">Save Expense</Button>
        </form>
      </Modal>

      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Create Fee Plan" size="sm" icon={Plus} badge="Installment Template">
        <form onSubmit={createFeePlan} className="space-y-3">
          <Input label="Plan Name *" placeholder="e.g. NEET Crash Course Plan" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} required />
          <Input label="Total Amount (INR) *" type="number" value={planForm.total_amount} onChange={(e) => setPlanForm({ ...planForm, total_amount: e.target.value })} required />
          <Input label="Installments Count" type="number" min="1" max="12" value={planForm.installments_count} onChange={(e) => setPlanForm({ ...planForm, installments_count: e.target.value })} required />
          <Input label="Description" value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} />
          <Button type="submit" className="w-full">Create Fee Plan</Button>
        </form>
      </Modal>
    </div>
  );
}
