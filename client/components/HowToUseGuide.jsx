'use client';

import React from 'react';
import { MapPin, Sliders, FileCheck2, X, HelpCircle, ArrowRight } from 'lucide-react';

const STEPS = [
  {
    num: '1',
    title: 'Locate or Draw Your Plot',
    desc: 'Search any Indian city/industrial park, enter a Survey No., upload a .geojson file, or draw directly on the map.',
    icon: MapPin,
    color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
  },
  {
    num: '2',
    title: 'Set Use, Frontage & Road Width',
    desc: 'Select the specifically sourced agricultural-warehouse use, mark the road-facing edge, and enter the measured road width.',
    icon: Sliders,
    color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
  },
  {
    num: '3',
    title: 'Review Verdict & Export PDF',
    desc: 'Get instant buildable footprint, FSI floor capacity, environmental/CRZ advisories, AI insights, and a downloadable PDF.',
    icon: FileCheck2,
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
  },
];

export function QuickStartBanner({ onDismiss, onOpenModal }) {
  return (
    <div className="bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-emerald-600/10 dark:from-blue-950/60 dark:via-indigo-950/50 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/60 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-600 text-white">
            Quick Start
          </span>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            How to run a Zoning Feasibility Study
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenModal}
            className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Full Guide</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            title="Dismiss quick start"
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {STEPS.map((s) => (
          <div
            key={s.num}
            className="bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 rounded-lg p-2 flex flex-col gap-1"
          >
            <div className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                {s.num}
              </span>
              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight truncate">
                {s.title}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HowToUseModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden animate-fade-in">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-600/5 to-indigo-600/5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              How to Use Zoning Feasibility Agent
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Standardized 3-step workflow for land-use &amp; building bylaw checks across India
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.num}
                className="flex items-start gap-3.5 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Step {s.num}: {s.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              </div>
            );
          })}

          <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-3 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Tip for Unmapped Areas:</strong> If your plot is outside a mapped industrial corridor or city Master Plan, use the <strong>State / Zone Fallback</strong> selector in Step 3 to get an <em>Indicative</em> assessment.
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end bg-slate-50/50 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all"
          >
            <span>Got it, Start Assessment</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
