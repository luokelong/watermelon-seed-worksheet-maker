import React from 'react';
import type {
  ActivityMode,
  HostTier,
  PaperConfig,
  SliceCount,
  ThemeId,
  ThemeOption,
} from '../types/print';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white outlines ready to color',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#666666]'],
  },
  {
    id: 'summer-melon',
    name: 'Summer Melon',
    description: 'Classic green border with bright red slices',
    isPro: true,
    swatchClasses: ['bg-[#1D8A46]', 'bg-[#F41F1F]', 'bg-[#FFFFFF]'],
  },
  {
    id: 'picnic-pastel',
    name: 'Picnic Pastel',
    description: 'Warm cream sheet with sage & coral accents',
    isPro: true,
    swatchClasses: ['bg-[#FCF9F2]', 'bg-[#5B8A68]', 'bg-[#F26B6B]'],
  },
  {
    id: 'berry-bright',
    name: 'Berry Bright',
    description: 'Clean white page with teal, ruby & lime pops',
    isPro: true,
    swatchClasses: ['bg-[#0D9488]', 'bg-[#E11D48]', 'bg-[#65A30D]'],
  },
];

interface ThemeVectorPalette {
  pageFill: string;
  frameStroke: string;
  frameWidth: number;
  frameInset: number;
  titleFill: string;
  subtitleFill: string;
  metaFill: string;
  headerLineStroke: string;
  rindFill: string;
  pithFill: string;
  fleshFill: string;
  outlineStroke: string;
  innerArcStroke: string | null;
  fleshInnerArcStroke: string | null;
  seedFill: string;
  badgeFill: string;
  badgeStroke: string;
  numberFill: string;
  answerTagFill: string;
  titleFont: string;
  bodyFont: string;
}

const THEME_PALETTES: Record<ThemeId, ThemeVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    frameStroke: '#111111',
    frameWidth: 1.25,
    frameInset: 0.625,
    titleFill: '#111111',
    subtitleFill: '#222222',
    metaFill: '#555555',
    headerLineStroke: '#333333',
    rindFill: '#FFFFFF',
    pithFill: '#FFFFFF',
    fleshFill: '#FFFFFF',
    outlineStroke: '#111111',
    innerArcStroke: '#111111',
    fleshInnerArcStroke: '#555555',
    seedFill: '#111111',
    badgeFill: '#FFFFFF',
    badgeStroke: '#111111',
    numberFill: '#111111',
    answerTagFill: '#111111',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'summer-melon': {
    pageFill: '#FFFFFF',
    frameStroke: '#1D8A46',
    frameWidth: 14,
    frameInset: 7,
    titleFill: '#E31C1C',
    subtitleFill: '#111111',
    metaFill: '#475569',
    headerLineStroke: '#334155',
    rindFill: '#4C9A1E',
    pithFill: '#FFFFFF',
    fleshFill: '#F41F1F',
    outlineStroke: '#111111',
    innerArcStroke: '#1D5E11',
    fleshInnerArcStroke: null,
    seedFill: '#111111',
    badgeFill: '#FFFFFF',
    badgeStroke: '#111111',
    numberFill: '#E31C1C',
    answerTagFill: '#1D8A46',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'picnic-pastel': {
    pageFill: '#FCF9F2',
    frameStroke: '#5B8A68',
    frameWidth: 9,
    frameInset: 4.5,
    titleFill: '#D14B4B',
    subtitleFill: '#2E3A32',
    metaFill: '#5C6B61',
    headerLineStroke: '#6D7F73',
    rindFill: '#6B9B76',
    pithFill: '#FFFDF8',
    fleshFill: '#F26B6B',
    outlineStroke: '#2E3A32',
    innerArcStroke: '#486F52',
    fleshInnerArcStroke: null,
    seedFill: '#262F29',
    badgeFill: '#FFFFFF',
    badgeStroke: '#2E3A32',
    numberFill: '#C84444',
    answerTagFill: '#486F52',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'berry-bright': {
    pageFill: '#FFFFFF',
    frameStroke: '#0D9488',
    frameWidth: 10,
    frameInset: 5,
    titleFill: '#E11D48',
    subtitleFill: '#0F172A',
    metaFill: '#475569',
    headerLineStroke: '#475569',
    rindFill: '#65A30D',
    pithFill: '#FFFFFF',
    fleshFill: '#F43F5E',
    outlineStroke: '#0F172A',
    innerArcStroke: '#3F6212',
    fleshInnerArcStroke: null,
    seedFill: '#0F172A',
    badgeFill: '#FFFFFF',
    badgeStroke: '#0F172A',
    numberFill: '#0F766E',
    answerTagFill: '#0D9488',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
};

type SeedCoord = readonly [number, number];

function buildRow(count: number, maxSpanU: number, v: number, vArcLift = 0): SeedCoord[] {
  if (count <= 0) return [];
  if (count === 1) return [[0, v]];
  const coords: SeedCoord[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const u = -maxSpanU + t * (2 * maxSpanU);
    const normalizedDist = Math.abs(u) / (maxSpanU || 1);
    const curvedV = v - normalizedDist * normalizedDist * vArcLift;
    coords.push([Number(u.toFixed(3)), Number(curvedV.toFixed(3))]);
  }
  return coords;
}

/**
 * Deterministic, collision-free seed coordinates in normalized flesh-radius space (u, v).
 * Every point stays safely below the flat top edge (v >= 0.16), inside the semicircular
 * flesh (hypot(u, v) <= 0.77), and cleanly clear of the bottom-center circular badge.
 */
const SEED_LAYOUTS: Record<number, readonly SeedCoord[]> = {
  0: [],
  1: [[0, 0.34]],
  2: [
    [-0.31, 0.34],
    [0.31, 0.34],
  ],
  3: [
    [-0.42, 0.30],
    [0, 0.42],
    [0.42, 0.30],
  ],
  // Matches the playful organic 4-seed arrangement in the reference illustration
  4: [
    [-0.50, 0.27],
    [-0.15, 0.48],
    [0.16, 0.27],
    [0.49, 0.39],
  ],
  5: [
    [-0.56, 0.25],
    [-0.22, 0.46],
    [0.02, 0.24],
    [0.27, 0.47],
    [0.56, 0.26],
  ],
  6: [
    [-0.58, 0.24],
    [-0.20, 0.24],
    [0.20, 0.24],
    [0.58, 0.24],
    [-0.35, 0.50],
    [0.35, 0.50],
  ],
  7: [
    [-0.60, 0.23],
    [-0.20, 0.23],
    [0.20, 0.23],
    [0.60, 0.23],
    [-0.41, 0.50],
    [0, 0.47],
    [0.41, 0.50],
  ],
  8: [
    [-0.62, 0.23],
    [-0.21, 0.22],
    [0.21, 0.22],
    [0.62, 0.23],
    [-0.49, 0.48],
    [-0.17, 0.47],
    [0.17, 0.47],
    [0.49, 0.48],
  ],
  9: [
    ...buildRow(5, 0.64, 0.22, 0.01),
    ...buildRow(4, 0.48, 0.49, 0.02),
  ],
  10: [
    ...buildRow(5, 0.64, 0.21, 0.01),
    ...buildRow(3, 0.41, 0.43, 0.01),
    [-0.36, 0.63],
    [0.36, 0.63],
  ],
  11: [
    ...buildRow(5, 0.65, 0.20, 0.01),
    ...buildRow(4, 0.50, 0.41, 0.01),
    [-0.35, 0.61],
    [0.35, 0.61],
  ],
  12: [
    ...buildRow(5, 0.65, 0.20, 0.01),
    ...buildRow(4, 0.52, 0.41, 0.01),
    ...buildRow(3, 0.36, 0.60, 0.01),
  ],
  13: [
    ...buildRow(5, 0.66, 0.19, 0.01),
    ...buildRow(5, 0.56, 0.40, 0.02),
    ...buildRow(3, 0.36, 0.59, 0.01),
  ],
  14: [
    ...buildRow(6, 0.67, 0.19, 0.01),
    ...buildRow(5, 0.57, 0.40, 0.02),
    ...buildRow(3, 0.36, 0.59, 0.01),
  ],
  15: [
    ...buildRow(6, 0.67, 0.19, 0.01),
    ...buildRow(5, 0.57, 0.40, 0.02),
    ...buildRow(4, 0.42, 0.59, 0.02),
  ],
  16: [
    ...buildRow(6, 0.68, 0.19, 0.01),
    ...buildRow(6, 0.60, 0.40, 0.02),
    ...buildRow(4, 0.42, 0.59, 0.02),
  ],
  17: [
    ...buildRow(7, 0.69, 0.18, 0.01),
    ...buildRow(6, 0.60, 0.39, 0.02),
    ...buildRow(4, 0.42, 0.58, 0.02),
  ],
  18: [
    ...buildRow(7, 0.69, 0.18, 0.01),
    ...buildRow(6, 0.60, 0.39, 0.02),
    ...buildRow(5, 0.45, 0.58, 0.02),
  ],
  19: [
    ...buildRow(7, 0.69, 0.18, 0.01),
    ...buildRow(7, 0.62, 0.39, 0.03),
    ...buildRow(5, 0.45, 0.58, 0.02),
  ],
  20: [
    ...buildRow(7, 0.69, 0.18, 0.01),
    ...buildRow(7, 0.62, 0.39, 0.03),
    ...buildRow(6, 0.46, 0.58, 0.03),
  ],
};

function getSeedCoords(count: number): readonly SeedCoord[] {
  const clamped = Math.max(0, Math.min(20, Math.round(count)));
  return SEED_LAYOUTS[clamped] ?? [];
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Generates a pure-vector rotated teardrop path with pre-baked coordinates (no SVG transform),
 * ensuring 100% identical rendering across browsers and svg2pdf.js PDF compilation.
 */
function buildTeardropSeedPath(
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  angleRad: number
): string {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rot = (lx: number, ly: number): [number, number] => [
    cx + lx * cos - ly * sin,
    cy + lx * sin + ly * cos,
  ];

  const [tipX, tipY] = rot(0, -halfH);
  const [rc1X, rc1Y] = rot(halfW * 0.92, -halfH * 0.14);
  const [rc2X, rc2Y] = rot(halfW * 1.04, halfH * 0.86);
  const [botX, botY] = rot(0, halfH);
  const [lc1X, lc1Y] = rot(-halfW * 1.04, halfH * 0.86);
  const [lc2X, lc2Y] = rot(-halfW * 0.92, -halfH * 0.14);

  return `M ${fmt(tipX)} ${fmt(tipY)} C ${fmt(rc1X)} ${fmt(rc1Y)}, ${fmt(rc2X)} ${fmt(rc2Y)}, ${fmt(botX)} ${fmt(botY)} C ${fmt(lc1X)} ${fmt(lc1Y)}, ${fmt(lc2X)} ${fmt(lc2Y)}, ${fmt(tipX)} ${fmt(tipY)} Z`;
}

function buildSemicirclePath(cx: number, topY: number, r: number, close = true): string {
  const startX = cx - r;
  const endX = cx + r;
  const arc = `M ${fmt(startX)} ${fmt(topY)} A ${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(endX)} ${fmt(topY)}`;
  return close ? `${arc} Z` : arc;
}

function wrapTitleLines(rawTitle: string): string[] {
  const cleaned = rawTitle.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return ['Draw a', 'Watermelon Seed!'];
  }
  if (cleaned.toLowerCase() === 'draw a watermelon seed!') {
    return ['Draw a', 'Watermelon Seed!'];
  }
  if (cleaned.length <= 21) {
    return [cleaned];
  }

  const words = cleaned.split(' ');
  if (words.length < 2) {
    return [cleaned.slice(0, 32)];
  }

  // Pick a split point that minimizes line imbalance while avoiding tiny orphan trailing words
  let bestIndex = 1;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i += 1) {
    const line1 = words.slice(0, i).join(' ');
    const line2 = words.slice(i).join(' ');
    const diff = Math.abs(line1.length - line2.length);
    const orphanPenalty = line2.length < 5 ? 14 : 0;
    const score = diff + orphanPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  const first = words.slice(0, bestIndex).join(' ');
  const second = words.slice(bestIndex).join(' ');
  return [first, second];
}

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

export interface WatermelonWorksheetCanvasProps {
  title: string;
  subtitle: string;
  activityMode: ActivityMode;
  sliceCount: SliceCount;
  numbers: number[];
  showFirstExample: boolean;
  showStudentHeader: boolean;
  includeAnswerKey: boolean;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function WatermelonWorksheetCanvas({
  title,
  subtitle,
  activityMode,
  sliceCount,
  numbers,
  showFirstExample,
  showStudentHeader,
  includeAnswerKey,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: WatermelonWorksheetCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const centerX = widthPt / 2;

  const frameX = marginPt + palette.frameInset;
  const frameY = marginPt + palette.frameInset;
  const frameW = widthPt - marginPt * 2 - palette.frameInset * 2;
  const frameH = heightPt - marginPt * 2 - palette.frameInset * 2;

  const innerPadX = palette.frameWidth / 2 + 24;
  const innerPadTop = palette.frameWidth / 2 + 18;
  const innerPadBottom = palette.frameWidth / 2 + 18;

  const safeLeft = marginPt + innerPadX;
  const safeRight = widthPt - marginPt - innerPadX;
  const safeWidth = safeRight - safeLeft;
  const safeTop = marginPt + innerPadTop;
  const safeBottom = heightPt - marginPt - innerPadBottom;

  const titleLines = wrapTitleLines(title);
  const longestTitleLine = Math.max(...titleLines.map((line) => line.length), 1);
  const titleFontSize =
    longestTitleLine > 28 ? 20 : longestTitleLine > 22 ? 23.5 : titleLines.length === 2 ? 27.5 : 26;
  const titleLineHeight = titleFontSize * 1.18;

  const displaySubtitle = clampText(
    subtitle || 'Draw watermelon seeds according to numbers!',
    90
  );
  const subtitleFontSize = displaySubtitle.length > 58 ? 10.5 : 12;

  const activeNumbers = numbers.slice(0, sliceCount);
  const rows = sliceCount / 2;
  const cols = 2;

  const pageKinds: Array<'worksheet' | 'answer-key'> = includeAnswerKey
    ? ['worksheet', 'answer-key']
    : ['worksheet'];
  const pageCount = pageKinds.length;

  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  return (
    <>
      {pageKinds.map((pageKind, pageIndex) => {
        const isAnswerKey = pageKind === 'answer-key';
        const pageNumber = pageIndex + 1;

        // Vertical rhythm from top inside the safe frame
        let cursorY = safeTop + titleFontSize * 0.92;
        const titleLineYs = titleLines.map((_, idx) => cursorY + idx * titleLineHeight);
        cursorY = titleLineYs[titleLineYs.length - 1];

        let answerTagY: number | null = null;
        if (isAnswerKey) {
          cursorY += 18;
          answerTagY = cursorY;
        }

        cursorY += 22;
        const subtitleY = cursorY;

        let studentHeaderY: number | null = null;
        if (showStudentHeader && !isAnswerKey) {
          cursorY += 28;
          studentHeaderY = cursorY;
        }

        const footerY = safeBottom - 3;
        const gridTop = cursorY + (rows === 4 ? 18 : 26);
        const gridBottom = footerY - (rows === 4 ? 18 : 24);
        const gridHeight = Math.max(200, gridBottom - gridTop);

        const colGap = 24;
        const cellW = (safeWidth - colGap) / cols;
        const cellH = gridHeight / rows;

        // Compute slice outer radius so semicircle + bottom overlapping badge fit with clean breathing room
        // Total visual height of slice + bottom badge overhang = R * 1.245
        const maxRadiusByWidth = cellW * 0.455;
        const maxRadiusByHeight = (cellH * 0.86) / 1.245;
        const maxCap = rows === 2 ? 104 : rows === 3 ? 92 : 76;
        const sliceR = Math.min(maxRadiusByWidth, maxRadiusByHeight, maxCap);

        const pithR = sliceR * 0.905;
        const fleshR = sliceR * 0.855;
        const badgeR = sliceR * 0.285;
        const badgeOffsetY = sliceR * 0.96;
        const outlineW = sliceR >= 86 ? 2.2 : 1.9;
        const numberFontSize = Math.round(badgeR * 1.08);
        const sliceTotalHeight = badgeOffsetY + badgeR;

        return (
          <div
            key={`${paper.id}-${pageKind}`}
            className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
          >
            <svg
              ref={(el) => onRegisterSvg(pageIndex, el)}
              xmlns="http://www.w3.org/2000/svg"
              width={widthPt}
              height={heightPt}
              viewBox={`0 0 ${widthPt} ${heightPt}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-auto block"
              role="img"
              aria-label={`${title || 'Watermelon Seed Worksheet'} - ${
                isAnswerKey ? 'Answer Key' : 'Student Worksheet'
              } (Page ${pageNumber} of ${pageCount})`}
            >
              {/* Flat sheet background */}
              <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

              {/* Print-safe page border frame (strictly inside 36pt safe margin) */}
              <rect
                x={fmt(frameX)}
                y={fmt(frameY)}
                width={fmt(frameW)}
                height={fmt(frameH)}
                fill="none"
                stroke={palette.frameStroke}
                strokeWidth={palette.frameWidth}
              />

              {/* Centered Header Title */}
              <g>
                {titleLines.map((line, idx) => (
                  <text
                    key={idx}
                    x={fmt(centerX)}
                    y={fmt(titleLineYs[idx])}
                    fill={palette.titleFill}
                    fontFamily={palette.titleFont}
                    fontSize={titleFontSize}
                    fontWeight={700}
                    textAnchor="middle"
                    dominantBaseline="alphabetic"
                  >
                    {line}
                  </text>
                ))}

                {isAnswerKey && answerTagY !== null ? (
                  <text
                    x={fmt(centerX)}
                    y={fmt(answerTagY)}
                    fill={palette.answerTagFill}
                    fontFamily={palette.bodyFont}
                    fontSize={10.5}
                    fontWeight={700}
                    letterSpacing={1.4}
                    textAnchor="middle"
                    dominantBaseline="alphabetic"
                  >
                    ANSWER KEY
                  </text>
                ) : null}

                <text
                  x={fmt(centerX)}
                  y={fmt(subtitleY)}
                  fill={palette.subtitleFill}
                  fontFamily={palette.bodyFont}
                  fontSize={subtitleFontSize}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {isAnswerKey
                    ? 'Completed seeds and matching numbers for quick checking.'
                    : displaySubtitle}
                </text>
              </g>

              {/* Optional Student Name & Date Line */}
              {showStudentHeader && !isAnswerKey && studentHeaderY !== null ? (
                <g>
                  <text
                    x={fmt(safeLeft + 6)}
                    y={fmt(studentHeaderY)}
                    fill={palette.subtitleFill}
                    fontFamily={palette.bodyFont}
                    fontSize={11}
                    fontWeight={700}
                    textAnchor="start"
                    dominantBaseline="alphabetic"
                  >
                    Name:
                  </text>
                  <line
                    x1={fmt(safeLeft + 44)}
                    y1={fmt(studentHeaderY + 1)}
                    x2={fmt(safeLeft + safeWidth * 0.62)}
                    y2={fmt(studentHeaderY + 1)}
                    stroke={palette.headerLineStroke}
                    strokeWidth={0.9}
                  />

                  <text
                    x={fmt(safeLeft + safeWidth * 0.67)}
                    y={fmt(studentHeaderY)}
                    fill={palette.subtitleFill}
                    fontFamily={palette.bodyFont}
                    fontSize={11}
                    fontWeight={700}
                    textAnchor="start"
                    dominantBaseline="alphabetic"
                  >
                    Date:
                  </text>
                  <line
                    x1={fmt(safeLeft + safeWidth * 0.67 + 34)}
                    y1={fmt(studentHeaderY + 1)}
                    x2={fmt(safeRight - 6)}
                    y2={fmt(studentHeaderY + 1)}
                    stroke={palette.headerLineStroke}
                    strokeWidth={0.9}
                  />
                </g>
              ) : null}

              {/* Watermelon Slice Grid */}
              <g>
                {activeNumbers.map((targetNumber, idx) => {
                  const row = Math.floor(idx / cols);
                  const col = idx % cols;
                  const cellX = safeLeft + col * (cellW + colGap);
                  const cellY = gridTop + row * cellH;
                  const cx = cellX + cellW / 2;
                  const topY = cellY + (cellH - sliceTotalHeight) / 2;
                  const badgeCy = topY + badgeOffsetY;

                  // Determine per-slice task type
                  const sliceTask: 'draw' | 'count' =
                    activityMode === 'mixed'
                      ? idx % 2 === 0
                        ? 'draw'
                        : 'count'
                      : activityMode;

                  const isExampleSlice =
                    !isAnswerKey &&
                    showFirstExample &&
                    idx === 0 &&
                    sliceTask === 'draw';

                  const shouldRenderSeeds =
                    isAnswerKey || sliceTask === 'count' || isExampleSlice;
                  const shouldRenderNumber =
                    isAnswerKey || sliceTask === 'draw';

                  const seedCoords = shouldRenderSeeds ? getSeedCoords(targetNumber) : [];
                  const seedScale =
                    targetNumber >= 16
                      ? 0.72
                      : targetNumber >= 11
                        ? 0.84
                        : targetNumber >= 7
                          ? 0.94
                          : 1;
                  const seedHalfW = sliceR * 0.036 * seedScale;
                  const seedHalfH = sliceR * 0.068 * seedScale;

                  return (
                    <g key={idx}>
                      {/* Outer rind fill */}
                      <path
                        d={buildSemicirclePath(cx, topY, sliceR, true)}
                        fill={palette.rindFill}
                        stroke="none"
                      />

                      {/* White pith layer */}
                      <path
                        d={buildSemicirclePath(cx, topY, pithR, true)}
                        fill={palette.pithFill}
                        stroke="none"
                      />

                      {/* Watermelon flesh */}
                      <path
                        d={buildSemicirclePath(cx, topY, fleshR, true)}
                        fill={palette.fleshFill}
                        stroke="none"
                      />

                      {/* Crisp inner rind arc line */}
                      {palette.innerArcStroke ? (
                        <path
                          d={buildSemicirclePath(cx, topY, pithR, false)}
                          fill="none"
                          stroke={palette.innerArcStroke}
                          strokeWidth={themeId === 'ink-saver' ? 1.15 : 0.75}
                        />
                      ) : null}

                      {/* Ink Saver secondary pith guide line so kids can color green rind & red flesh */}
                      {palette.fleshInnerArcStroke ? (
                        <path
                          d={buildSemicirclePath(cx, topY, fleshR, false)}
                          fill="none"
                          stroke={palette.fleshInnerArcStroke}
                          strokeWidth={0.85}
                        />
                      ) : null}

                      {/* Crisp outer semicircle & flat top outline */}
                      <path
                        d={buildSemicirclePath(cx, topY, sliceR, true)}
                        fill="none"
                        stroke={palette.outlineStroke}
                        strokeWidth={outlineW}
                        strokeLinejoin="round"
                      />

                      {/* Teardrop vector watermelon seeds */}
                      {seedCoords.map(([u, v], seedIdx) => {
                        const sx = cx + u * fleshR;
                        const sy = topY + v * fleshR;
                        const angleRad = -u * 0.28;
                        return (
                          <path
                            key={seedIdx}
                            d={buildTeardropSeedPath(sx, sy, seedHalfW, seedHalfH, angleRad)}
                            fill={palette.seedFill}
                            stroke="none"
                          />
                        );
                      })}

                      {/* Bottom-center circular number badge */}
                      <circle
                        cx={fmt(cx)}
                        cy={fmt(badgeCy)}
                        r={fmt(badgeR)}
                        fill={palette.badgeFill}
                        stroke={palette.badgeStroke}
                        strokeWidth={outlineW * 1.05}
                      />

                      {shouldRenderNumber ? (
                        <text
                          x={fmt(cx)}
                          y={fmt(badgeCy + numberFontSize * 0.35)}
                          fill={palette.numberFill}
                          fontFamily={palette.titleFont}
                          fontSize={numberFontSize}
                          fontWeight={700}
                          textAnchor="middle"
                          dominantBaseline="alphabetic"
                        >
                          {String(targetNumber)}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </g>

              {/* Footer Metadata & Conditional Free Centered Watermark */}
              {pageCount > 1 ? (
                <text
                  x={fmt(safeLeft)}
                  y={fmt(footerY)}
                  fill={palette.metaFill}
                  fontFamily={palette.bodyFont}
                  fontSize={8}
                  fontWeight={400}
                  textAnchor="start"
                  dominantBaseline="alphabetic"
                >
                  {isAnswerKey ? 'Answer Key' : 'Student Worksheet'}
                </text>
              ) : null}

              {showFreeWatermark ? (
                <text
                  x={fmt(centerX)}
                  y={fmt(footerY)}
                  fill="#888888"
                  fontFamily={palette.bodyFont}
                  fontSize={8}
                  fontWeight={400}
                  letterSpacing={0.4}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  PrintReadyTool.com
                </text>
              ) : null}

              {pageCount > 1 ? (
                <text
                  x={fmt(safeRight)}
                  y={fmt(footerY)}
                  fill={palette.metaFill}
                  fontFamily={palette.bodyFont}
                  fontSize={8}
                  fontWeight={700}
                  textAnchor="end"
                  dominantBaseline="alphabetic"
                >
                  {`Page ${pageNumber} of ${pageCount}`}
                </text>
              ) : null}
            </svg>
          </div>
        );
      })}
    </>
  );
}
