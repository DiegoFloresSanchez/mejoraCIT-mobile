import { useState } from 'react';

const SLIDES = [
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z"/>
      </svg>
    ),
    title: 'Explora reportes',
    desc: 'Toca cualquier marcador en el mapa para ver los detalles del reporte ciudadano.',
  },
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/>
      </svg>
    ),
    title: 'Reporta un problema',
    desc: 'Toca el botón naranja + para reportar un bache, basura, accidente u otro problema en tu zona.',
  },
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.633 10.25c.806 0 1.533-.446 2.031-1.08a9.041 9.041 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75a.75.75 0 0 1 .75-.75 2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282m0 0h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H13.48c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23H5.904M14.25 9h2.25M5.904 18.75c.083.205.173.405.27.602.197.4-.078.898-.523.898h-.908c-.889 0-1.713-.518-1.972-1.368a12 12 0 0 1-.521-3.507c0-1.553.295-3.036.831-4.398C3.387 9.953 4.167 9.5 5 9.5h1.053c.472 0 .745.556.5.96a8.958 8.958 0 0 0-1.302 4.665c0 1.194.232 2.333.654 3.375Z"/>
      </svg>
    ),
    title: 'Confirma o descarta',
    desc: 'Vota si el problema sigue ahí o ya fue resuelto. Tu opinión ayuda a priorizar la atención municipal.',
  },
];

export default function OnboardingOverlay() {
  const [slide, setSlide]     = useState(0);
  const [visible, setVisible] = useState(() => localStorage.getItem('onboarded') !== '1');

  const done = () => { localStorage.setItem('onboarded', '1'); setVisible(false); };
  const next = () => { if (slide < SLIDES.length - 1) setSlide(s => s + 1); else done(); };

  if (!visible) return null;

  const s = SLIDES[slide];
  const isLast = slide === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[2000] bg-black/75 flex items-center justify-center px-5">
      <div className="bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl w-full max-w-sm p-8 flex flex-col items-center text-center gap-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)]">

        {/* Icon */}
        <div className="w-24 h-24 rounded-full bg-[#FF6900]/10 flex items-center justify-center">
          {s.icon}
        </div>

        {/* Text */}
        <div>
          <h2 className="text-2xl font-extrabold text-[#EDEDF0] mb-2">{s.title}</h2>
          <p className="text-[#52526E] text-sm leading-relaxed">{s.desc}</p>
        </div>

        {/* Dots */}
        <div className="flex gap-2">
          {SLIDES.map((_, i) => (
            <div key={i}
              className="h-2 rounded-full transition-all"
              style={{
                width: i === slide ? '24px' : '8px',
                backgroundColor: i === slide ? '#FF6900' : '#2A2A38',
              }}
            />
          ))}
        </div>

        {/* Primary button */}
        <button onClick={next} type="button"
          className="w-full h-12 bg-[#FF6900] rounded-2xl font-bold text-white text-sm shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform">
          {isLast ? 'Entendido' : 'Siguiente →'}
        </button>

        {/* Skip */}
        {!isLast && (
          <button onClick={done} type="button" className="text-[#3A3A50] text-xs -mt-2">
            Saltar tutorial
          </button>
        )}
      </div>
    </div>
  );
}
