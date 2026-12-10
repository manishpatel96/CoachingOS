import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  GraduationCap,
  Sparkles,
  BookOpen,
  Calendar,
  Award,
  Users,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  CheckCircle2,
  UserPlus,
  Play,
  Clock,
  Send,
} from 'lucide-react';
import api from '../services/api';
import {
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Select,
  Textarea,
  PageSkeleton,
  formatINR,
} from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';

export default function InstituteWebsitePage() {
  const { tenantSlug } = useParams();
  const { toast } = useToast();

  const [site, setSite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [courseTab, setCourseTab] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [submittedEnquiry, setSubmittedEnquiry] = useState(null);
  const [enquiry, setEnquiry] = useState({
    student_name: '',
    parent_name: '',
    phone: '',
    email: '',
    course_id: '',
    notes: '',
  });

  useEffect(() => {
    setLoading(true);
    api
      .get(`/public/${tenantSlug}/website`)
      .then((res) => {
        const d = res.data.data;
        setSite(d);
        if (d.courses?.[0]) {
          setEnquiry((prev) => ({ ...prev, course_id: String(d.courses[0].id) }));
        }
      })
      .catch(() => setSite({ error: true }))
      .finally(() => setLoading(false));
  }, [tenantSlug]);

  const selectCourseAndScroll = (courseId) => {
    setEnquiry((prev) => ({ ...prev, course_id: String(courseId) }));
    document.getElementById('enquiry-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleEnquirySubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post(`/public/${tenantSlug}/enquiry`, enquiry);
      setSubmittedEnquiry(res.data.data);
      toast('Enquiry submitted! Our academic counselor will contact you shortly.');
      setEnquiry((prev) => ({ ...prev, student_name: '', parent_name: '', phone: '', email: '', notes: '' }));
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to submit enquiry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <PageSkeleton />
      </div>
    );
  }

  if (site?.error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-extrabold text-slate-900">Institute Website Not Found</h2>
        <p className="text-xs text-slate-500 mt-1">Please check the institute slug or return to login.</p>
        <Link to="/login" className="mt-4">
          <Button size="sm">Back to CoachingOS Login</Button>
        </Link>
      </div>
    );
  }

  const inst = site.institute;
  const primary = inst.primary_color || '#2563eb';
  const secondary = inst.secondary_color || '#4f46e5';
  const visibleCourses =
    courseTab === 'ongoing'
      ? site.ongoingCourses
      : courseTab === 'upcoming'
      ? site.upcomingCourses
      : site.courses;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Website Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {inst.logo_url ? (
              <img src={inst.logo_url} alt={inst.name} className="h-10 w-10 rounded-xl object-cover border border-slate-200" />
            ) : (
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm shrink-0"
                style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
              >
                <GraduationCap className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base text-slate-900 truncate">{inst.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{inst.city}, {inst.state}</div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-slate-600">
            <a href="#courses-section" className="hover:text-blue-600 transition-colors">Courses</a>
            <a href="#faculty-section" className="hover:text-blue-600 transition-colors">Faculty</a>
            <a href="#contact-section" className="hover:text-blue-600 transition-colors">Branches</a>
            <a href="#enquiry-section" className="hover:text-blue-600 transition-colors">Admission Enquiry</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link to={`/app/${inst.slug}`} className="hidden sm:block">
              <Button size="xs" variant="secondary">AI Test App</Button>
            </Link>
            <Link to={`/apply/${inst.slug}`}>
              <Button size="xs" variant="outline">
                <UserPlus className="h-3.5 w-3.5" /> Apply Now
              </Button>
            </Link>
            <Link to="/login">
              <Button size="xs" style={{ background: primary, borderColor: primary }}>Portal Login</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        className="relative overflow-hidden text-white py-14 sm:py-20 px-4 sm:px-6"
        style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
      >
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="animate-orb absolute right-0 top-0 h-80 w-80 rounded-full bg-white/12 blur-3xl pointer-events-none" />
        <div className="max-w-6xl mx-auto relative z-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5 animate-fade-up">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[11px] font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Official Coaching Website • Admissions Open
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              {inst.name}
            </h1>
            <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
              {inst.tagline || 'Structured concept mastery, daily faculty mentorship, AI-powered CBT testing, and transparent parent progress tracking.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a href="#courses-section">
                <Button variant="secondary" size="md">
                  <BookOpen className="h-4 w-4" /> Explore Courses
                </Button>
              </a>
              <a href="#enquiry-section">
                <Button size="md" className="bg-slate-900/50 border-white/30 hover:bg-slate-900/70">
                  Request Callback <ArrowRight className="h-4 w-4" />
                </Button>
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            {[
              { label: 'Active Students', value: `${site.stats.activeStudents}+`, icon: Users },
              { label: 'Ongoing Courses', value: site.ongoingCourses.length, icon: BookOpen },
              { label: 'Upcoming Launches', value: site.upcomingCourses.length, icon: Calendar },
              { label: 'Expert Faculty', value: `${site.stats.facultyCount}+`, icon: Award },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4 shadow-lg">
                <stat.icon className="h-5 w-5 text-amber-300 mb-2" />
                <div className="text-2xl font-extrabold">{stat.value}</div>
                <div className="text-[11px] text-white/85 font-medium">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-14">
        {/* Ongoing & Upcoming Courses */}
        <section id="courses-section" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Academic Programs</span>
              <h2 className="text-2xl font-extrabold text-slate-900 mt-0.5">Ongoing &amp; Upcoming Coaching Courses</h2>
              <p className="text-xs text-slate-500 mt-1">
                Join active year-long foundation/target batches or reserve seats in upcoming crash courses
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs text-xs">
              {[
                { key: 'all', label: `All (${site.courses.length})` },
                { key: 'ongoing', label: `Ongoing (${site.ongoingCourses.length})` },
                { key: 'upcoming', label: `Upcoming (${site.upcomingCourses.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setCourseTab(t.key)}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    courseTab === t.key ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleCourses.map((c) => {
              const isUpcoming = c.course_status === 'upcoming';
              const highlights = (c.highlights || '')
                .split(',')
                .map((h) => h.trim())
                .filter(Boolean)
                .slice(0, 4);

              return (
                <Card key={c.id} interactive className="flex flex-col justify-between overflow-hidden">
                  <div>
                    <div
                      className={`h-1.5 w-full ${
                        isUpcoming ? 'bg-gradient-to-r from-amber-500 to-orange-500' : 'bg-gradient-to-r from-blue-600 to-indigo-600'
                      }`}
                    />
                    <div className="p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={isUpcoming ? 'amber' : 'emerald'} pulse={isUpcoming}>
                          {isUpcoming ? 'Upcoming Batch' : 'Ongoing'}
                        </Badge>
                        <span className="text-xs font-semibold text-slate-500">{c.duration_months} Months</span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">{c.name}</h3>
                        {c.category && <p className="text-[11px] font-semibold text-blue-600 mt-0.5">{c.category}</p>}
                        {c.description && <p className="text-xs text-slate-600 mt-2 line-clamp-2">{c.description}</p>}
                      </div>

                      {c.start_date && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                          <Calendar className="h-3.5 w-3.5" /> Starts {new Date(c.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                      )}

                      {highlights.length > 0 && (
                        <ul className="space-y-1 text-[11px] text-slate-600">
                          {highlights.map((item) => (
                            <li key={item} className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" /> {item}
                            </li>
                          ))}
                        </ul>
                      )}

                      {c.instructor_names && (
                        <div className="text-[11px] text-slate-500">
                          Faculty: <span className="font-semibold text-slate-700">{c.instructor_names}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Course Fee</div>
                      <div className="text-base font-extrabold text-slate-900">{formatINR(c.default_fee)}</div>
                    </div>
                    <Button size="xs" onClick={() => selectCourseAndScroll(c.id)}>
                      Enquire Now <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* AI Online Test Series Highlight */}
        {site.tests?.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">AI-Powered Online Test Portal</h2>
                <p className="text-xs text-slate-500">Live MCQ assessments with timer, auto-ranking &amp; marksheet PDFs</p>
              </div>
              <Link to={`/app/${inst.slug}`}>
                <Button size="sm" variant="secondary">Open Test App <ArrowRight className="h-3.5 w-3.5" /></Button>
              </Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {site.tests.slice(0, 3).map((t) => (
                <Card key={t.id} interactive className="p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <Badge tone={t.status === 'live' ? 'emerald' : 'blue'} pulse={t.status === 'live'}>{t.status}</Badge>
                      <span className="text-xs text-slate-500 flex items-center gap-1"><Clock className="h-3 w-3" /> {t.duration_minutes}m</span>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 mt-2">{t.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t.subject} • {t.question_count} Qs • {t.total_marks} Marks</p>
                  </div>
                  <Link to={`/take-test/${t.id}`}>
                    <Button size="xs" className="w-full"><Play className="h-3.5 w-3.5" /> Attempt Test</Button>
                  </Link>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Faculty Showcase */}
        <section id="faculty-section" className="space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-purple-600">Mentors &amp; Educators</span>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-0.5">Meet Our Faculty Team</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {site.faculty.map((f) => (
              <Card key={f.id} interactive className="p-5 flex items-start gap-4">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white font-extrabold text-sm shadow-sm"
                  style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
                >
                  {f.name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900 truncate">{f.name}</h3>
                  <p className="text-xs font-semibold text-blue-600">{f.designation || 'Faculty Mentor'}</p>
                  {f.qualification && <p className="text-[11px] text-slate-600">{f.qualification}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {f.experience_years && <Badge tone="purple">{f.experience_years}+ Yrs Exp</Badge>}
                    {f.subjects && <Badge tone="slate">{f.subjects}</Badge>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Branches & Embedded Admission Enquiry Form */}
        <section id="enquiry-section" className="grid lg:grid-cols-12 gap-6 items-start">
          <div id="contact-section" className="lg:col-span-5 space-y-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Contact &amp; Campuses</span>
              <h2 className="text-2xl font-extrabold text-slate-900 mt-0.5">Visit Our Coaching Centers</h2>
            </div>

            <Card className="p-5 space-y-3 text-xs">
              <div className="flex items-start gap-2.5 text-slate-700">
                <MapPin className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">Head Office</div>
                  <div>{inst.address || `${inst.city}, ${inst.state}`}</div>
                </div>
              </div>
              {inst.phone && (
                <div className="flex items-center gap-2.5 text-slate-700">
                  <Phone className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold">{inst.phone}</span>
                </div>
              )}
              {inst.email && (
                <div className="flex items-center gap-2.5 text-slate-700">
                  <Mail className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>{inst.email}</span>
                </div>
              )}
            </Card>

            <div className="space-y-2.5">
              {site.branches.map((br) => (
                <Card key={br.id} className="p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{br.name}</span>
                    <Badge tone={br.is_main ? 'blue' : 'slate'}>{br.is_main ? 'Main' : br.city}</Badge>
                  </div>
                  <p className="text-slate-500 mt-1">{br.address || br.city}</p>
                  {br.phone && <p className="text-slate-700 font-medium mt-1">Tel: {br.phone}</p>}
                </Card>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="overflow-hidden">
              <div
                className="px-6 py-4 text-white flex items-center justify-between"
                style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
              >
                <div>
                  <h3 className="text-base font-extrabold">Admission Enquiry &amp; Free Counseling</h3>
                  <p className="text-xs text-white/85">Submit details for fee structure, demo class booking &amp; scholarship info</p>
                </div>
                <Link to={`/apply/${inst.slug}`}>
                  <Button size="xs" variant="secondary">Full Admission Form</Button>
                </Link>
              </div>
              <CardContent className="pt-6">
                {submittedEnquiry ? (
                  <div className="py-6 text-center space-y-3">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h4 className="text-lg font-extrabold text-slate-900">Enquiry Received! (#{submittedEnquiry.enquiryId})</h4>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Thank you! We sent an automated WhatsApp confirmation and our academic counselor will call you shortly.
                    </p>
                    <div className="flex justify-center gap-2 pt-2">
                      <Button size="sm" variant="secondary" onClick={() => setSubmittedEnquiry(null)}>Submit Another Enquiry</Button>
                      <Link to={`/apply/${inst.slug}`}>
                        <Button size="sm">Proceed to Online Admission</Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleEnquirySubmit} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input
                        label="Student Full Name *"
                        value={enquiry.student_name}
                        onChange={(e) => setEnquiry({ ...enquiry, student_name: e.target.value })}
                        required
                      />
                      <Input
                        label="Parent Name"
                        value={enquiry.parent_name}
                        onChange={(e) => setEnquiry({ ...enquiry, parent_name: e.target.value })}
                      />
                      <Input
                        label="Mobile / WhatsApp Number *"
                        value={enquiry.phone}
                        onChange={(e) => setEnquiry({ ...enquiry, phone: e.target.value })}
                        required
                      />
                      <Input
                        label="Email (Optional)"
                        type="email"
                        value={enquiry.email}
                        onChange={(e) => setEnquiry({ ...enquiry, email: e.target.value })}
                      />
                    </div>
                    <Select
                      label="Course Interested In"
                      value={enquiry.course_id}
                      onChange={(e) => setEnquiry({ ...enquiry, course_id: e.target.value })}
                    >
                      {site.courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.course_status === 'upcoming' ? 'Upcoming' : 'Ongoing'} — {formatINR(c.default_fee)})
                        </option>
                      ))}
                    </Select>
                    <Textarea
                      label="Questions / Preferred Demo Batch Timing"
                      rows={3}
                      value={enquiry.notes}
                      onChange={(e) => setEnquiry({ ...enquiry, notes: e.target.value })}
                      placeholder="Need evening batch timing, scholarship exam details..."
                    />
                    <Button type="submit" disabled={submitting} className="w-full" style={{ background: primary, borderColor: primary }}>
                      <Send className="h-4 w-4" /> {submitting ? 'Submitting...' : 'Submit Admission Enquiry'}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
