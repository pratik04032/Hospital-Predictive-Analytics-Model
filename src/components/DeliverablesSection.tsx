import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileCode2, FileText, Layers, Presentation } from 'lucide-react';
import { DECK_SLIDES } from '../data/analyticsData';
import {
  downloadTextFile,
  generateDeckHtml,
  generateJupyterNotebook,
  generateModelArtifact,
  generateModelCardMarkdown,
} from '../lib/deliverables';

export function DeliverablesSection() {
  const [slideIndex, setSlideIndex] = useState(0);
  const [showModelCard, setShowModelCard] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const slide = DECK_SLIDES[slideIndex];
  const modelCardText = generateModelCardMarkdown();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setSlideIndex((prev) => Math.min(DECK_SLIDES.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-8">
      <section className="pb-5 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <span>Project Deliverables</span>
          <span aria-hidden="true">·</span>
          <span>Notebook, Trained Model, Model Card &amp; Findings Deck</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Reproducible Artifacts &amp; 8-Slide Executive Findings Deck
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Download the runnable Python notebook, serialized LightGBM + Isotonic calibration artifact, clinical governance Model Card, and 8-slide leadership presentation.
        </p>
      </section>

      {/* 4 Deliverable Artifact Download Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-2">
              <FileCode2 className="w-4 h-4" />
              <span>Jupyter Notebook</span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900">
              sahyadri_readmission_pipeline.ipynb
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              End-to-end Python pipeline: UHID linkage, GST fix, NLP parser, temporal splits, LightGBM CV, SHAP, and error analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'sahyadri_readmission_pipeline.ipynb',
                generateJupyterNotebook(),
                'application/x-ipynb+json',
              )
            }
            className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download .ipynb
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-2">
              <Layers className="w-4 h-4" />
              <span>Trained Model Artifact</span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900">
              sahyadri_readmit_gbdt_v1.json
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Serialized LightGBM schema, tuned hyperparameters, threshold configuration, and regional isotonic calibration shifts.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'sahyadri_readmit_gbdt_v1.json',
                generateModelArtifact(),
                'application/json',
              )
            }
            className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download Model JSON
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-2">
              <FileText className="w-4 h-4" />
              <span>Clinical Model Card</span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900">MODEL_CARD.md</h2>
            <p className="mt-1 text-xs text-slate-600">
              Intended clinical use, out-of-scope warnings, leakage audit, subgroup fairness metrics, and known failure modes.
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setShowModelCard((prev) => !prev)}
              className="flex-1 px-3 py-2 text-xs font-medium border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {showModelCard ? 'Hide Card' : 'Read Card'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile('MODEL_CARD.md', modelCardText, 'text/markdown;charset=utf-8')
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              .md
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-2">
              <Presentation className="w-4 h-4" />
              <span>8-Slide Findings Deck</span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900">
              Executive Presentation (8 Slides)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Interactive stakeholder presentation covering ROI, dirty-data fixes, SHAP drivers, fairness, and ward deployment.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'sahyadri_readmission_8slide_deck.html',
                generateDeckHtml(),
                'text/html;charset=utf-8',
              )
            }
            className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export HTML Deck
          </button>
        </div>
      </section>

      {/* Optional Inline Model Card Reader */}
      {showModelCard && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
            <h2 className="text-base font-semibold text-slate-900">Model Card Specification</h2>
            <button
              type="button"
              onClick={() => setShowModelCard(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700 leading-relaxed overflow-x-auto">
            {modelCardText}
          </pre>
        </section>
      )}

      {/* Interactive 8-Slide Executive Findings Deck */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold font-mono tabular-nums text-teal-800">
              Slide {slide.slideNumber} / {DECK_SLIDES.length}
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline">· Use arrow keys or controls</span>
          </div>
          <div className="flex items-center gap-1.5">
            {DECK_SLIDES.map((s, idx) => (
              <button
                key={s.slideNumber}
                type="button"
                onClick={() => setSlideIndex(idx)}
                aria-label={`Go to slide ${s.slideNumber}`}
                className={`w-7 h-7 text-xs font-mono rounded-md transition-colors ${
                  idx === slideIndex
                    ? 'bg-teal-700 text-white font-semibold'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.slideNumber}
              </button>
            ))}
          </div>
        </div>

        {/* Slide Stage */}
        <div className="p-6 sm:p-8">
          {slide.slideNumber === 1 && (
            <div className="relative rounded-xl overflow-hidden mb-6 h-56 sm:h-64 bg-slate-900">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/mumbai_diagnostic_center_1797472037205.jpg"
                  alt="Sahyadri Diagnostics & Hospital Network Mumbai clinical atrium"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-900 via-teal-950 to-slate-800" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent flex flex-col justify-end p-6">
                <p className="text-xs font-medium text-teal-200 mb-1">{slide.kicker}</p>
                <h3 className="text-xl sm:text-2xl font-semibold text-white max-w-3xl [text-wrap:balance]">
                  {slide.title}
                </h3>
              </div>
            </div>
          )}

          {slide.slideNumber !== 1 && (
            <div className="mb-6">
              <p className="text-xs font-medium text-teal-800 mb-1">{slide.kicker}</p>
              <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 max-w-3xl [text-wrap:balance]">
                {slide.title}
              </h3>
            </div>
          )}

          <div className="text-sm sm:text-base font-semibold text-teal-800 mb-5">
            {slide.headlineMetric}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {slide.visualCallout.map((c) => (
              <div key={c.label} className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
                <div className="text-xs text-slate-500">{c.label}</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {c.value}
                </div>
              </div>
            ))}
          </div>

          <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed mb-6 list-disc pl-5">
            {slide.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-slate-500 max-w-2xl">
              <strong className="text-slate-700">Speaker Notes:</strong> {slide.speakerNotes}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={slideIndex === 0}
                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={slideIndex === DECK_SLIDES.length - 1}
                onClick={() => setSlideIndex((i) => Math.min(DECK_SLIDES.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
