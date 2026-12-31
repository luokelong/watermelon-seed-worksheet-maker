import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock, Shuffle } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import {
  THEME_OPTIONS,
  WatermelonWorksheetCanvas,
} from './components/WatermelonWorksheetCanvas';
import type {
  ActivityMode,
  HostContext,
  HostTier,
  NumberRangeId,
  PaperSize,
  SliceCount,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

interface WorksheetFormState extends Record<string, unknown> {
  title: string;
  subtitle: string;
  activityMode: ActivityMode;
  sliceCount: SliceCount;
  numbers: number[];
  numberRange: NumberRangeId;
  showFirstExample: boolean;
  showStudentHeader: boolean;
  includeAnswerKey: boolean;
  paperSize: PaperSize;
  themeId: ThemeId;
}

const TOOL_SLUG = 'watermelon-seed-worksheet-maker';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);

const TITLE_MAX_LEN = 60;
const SUBTITLE_MAX_LEN = 100;
const MAX_SLICE_COUNT = 8;
const MIN_SEED_NUMBER = 0;
const MAX_SEED_NUMBER = 20;

const MODE_OPTIONS: Array<{ id: ActivityMode; label: string }> = [
  { id: 'draw', label: 'Draw Seeds' },
  { id: 'count', label: 'Count & Write' },
  { id: 'mixed', label: 'Mixed' },
];

const MODE_DEFAULT_SUBTITLES: Record<ActivityMode, string> = {
  draw: 'Draw watermelon seeds according to numbers!',
  count: 'Count the watermelon seeds and write the number!',
  mixed: 'Draw matching seeds or count and write the number!',
};

const BUILTIN_SUBTITLE_SET = new Set<string>(Object.values(MODE_DEFAULT_SUBTITLES));

const SLICE_COUNT_OPTIONS: SliceCount[] = [4, 6, 8];

const RANGE_OPTIONS: Array<{ id: NumberRangeId; label: string; min: number; max: number }> = [
  { id: '1-5', label: '1–5', min: 1, max: 5 },
  { id: '1-10', label: '1–10', min: 1, max: 10 },
  { id: '1-15', label: '1–15', min: 1, max: 15 },
  { id: '1-20', label: '1–20', min: 1, max: 20 },
];

const DEFAULT_NUMBERS = [4, 3, 2, 6, 5, 7, 1, 8];

const DEFAULT_FORM_STATE: WorksheetFormState = {
  title: 'Draw a Watermelon Seed!',
  subtitle: MODE_DEFAULT_SUBTITLES.draw,
  activityMode: 'draw',
  sliceCount: 6,
  numbers: [...DEFAULT_NUMBERS],
  numberRange: '1-10',
  showFirstExample: true,
  showStudentHeader: false,
  includeAnswerKey: false,
  paperSize: 'letter',
  themeId: 'ink-saver',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_MODES = new Set<ActivityMode>(['draw', 'count', 'mixed']);
const VALID_SLICE_COUNTS = new Set<SliceCount>([4, 6, 8]);
const VALID_RANGES = new Set<NumberRangeId>(RANGE_OPTIONS.map((option) => option.id));

function clampSeedNumber(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(MIN_SEED_NUMBER, Math.min(MAX_SEED_NUMBER, Math.round(value)));
}

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: WorksheetFormState
): WorksheetFormState {
  const title =
    typeof raw.title === 'string' ? raw.title.slice(0, TITLE_MAX_LEN) : defaults.title;
  const subtitle =
    typeof raw.subtitle === 'string'
      ? raw.subtitle.slice(0, SUBTITLE_MAX_LEN)
      : defaults.subtitle;
  const activityMode: ActivityMode =
    typeof raw.activityMode === 'string' && VALID_MODES.has(raw.activityMode as ActivityMode)
      ? (raw.activityMode as ActivityMode)
      : defaults.activityMode;
  const sliceCount: SliceCount =
    typeof raw.sliceCount === 'number' && VALID_SLICE_COUNTS.has(raw.sliceCount as SliceCount)
      ? (raw.sliceCount as SliceCount)
      : defaults.sliceCount;
  const numberRange: NumberRangeId =
    typeof raw.numberRange === 'string' && VALID_RANGES.has(raw.numberRange as NumberRangeId)
      ? (raw.numberRange as NumberRangeId)
      : defaults.numberRange;

  const numbers = Array.from({ length: MAX_SLICE_COUNT }, (_, idx) => {
    const candidate = Array.isArray(raw.numbers) ? raw.numbers[idx] : undefined;
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return clampSeedNumber(candidate);
    }
    return defaults.numbers[idx] ?? idx + 1;
  });

  const showFirstExample =
    typeof raw.showFirstExample === 'boolean'
      ? raw.showFirstExample
      : defaults.showFirstExample;
  const showStudentHeader =
    typeof raw.showStudentHeader === 'boolean'
      ? raw.showStudentHeader
      : defaults.showStudentHeader;
  const includeAnswerKey =
    typeof raw.includeAnswerKey === 'boolean'
      ? raw.includeAnswerKey
      : defaults.includeAnswerKey;
  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    title,
    subtitle,
    activityMode,
    sliceCount,
    numbers,
    numberRange,
    showFirstExample,
    showStudentHeader,
    includeAnswerKey,
    paperSize,
    themeId,
  };
}

function generateShuffledNumbers(
  rangeId: NumberRangeId,
  sliceCount: SliceCount,
  previous: number[]
): number[] {
  const cfg = RANGE_OPTIONS.find((item) => item.id === rangeId) ?? RANGE_OPTIONS[1];
  const pool: number[] = [];
  for (let n = cfg.min; n <= cfg.max; n += 1) {
    pool.push(n);
  }

  const pickSequence = (): number[] => {
    const next: number[] = [];
    let bag: number[] = [];

    const refillBag = () => {
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    };

    for (let i = 0; i < MAX_SLICE_COUNT; i += 1) {
      if (bag.length === 0) {
        refillBag();
      }
      next.push(bag.pop() ?? cfg.min);
    }
    return next;
  };

  let candidate = pickSequence();
  const prevVisible = previous.slice(0, sliceCount).join(',');
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (candidate.slice(0, sliceCount).join(',') !== prevVisible) {
      break;
    }
    candidate = pickSequence();
  }
  return candidate;
}

function toSafeFilename(rawTitle: string): string {
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    title,
    subtitle,
    activityMode,
    sliceCount,
    numbers,
    numberRange,
    showFirstExample,
    showStudentHeader,
    includeAnswerKey,
    paperSize,
    themeId,
  } = formState;

  const pageCount = includeAnswerKey ? 2 : 1;

  // Local text drafts so users can freely clear/retype any slice number without cursor jumps
  const [numberDrafts, setNumberDrafts] = useState<string[]>(() =>
    numbers.map((n) => String(n))
  );

  useEffect(() => {
    setNumberDrafts((prev) =>
      numbers.map((n, idx) => {
        const existing = prev[idx];
        if (existing !== undefined && existing !== '' && Number(existing) === n) {
          return existing;
        }
        return String(n);
      })
    );
  }, [numbers]);

  const updateFormField = useCallback(
    <K extends keyof WorksheetFormState>(field: K, value: WorksheetFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const handleModeChange = useCallback(
    (nextMode: ActivityMode) => {
      setFormState((prev) => {
        if (prev.activityMode === nextMode) {
          return prev;
        }
        const trimmedSubtitle = prev.subtitle.trim();
        const shouldAutoSyncSubtitle =
          trimmedSubtitle.length === 0 || BUILTIN_SUBTITLE_SET.has(trimmedSubtitle);
        return {
          ...prev,
          activityMode: nextMode,
          subtitle: shouldAutoSyncSubtitle
            ? MODE_DEFAULT_SUBTITLES[nextMode]
            : prev.subtitle,
        };
      });
    },
    [setFormState]
  );

  const handleSliceNumberInput = useCallback(
    (index: number, rawValue: string) => {
      const digitsOnly = rawValue.replace(/[^0-9]/g, '').slice(0, 2);
      setNumberDrafts((prev) => {
        const copy = [...prev];
        copy[index] = digitsOnly;
        return copy;
      });

      if (digitsOnly === '') {
        return;
      }

      const parsed = clampSeedNumber(Number.parseInt(digitsOnly, 10));
      setFormState((prev) => {
        if (prev.numbers[index] === parsed) {
          return prev;
        }
        const nextNumbers = [...prev.numbers];
        nextNumbers[index] = parsed;
        return { ...prev, numbers: nextNumbers };
      });
    },
    [setFormState]
  );

  const handleSliceNumberBlur = useCallback(
    (index: number) => {
      setNumberDrafts((prev) => {
        const raw = prev[index] ?? '';
        const clamped =
          raw.trim() === ''
            ? numbers[index] ?? 1
            : clampSeedNumber(Number.parseInt(raw, 10));
        if (numbers[index] !== clamped) {
          setFormState((current) => {
            const nextNumbers = [...current.numbers];
            nextNumbers[index] = clamped;
            return { ...current, numbers: nextNumbers };
          });
        }
        const copy = [...prev];
        copy[index] = String(clamped);
        return copy;
      });
    },
    [numbers, setFormState]
  );

  const handleRangeChange = useCallback(
    (nextRange: NumberRangeId) => {
      setFormState((prev) => {
        const shuffled = generateShuffledNumbers(nextRange, prev.sliceCount, prev.numbers);
        return {
          ...prev,
          numberRange: nextRange,
          numbers: shuffled,
        };
      });
    },
    [setFormState]
  );

  const handleShuffleNumbers = useCallback(() => {
    setFormState((prev) => ({
      ...prev,
      numbers: generateShuffledNumbers(prev.numberRange, prev.sliceCount, prev.numbers),
    }));
  }, [setFormState]);

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleReset = useCallback(() => {
    setFormState({
      ...DEFAULT_FORM_STATE,
      numbers: [...DEFAULT_NUMBERS],
    });
    setNumberDrafts(DEFAULT_NUMBERS.map((n) => String(n)));
    showToast({
      tone: 'info',
      title: 'Worksheet reset',
      detail: 'Restored default title, 6 slices (4, 3, 2, 6, 5, 7), US Letter, and Ink Saver.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Paper Size Selector (top bar across desktop & mobile) */}
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const supportsFirstExample = activityMode !== 'count';

  const controls = (
    <>
      {/* 1. Worksheet Header */}
      <section aria-labelledby="section-header" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-header" className="text-xs font-semibold text-slate-900">
            1. Worksheet Header
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="worksheet-title" className="text-xs font-medium text-slate-700">
              Worksheet Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/{TITLE_MAX_LEN}
            </span>
          </div>
          <input
            id="worksheet-title"
            type="text"
            value={title}
            maxLength={TITLE_MAX_LEN}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="Draw a Watermelon Seed!"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="worksheet-subtitle" className="text-xs font-medium text-slate-700">
              Instructions
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {subtitle.length}/{SUBTITLE_MAX_LEN}
            </span>
          </div>
          <input
            id="worksheet-subtitle"
            type="text"
            value={subtitle}
            maxLength={SUBTITLE_MAX_LEN}
            onChange={(e) => updateFormField('subtitle', e.target.value)}
            placeholder={MODE_DEFAULT_SUBTITLES[activityMode]}
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none">
          <span className="text-xs font-medium text-slate-700">
            Show Name &amp; Date Line
          </span>
          <input
            type="checkbox"
            checked={showStudentHeader}
            onChange={(e) => updateFormField('showStudentHeader', e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          />
        </label>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Activity & Layout */}
      <section aria-labelledby="section-activity" className="space-y-3.5">
        <h2 id="section-activity" className="text-xs font-semibold text-slate-900">
          2. Activity &amp; Layout
        </h2>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">Activity Mode</span>
          <div
            role="group"
            aria-label="Activity mode"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {MODE_OPTIONS.map((option) => {
              const isSelected = activityMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleModeChange(option.id)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">Slices per Page</span>
          <div
            role="group"
            aria-label="Slices per page"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {SLICE_COUNT_OPTIONS.map((count) => {
              const isSelected = sliceCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFormField('sliceCount', count)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium font-tabular whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {count} Slices
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 pt-0.5">
          {supportsFirstExample ? (
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none">
              <span className="text-xs font-medium text-slate-700">
                Show Example on Slice #1
              </span>
              <input
                type="checkbox"
                checked={showFirstExample}
                onChange={(e) => updateFormField('showFirstExample', e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              />
            </label>
          ) : null}

          <label className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none">
            <span className="text-xs font-medium text-slate-700">
              Include Answer Key (Page 2)
            </span>
            <input
              type="checkbox"
              checked={includeAnswerKey}
              onChange={(e) => updateFormField('includeAnswerKey', e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
            />
          </label>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Slice Numbers */}
      <section aria-labelledby="section-numbers" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-numbers" className="text-xs font-semibold text-slate-900">
            3. Slice Numbers
          </h2>
          <button
            type="button"
            onClick={handleShuffleNumbers}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Shuffle className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
            <span>Shuffle</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">Quick Shuffle Range</span>
          <div
            role="group"
            aria-label="Quick shuffle number range"
            className="grid grid-cols-4 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {RANGE_OPTIONS.map((range) => {
              const isSelected = numberRange === range.id;
              return (
                <button
                  key={range.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleRangeChange(range.id)}
                  className={`min-h-[32px] px-1.5 py-1 rounded-lg text-xs font-medium font-tabular whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {range.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: sliceCount }, (_, idx) => {
            const inputId = `slice-number-${idx + 1}`;
            const mixedTag =
              activityMode === 'mixed'
                ? idx % 2 === 0
                  ? 'Draw'
                  : 'Count'
                : null;
            return (
              <div key={inputId} className="space-y-1">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <label htmlFor={inputId} className="font-medium text-slate-700 font-tabular">
                    Slice {idx + 1}
                  </label>
                  {mixedTag ? (
                    <span className="text-slate-400">{mixedTag}</span>
                  ) : idx === 0 && showFirstExample && activityMode === 'draw' ? (
                    <span className="text-slate-400">Example</span>
                  ) : null}
                </div>
                <input
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={numberDrafts[idx] ?? String(numbers[idx] ?? 0)}
                  onChange={(e) => handleSliceNumberInput(idx, e.target.value)}
                  onBlur={() => handleSliceNumberBlur(idx)}
                  aria-label={`Slice ${idx + 1} seed count (0 to 20)`}
                  className="w-full min-h-[38px] px-3 py-1.5 text-base lg:text-sm font-medium font-tabular text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                />
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Enter any whole number from 0 to 20 per slice, or click Shuffle for a fresh set.
        </p>
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Classroom Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 24–65 lb (90–176 gsm) matte paper
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Choose &ldquo;Actual Size&rdquo; in your PDF viewer so the 36 pt safe frame, watermelon
          slices, and writing circles print at full proportions.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Reusable Math Center Tip
          </strong>
          Slide the printed sheet into a dry-erase pocket or laminate with cardstock so kids can
          draw seeds with wipe-off markers or place real buttons.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Low-Ink Coloring Mode
          </strong>
          Use the free Ink Saver theme for everyday classroom copies—children can color the rind
          green and melon red after completing their counting.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Watermelon Seed Worksheet Maker"
      toolSubtitle="Customize activity modes, slice counts, numbers & print themes"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <WatermelonWorksheetCanvas
          title={title}
          subtitle={subtitle}
          activityMode={activityMode}
          sliceCount={sliceCount}
          numbers={numbers}
          showFirstExample={showFirstExample}
          showStudentHeader={showStudentHeader}
          includeAnswerKey={includeAnswerKey}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
