import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Brain,
  BrainCircuit,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  MessageCircle,
  Menu,
  Presentation,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const FEATURES = [
  {
    icon: Users,
    title: 'Admissions & student CRM',
    description: 'Turn every enquiry into an organized journey, from first conversation to first day in class.',
    tone: 'blue',
  },
  {
    icon: BarChart3,
    title: 'One clear institute dashboard',
    description: 'See attendance, collections, enrollments, and day-to-day operations without chasing spreadsheets.',
    tone: 'violet',
  },
  {
    icon: BrainCircuit,
    title: 'Smarter tests, less busywork',
    description: 'Create and manage online assessments, then give students a clearer view of their progress.',
    tone: 'amber',
  },
  {
    icon: Wallet,
    title: 'Fees that stay on track',
    description: 'Keep fee plans, installments, payment records, and receipts together in one reliable place.',
    tone: 'emerald',
  },
  {
    icon: MessageCircle,
    title: 'Better family communication',
    description: 'Keep parents, students, faculty, and your front desk connected to the updates that matter.',
    tone: 'rose',
  },
  {
    icon: ShieldCheck,
    title: 'The right access for every role',
    description: 'Give owners, staff, teachers, students, and parents a focused workspace of their own.',
    tone: 'cyan',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Bring your institute together',
    description: 'Set up your institute, branches, team, and the way you work in one connected workspace.',
  },
  {
    number: '02',
    title: 'Make everyday work simpler',
    description: 'Manage admissions, batches, attendance, fees, assessments, and communication in one flow.',
  },
  {
    number: '03',
    title: 'Give everyone a better experience',
    description: 'Keep your team aligned and give students and parents a clearer window into their progress.',
  },
];

const PUBLIC_EXPERIENCES = [
  {
    icon: GraduationCap,
    title: 'Institute website',
    description: 'Explore a branded institute site with course and faculty information.',
    href: '/site/yuva-career-academy',
    action: 'Visit institute site',
    tone: 'blue',
  },
  {
    icon: Brain,
    title: 'Student test app',
    description: 'See a student-facing space for online tests and learning.',
    href: '/app/yuva-career-academy',
    action: 'Explore test app',
    tone: 'violet',
  },
  {
    icon: Users,
    title: 'Online admissions',
    description: 'Preview a simple public path for prospective students to apply.',
    href: '/apply/yuva-career-academy',
    action: 'View admission form',
    tone: 'emerald',
  },
];

const ROLE_SPACES = [
  {
    icon: Building2,
    title: 'Institute owners',
    description: 'Keep branches, teams, institute settings, and operations in one organized workspace.',
    tone: 'blue',
  },
  {
    icon: ClipboardList,
    title: 'Admissions & operations',
    description: 'Move enquiries forward and keep student records, attendance, and fee activity close at hand.',
    tone: 'violet',
  },
  {
    icon: Presentation,
    title: 'Teachers & faculty',
    description: 'Stay close to batches, timetables, attendance, learning materials, and assessments.',
    tone: 'amber',
  },
  {
    icon: HeartHandshake,
    title: 'Students & families',
    description: 'Use dedicated portals to stay connected with tests, updates, and the learning journey.',
    tone: 'emerald',
  },
];

const FAQS = [
  {
    question: 'Who is CoachingOS built for?',
    answer: 'CoachingOS is designed for coaching institutes and the people who make them work, including owners, branch admins, operations staff, teachers, students, and parents.',
  },
  {
    question: 'Can I explore the platform before signing in?',
    answer: 'Yes. The public demos include an institute website, a student test app, and an online admission experience. You can explore all three in the demos section.',
  },
  {
    question: 'How do I get started with my institute?',
    answer: 'Choose Get started to open the workspace sign-in page. From there, select Onboard Institute to begin setting up an institute account.',
  },
  {
    question: 'Does everyone use the same workspace?',
    answer: 'No. CoachingOS provides role-based access, so each person can work in a space suited to their responsibilities.',
  },
];

function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label="CoachingOS home">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-lg shadow-blue-600/20">
        <GraduationCap className="h-5 w-5" />
      </span>
      <span className="text-lg font-extrabold tracking-tight text-slate-950">CoachingOS</span>
    </Link>
  );
}

function Eyebrow({ children, light = false }) {
  return (
    <span className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] ${light ? 'text-blue-200' : 'text-blue-700'}`}>
      <span className={`h-px w-5 ${light ? 'bg-blue-300' : 'bg-blue-600'}`} />
      {children}
    </span>
  );
}

export default function LandingPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileNavOpen]);

  useEffect(() => {
    const revealItems = document.querySelectorAll('[data-reveal]');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (!('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );

    revealItems.forEach((item) => {
      item.classList.add('reveal-ready');
      observer.observe(item);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <main className="overflow-x-clip bg-white text-slate-900">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-blue-700 focus:shadow-lg">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10" aria-label="Main navigation">
          <Logo />
          <div className="hidden items-center gap-6 lg:flex xl:gap-8">
            <a href="#platform" className="text-sm font-semibold text-slate-600 transition hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">Platform</a>
            <a href="#features" className="text-sm font-semibold text-slate-600 transition hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">Features</a>
            <a href="#roles" className="text-sm font-semibold text-slate-600 transition hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">For teams</a>
            <a href="#experiences" className="text-sm font-semibold text-slate-600 transition hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">Demos</a>
            <a href="#faqs" className="text-sm font-semibold text-slate-600 transition hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">FAQs</a>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="hidden rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 sm:inline-flex">
              Sign in
            </Link>
            <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-blue-700">
              <span className="hidden sm:inline">Get started</span><span className="sm:hidden">Start here</span> <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:hidden"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>
        {mobileNavOpen && (
          <div id="mobile-navigation" className="border-t border-slate-100 bg-white px-5 py-3 shadow-lg lg:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {[
                ['Platform', '#platform'],
                ['Features', '#features'],
                ['For teams', '#roles'],
                ['Live demos', '#experiences'],
                ['How it works', '#how-it-works'],
                ['FAQs', '#faqs'],
              ].map(([label, href]) => (
                <a key={href} href={href} onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {label}
                </a>
              ))}
              <Link to="/login" onClick={() => setMobileNavOpen(false)} className="mt-1 rounded-lg bg-slate-950 px-3 py-3 text-center text-sm font-bold text-white">
                Sign in to your workspace
              </Link>
            </div>
          </div>
        )}
      </header>

      <section className="relative isolate overflow-hidden bg-[#08142f] py-10 sm:py-12 lg:py-14">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#08142f] via-[#111d49] to-[#1d2565]" />
        <div className="pointer-events-none absolute -right-36 -top-32 h-[540px] w-[540px] rounded-full bg-blue-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-48 left-1/4 h-[420px] w-[420px] rounded-full bg-violet-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.1]" style={{ backgroundImage: 'radial-gradient(rgba(191, 219, 254, 0.9) 0.7px, transparent 0.7px)', backgroundSize: '22px 22px' }} />

        <div id="main-content" className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-8 md:grid-cols-[0.92fr_1.08fr] md:gap-6 lg:gap-10 lg:px-10">
          <div className="animate-fade-up relative z-10 max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-blue-100 shadow-sm shadow-slate-950/10 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-blue-300" />
              The operating system for coaching institutes
            </div>
            <h1 className="max-w-[680px] text-4xl font-black leading-[1.08] tracking-[-0.045em] text-white sm:text-5xl md:text-[2.5rem] lg:text-[3.75rem]">
              Less admin.
              <br />
              <span className="bg-gradient-to-r from-sky-300 via-blue-300 to-violet-300 bg-clip-text text-transparent">More time to teach.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              Bring admissions, academics, fees, and assessments into one connected workspace, so your team can focus on students.
            </p>
            <div className="mt-6 flex flex-col gap-3 lg:flex-row">
              <Link to="/login" className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-blue-950/30 transition hover:-translate-y-0.5 hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-300 sm:w-fit">
                Get started <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <a href="#experiences" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-6 py-3.5 text-sm font-bold text-white transition hover:border-white/35 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-300 sm:w-fit">
                Explore live demos <ArrowDown className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> From admissions to outcomes</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> Purpose-built role spaces</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> Try demos without signing in</span>
            </div>
          </div>

          <div className="animate-fade-up relative mx-auto w-full max-w-[650px]" style={{ animationDelay: '120ms' }}>
            <div className="absolute -inset-5 rounded-[2.5rem] bg-gradient-to-tr from-blue-400/25 via-white/10 to-violet-400/25 blur-2xl" />
            <div role="img" aria-label="Illustrative CoachingOS dashboard preview showing sample student, admissions, attendance, and fee summaries" className="relative overflow-hidden rounded-[1.75rem] border border-white/90 bg-white p-2.5 shadow-[0_35px_90px_-28px_rgba(37,54,112,0.3)] sm:rounded-[2rem]">
              <div className="overflow-hidden rounded-[1.25rem] border border-slate-200/80 bg-white sm:rounded-[1.5rem]">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white"><GraduationCap className="h-4 w-4" /></span>
                    <span className="text-sm font-extrabold tracking-tight text-slate-900">CoachingOS</span>
                    <span className="hidden rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 sm:inline-flex">Workspace preview</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700 sm:hidden">Sample data</span>
                    <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-500 sm:inline-flex"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Sample data</span>
                    <span className="flex gap-1" aria-hidden="true"><i className="h-2 w-2 rounded-full bg-slate-200" /><i className="h-2 w-2 rounded-full bg-slate-200" /><i className="h-2 w-2 rounded-full bg-slate-200" /></span>
                  </div>
                </div>

                <div className="grid xl:grid-cols-[130px_minmax(0,1fr)]">
                  <aside className="hidden border-r border-slate-100 bg-white p-3 xl:block" aria-hidden="true">
                    <p className="px-2 py-2 text-[9px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Workspace</p>
                    <div className="space-y-1">
                      <span className="flex items-center gap-2 rounded-lg bg-blue-50 px-2 py-2 text-[11px] font-bold text-blue-700"><LayoutDashboard className="h-3.5 w-3.5" /> Overview</span>
                      <span className="flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold text-slate-500"><Users className="h-3.5 w-3.5" /> Students</span>
                      <span className="flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold text-slate-500"><BookOpen className="h-3.5 w-3.5" /> Academics</span>
                      <span className="flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold text-slate-500"><Wallet className="h-3.5 w-3.5" /> Fees</span>
                    </div>
                    <div className="mt-6 rounded-xl bg-gradient-to-br from-blue-50 to-violet-50 p-3">
                      <Sparkles className="h-4 w-4 text-blue-700" />
                      <p className="mt-2 text-[10px] font-extrabold text-slate-800">One connected team</p>
                      <p className="mt-1 text-[9px] leading-4 text-slate-500">The right tools for every role.</p>
                    </div>
                  </aside>

                  <div className="min-w-0 bg-[#f8faff] p-3.5 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Institute overview</p>
                        <p className="mt-1 text-sm font-extrabold text-slate-900 sm:text-base">Your day, at a glance</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[10px] font-bold text-slate-600"><CalendarDays className="h-3.5 w-3.5 text-blue-600" /> Today</span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">
                      {[
                        ['Active learners', '1,248', 'Across your batches'],
                        ['New enquiries', '36', 'Ready for follow-up'],
                        ['Attendance today', '92%', 'Across active classes'],
                        ['Fees collected', '₹4.8L', 'This month'],
                      ].map(([label, value, note], index) => (
                        <div key={label} className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm shadow-slate-900/[0.02] sm:p-3.5">
                          <p className="text-[9px] font-semibold text-slate-500 sm:text-[10px]">{label}</p>
                          <p className="mt-1 text-lg font-black tracking-tight text-slate-900 sm:text-xl">{value}</p>
                          <p className={`mt-0.5 truncate text-[8px] font-semibold sm:text-[9px] ${index === 1 ? 'text-amber-700' : 'text-slate-400'}`}>{note}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 grid gap-3 md:grid-cols-[1.15fr_0.85fr]">
                      <div className="rounded-xl border border-slate-100 bg-white p-3 sm:p-3.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-[10px] font-extrabold text-slate-800">Learning activity</p>
                            <p className="mt-0.5 text-[9px] text-slate-400">A quick weekly snapshot</p>
                          </div>
                          <BarChart3 className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="mt-3 flex h-[68px] items-end justify-between gap-2 px-1" aria-hidden="true">
                          {[32, 54, 41, 76, 58, 88, 66].map((height, index) => (
                            <span key={index} className="animate-bar-grow w-full rounded-t-md bg-gradient-to-t from-blue-600 to-violet-400" style={{ height: `${height}%`, animationDelay: `${index * 65}ms`, opacity: 0.56 + index * 0.06 }} />
                          ))}
                        </div>
                        <div className="mt-1 flex justify-between px-1 text-[8px] font-semibold text-slate-400"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-white p-3 sm:p-3.5">
                        <p className="text-[10px] font-extrabold text-slate-800">Coming up</p>
                        <div className="mt-2.5 space-y-2.5">
                          <div className="flex items-center gap-2"><span className="h-7 w-1 rounded-full bg-blue-500" /><span><span className="block text-[9px] font-bold text-slate-700">Physics · Grade 12</span><span className="text-[8px] text-slate-400">10:30 AM · Classroom 2</span></span></div>
                          <div className="flex items-center gap-2"><span className="h-7 w-1 rounded-full bg-violet-500" /><span><span className="block text-[9px] font-bold text-slate-700">Biology · NEET prep</span><span className="text-[8px] text-slate-400">12:00 PM · Lab 1</span></span></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      </section>

      <section className="border-y border-slate-100 bg-gradient-to-r from-white via-blue-50/40 to-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-5 sm:px-8 md:flex-row lg:px-10">
          <p className="max-w-sm text-center text-sm font-semibold leading-6 text-slate-500 md:text-left">
            One workspace to keep your institute moving forward.
          </p>
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm font-bold text-slate-600 sm:gap-x-10">
            <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-blue-600" /> Admissions</span>
            <span className="inline-flex items-center gap-2"><BookOpen className="h-4 w-4 text-violet-600" /> Academics</span>
            <span className="inline-flex items-center gap-2"><Wallet className="h-4 w-4 text-emerald-600" /> Fees</span>
            <span className="inline-flex items-center gap-2"><BrainCircuit className="h-4 w-4 text-amber-600" /> Assessments</span>
          </div>
        </div>
      </section>

      <section id="platform" className="scroll-mt-24 bg-white py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:px-10">
          <div className="relative order-2 lg:order-1">
            <div className="absolute -left-8 -top-8 h-40 w-40 rounded-full bg-blue-100/70 blur-2xl" />
            <div className="relative overflow-hidden rounded-[1.75rem] bg-slate-100 shadow-[0_30px_70px_-35px_rgba(15,23,42,0.35)]">
              <img
                src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85"
                alt="Teacher guiding students in a bright classroom"
                loading="lazy"
                className="h-[360px] w-full object-cover sm:h-[470px]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/70 to-transparent p-6 pt-20 sm:p-8 sm:pt-24">
                <p className="text-lg font-extrabold text-white sm:text-xl">A better day for your team starts with a clearer system.</p>
                <p className="mt-2 text-sm text-white/80">Spend less time coordinating tools and more time supporting learners.</p>
              </div>
            </div>
            <div className="absolute -bottom-5 -right-2 flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl sm:-right-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ShieldCheck className="h-5 w-5" /></span>
              <span><span className="block text-sm font-extrabold text-slate-900">Role-aware by design</span><span className="mt-1 block text-xs text-slate-500">The right view for each person</span></span>
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <Eyebrow>Made for the way institutes work</Eyebrow>
            <h2 className="mt-5 max-w-xl text-3xl font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-4xl lg:text-[2.8rem]">
              One platform. Fewer moving parts.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
              When institute operations live in different places, important details get harder to follow. CoachingOS gives your staff one connected place to manage day-to-day work while giving families a more consistent experience.
            </p>
            <div className="mt-8 space-y-4">
              {[
                'Keep student, batch, and admission information connected',
                'Give staff, faculty, students, and parents their own portals',
                'Keep attendance, fees, tests, and communication in context',
              ].map((item) => (
                <div key={item} className="flex items-start gap-3 text-sm font-semibold leading-6 text-slate-700">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-3 w-3" /></span>
                  {item}
                </div>
              ))}
            </div>
            <Link to="/login" className="mt-8 inline-flex items-center gap-2 text-sm font-extrabold text-blue-700 transition hover:gap-3">
              Discover the platform <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 bg-[#f7f9ff] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>Everything in its right place</Eyebrow>
            <h2 className="mt-5 text-3xl font-black tracking-[-0.035em] text-slate-950 sm:text-4xl lg:text-[2.8rem]">Your institute, working as one</h2>
            <p className="mt-4 text-base leading-7 text-slate-600">Thoughtful tools for the important work behind every great learning experience.</p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, description, tone }, index) => (
              <article key={title} data-reveal style={{ transitionDelay: `${index * 55}ms` }} className="card-interactive group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.2)]">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  tone === 'blue' ? 'bg-blue-50 text-blue-700' :
                  tone === 'violet' ? 'bg-violet-50 text-violet-700' :
                  tone === 'amber' ? 'bg-amber-50 text-amber-700' :
                  tone === 'emerald' ? 'bg-emerald-50 text-emerald-700' :
                  tone === 'rose' ? 'bg-rose-50 text-rose-700' : 'bg-cyan-50 text-cyan-700'
                }`}>
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-base font-extrabold text-slate-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                <div className="mt-5 h-px w-full bg-slate-100 transition group-hover:bg-blue-100" />
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-blue-700">Built into your workspace <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="roles" className="scroll-mt-24 bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-end lg:gap-16">
            <div>
              <Eyebrow>Made for the whole institute</Eyebrow>
              <h2 className="mt-5 max-w-xl text-3xl font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-4xl">Everyone gets a clearer place to do their best work.</h2>
            </div>
            <p className="max-w-2xl text-base leading-7 text-slate-600">One connected platform, with relevant tools and access for the people who keep learning moving forward.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
            {ROLE_SPACES.map(({ icon: Icon, title, description, tone }, index) => (
              <article key={title} data-reveal style={{ transitionDelay: `${index * 65}ms` }} className="group rounded-2xl border border-slate-200/80 bg-white p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5 sm:p-6">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  tone === 'blue' ? 'bg-blue-50 text-blue-700' :
                  tone === 'violet' ? 'bg-violet-50 text-violet-700' :
                  tone === 'amber' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                }`}>
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-base font-extrabold text-slate-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="experiences" className="scroll-mt-24 bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Eyebrow>Take a closer look</Eyebrow>
              <h2 className="mt-5 text-3xl font-black tracking-[-0.035em] text-slate-950 sm:text-4xl">See the experience, not just the promise.</h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">Explore real public-facing CoachingOS experiences for institutes, students, and applicants.</p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Open demos, no account needed
            </span>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {PUBLIC_EXPERIENCES.map(({ icon: Icon, title, description, href, action, tone }, index) => (
              <Link key={href} to={href} data-reveal style={{ transitionDelay: `${index * 75}ms` }} className="card-interactive group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.2)]">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  tone === 'blue' ? 'bg-blue-50 text-blue-700' :
                  tone === 'violet' ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'
                }`}>
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-base font-extrabold text-slate-950">{title}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blue-700">{action}<ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24 bg-[#f7f9ff] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
            <div>
              <Eyebrow>Simple from day one</Eyebrow>
              <h2 className="mt-5 max-w-md text-3xl font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-4xl">Designed to make the busy days easier.</h2>
              <p className="mt-5 max-w-md text-base leading-7 text-slate-600">A connected system that fits the people and processes behind your institute without adding more tools to juggle.</p>
              <Link to="/login" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700">
                Get started <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="space-y-4">
              {STEPS.map((step, index) => (
                <article key={step.number} data-reveal style={{ transitionDelay: `${index * 75}ms` }} className="flex gap-5 rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5 sm:gap-6 sm:p-6">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-sm font-black text-blue-700">{step.number}</span>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{step.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="faqs" className="scroll-mt-24 bg-white py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:px-10">
          <div>
            <Eyebrow>Good to know</Eyebrow>
            <h2 className="mt-5 max-w-md text-3xl font-black leading-tight tracking-[-0.035em] text-slate-950 sm:text-4xl">A few quick answers.</h2>
            <p className="mt-4 max-w-md text-base leading-7 text-slate-600">Still deciding? Explore the public demos or head to the workspace to learn more.</p>
            <Link to="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-blue-700 transition hover:gap-3">
              Visit the workspace <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map(({ question, answer }, index) => (
              <details key={question} data-reveal style={{ transitionDelay: `${index * 55}ms` }} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-left text-sm font-extrabold text-slate-900 marker:content-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-4 sm:text-base">
                  {question}
                  <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="max-w-2xl pt-3 pr-8 text-sm leading-6 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
        <div data-reveal className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-900 px-6 py-14 text-center shadow-2xl shadow-indigo-950/15 sm:px-12 sm:py-20">
          <div className="animate-orb pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-500/30 blur-3xl" />
          <div className="animate-orb pointer-events-none absolute -bottom-32 -left-12 h-80 w-80 rounded-full bg-violet-500/25 blur-3xl" style={{ animationDelay: '-4s' }} />
          <div className="relative mx-auto max-w-2xl">
            <Eyebrow light>Make room for what matters</Eyebrow>
            <h2 className="mt-5 text-3xl font-black tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">Give your institute a better way forward.</h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-blue-100/80">Bring your daily operations together and make more time for teaching, learning, and meaningful progress.</p>
            <Link to="/login" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-xl transition hover:-translate-y-0.5 hover:bg-blue-50">
              Get started with CoachingOS <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-center sm:px-8 md:flex-row md:text-left lg:px-10">
          <Logo />
          <p className="text-xs text-slate-500">A more connected way to manage coaching institutes.</p>
          <div className="flex items-center gap-5 text-xs font-semibold text-slate-500">
            <Link to="/login" className="transition hover:text-blue-700">Sign in</Link>
            <Link to="/site/yuva-career-academy" className="transition hover:text-blue-700">Institute website</Link>
            <Link to="/apply/yuva-career-academy" className="transition hover:text-blue-700">Admissions</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
