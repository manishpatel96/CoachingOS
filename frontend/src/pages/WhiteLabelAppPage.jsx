import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { GraduationCap, Play, Clock, Award, UserPlus, Sparkles, ArrowRight, Globe } from 'lucide-react';
import api from '../services/api';
import { Button, Card, Badge, PageSkeleton, formatINR } from '../components/ui/Primitives';

export default function WhiteLabelAppPage() {
  const { tenantSlug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/public/${tenantSlug}/app`)
      .then((res) => setData(res.data.data))
      .catch(() => setData({ error: true }))
      .finally(() => setLoading(false));
  }, [tenantSlug]);

  if (loading) return <div className="max-w-5xl mx-auto p-6"><PageSkeleton /></div>;
  if (data?.error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <h2 className="text-lg font-bold text-slate-900">Institute Test App Not Found</h2>
        <Link to="/login" className="mt-3 text-sm text-blue-600 hover:underline">Go to CoachingOS Login</Link>
      </div>
    );
  }

  const inst = data.institute;
  const primary = inst.primary_color || '#2563eb';
  const secondary = inst.secondary_color || '#4f46e5';

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Custom Branded Header */}
      <div
        className="relative overflow-hidden text-white py-11 px-6 shadow-2xl"
        style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
      >
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="animate-orb absolute -top-16 right-16 h-56 w-56 rounded-full bg-white/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4 animate-fade-up">
          <div className="flex items-center gap-4">
            {inst.logo_url ? (
              <img src={inst.logo_url} alt={inst.name} className="h-14 w-14 rounded-2xl object-cover bg-white p-1 shadow-md" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur border border-white/30">
                <GraduationCap className="h-7 w-7 text-white" />
              </div>
            )}
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider mb-1">
                <Sparkles className="h-3 w-3" /> Official Institute Test App
              </div>
              <h1 className="text-2xl font-extrabold">{inst.name}</h1>
              <p className="text-xs text-white/90">{inst.tagline || `${inst.city}, ${inst.state}`}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link to={`/site/${inst.slug}`}>
              <Button variant="secondary" size="sm">
                <Globe className="h-4 w-4" /> Institute Website
              </Button>
            </Link>
            <Link to={`/apply/${inst.slug}`}>
              <Button variant="secondary" size="sm">
                <UserPlus className="h-4 w-4" /> Online Admission
              </Button>
            </Link>
            <Link to="/login">
              <Button size="sm" className="bg-slate-900/50 border-white/25 hover:bg-slate-900/70">
                Student / Parent Sign In <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Live & Upcoming AI Online Tests */}
      <div className="max-w-5xl mx-auto px-6 mt-8 space-y-8">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 mb-3 flex items-center gap-2">
            <Award className="h-5 w-5" style={{ color: primary }} /> Live &amp; Scheduled AI Online Tests
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.tests?.map((t) => (
              <Card key={t.id} interactive className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center">
                    <Badge pulse={t.status === 'live'} tone={t.status === 'live' ? 'emerald' : 'blue'}>{t.status}</Badge>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {t.duration_minutes} mins
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{t.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{t.subject} • {t.question_count} MCQs • {t.total_marks} Marks</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <Link to={`/take-test/${t.id}`}>
                    <Button size="sm" className="w-full" style={{ background: primary, borderColor: primary }}>
                      <Play className="h-3.5 w-3.5" /> Attempt Test
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Courses */}
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 mb-3">Available Coaching Batches &amp; Courses</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.courses?.map((c) => (
              <Card key={c.id} interactive className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="indigo">{c.category || 'Course'}</Badge>
                  {c.course_status === 'upcoming' && <Badge tone="amber">Upcoming</Badge>}
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-900">{c.name}</h3>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                  <span>{c.duration_months} Months</span>
                  <span className="font-extrabold text-slate-900">{formatINR(c.default_fee)}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
