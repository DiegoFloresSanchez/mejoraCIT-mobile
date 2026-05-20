import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchStats } from '../api/incidents';

const CAT_NAMES = {
  pothole:  { name: 'Bache',     color: '#EF4444' },
  crime:    { name: 'Policía',   color: '#3B82F6' },
  garbage:  { name: 'Basura',    color: '#6B7280' },
  accident: { name: 'Accidente', color: '#F59E0B' },
  lighting: { name: 'Luminaria', color: '#EAB308' },
  other:    { name: 'Otro',      color: '#8B5CF6' },
  flood:    { name: 'Inundación',color: '#60A5FA' },
};

export default function StatsScreen() {
  const navigate = useNavigate();
  const [stats, setStats]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    fetchStats()
      .then(setStats)
      .catch(err => setError(err.message || 'Error al cargar estadísticas'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#09090F] px-4"
      style={{ paddingTop: 'max(28px, env(safe-area-inset-top))', paddingBottom: 'max(40px, env(safe-area-inset-bottom))' }}>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/')} aria-label="Volver"
          className="w-9 h-9 rounded-xl bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center text-[#52526E]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-[#EDEDF0] leading-tight">Estadísticas</h1>
          <p className="text-xs text-[#52526E]">Actividad ciudadana en Puebla</p>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <span className="w-8 h-8 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {error && <p className="text-red-400 text-sm text-center py-10">{error}</p>}

      {stats && (
        <div className="flex flex-col gap-4">
          {/* Top stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-1">Total reportes</p>
              <p className="text-3xl font-extrabold text-[#EDEDF0]">{stats.total.toLocaleString()}</p>
            </div>
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-1">Resueltos</p>
              <div className="flex items-end gap-2">
                <p className="text-3xl font-extrabold text-[#EDEDF0]">{stats.resolved.toLocaleString()}</p>
                <span className="text-green-400 text-sm font-bold mb-1">{stats.resolution_rate}%</span>
              </div>
            </div>
          </div>

          {/* Resolution bar */}
          <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
            <p className="text-[#52526E] text-xs mb-3">Tasa de resolución</p>
            <div className="w-full h-3 bg-[#1A1A26] rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-[#FF6900] transition-all"
                style={{ width: `${stats.resolution_rate}%` }} />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[#3A3A50] text-[10px]">0%</span>
              <span className="text-[#3A3A50] text-[10px]">100%</span>
            </div>
          </div>

          {/* By type */}
          {stats.by_type.length > 0 && (
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-3">Por tipo</p>
              <div className="flex flex-col gap-2.5">
                {stats.by_type.map(t => {
                  const cat = CAT_NAMES[t.type] || { name: t.type, color: '#8B5CF6' };
                  const pct = stats.total > 0 ? Math.round((t.count / stats.total) * 100) : 0;
                  return (
                    <div key={t.type}>
                      <div className="flex justify-between mb-1">
                        <span className="text-xs font-bold" style={{ color: cat.color }}>{cat.name}</span>
                        <span className="text-[#52526E] text-xs">{t.count} · {pct}%</span>
                      </div>
                      <div className="w-full h-2 bg-[#1A1A26] rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: cat.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weekly sparkline */}
          {stats.by_week.length > 0 && (
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-3">Reportes por semana (últimas 8 semanas)</p>
              <div className="flex items-end gap-1.5 h-20">
                {(() => {
                  const max = Math.max(...stats.by_week.map(w => w.count), 1);
                  return stats.by_week.map(w => (
                    <div key={w.week} className="flex-1 flex flex-col items-center gap-1">
                      <div className="w-full rounded-sm bg-[#FF6900]/70 transition-all"
                        style={{ height: `${Math.round((w.count / max) * 64)}px`, minHeight: '4px' }} />
                      <span className="text-[#3A3A50] text-[8px]">{w.week.slice(5)}</span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
