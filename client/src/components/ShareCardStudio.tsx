import { useState } from 'react';

export interface ShareTheme {
  id: string;
  name: string;
  bg: string;
  cardBg: string;
  border: string;
  accent: string;
  accentDim: string;
  statsBg: string;
  taskBg: string;
  text: string;
  subtext: string;
  swatch: string;
}

export const SHARE_THEMES: ShareTheme[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Emerald',
    bg: '#09090b',
    cardBg: '#121217',
    border: '#27272a',
    accent: '#10b981',
    accentDim: 'rgba(16, 185, 129, 0.15)',
    statsBg: '#18181f',
    taskBg: '#15151c',
    text: '#ffffff',
    subtext: '#a1a1aa',
    swatch: '#10b981',
  },
  {
    id: 'midnight',
    name: 'Midnight Azure',
    bg: '#030712',
    cardBg: '#0b1329',
    border: '#1e293b',
    accent: '#38bdf8',
    accentDim: 'rgba(56, 189, 248, 0.15)',
    statsBg: '#111e38',
    taskBg: '#0e1830',
    text: '#f8fafc',
    subtext: '#94a3b8',
    swatch: '#38bdf8',
  },
  {
    id: 'forest',
    name: 'Cyber Mint',
    bg: '#021a12',
    cardBg: '#062d20',
    border: '#0d4a35',
    accent: '#34d399',
    accentDim: 'rgba(52, 211, 153, 0.15)',
    statsBg: '#093d2c',
    taskBg: '#083828',
    text: '#ecfdf5',
    subtext: '#6ee7b7',
    swatch: '#059669',
  },
  {
    id: 'violet',
    name: 'Neon Amethyst',
    bg: '#0c061a',
    cardBg: '#170d33',
    border: '#311b66',
    accent: '#c084fc',
    accentDim: 'rgba(192, 132, 252, 0.15)',
    statsBg: '#211447',
    taskBg: '#1c103d',
    text: '#faf5ff',
    subtext: '#d8b4fe',
    swatch: '#a855f7',
  },
  {
    id: 'crimson',
    name: 'Ruby Horizon',
    bg: '#180507',
    cardBg: '#260b0e',
    border: '#4a151b',
    accent: '#fb7185',
    accentDim: 'rgba(251, 113, 133, 0.15)',
    statsBg: '#331015',
    taskBg: '#2c0c11',
    text: '#fff1f2',
    subtext: '#fda4af',
    swatch: '#f43f5e',
  },
  {
    id: 'sunset',
    name: 'Solar Amber',
    bg: '#160c04',
    cardBg: '#271607',
    border: '#4e2c0e',
    accent: '#fbbf24',
    accentDim: 'rgba(251, 191, 36, 0.15)',
    statsBg: '#381f0a',
    taskBg: '#301a09',
    text: '#fffbeb',
    subtext: '#fcd34d',
    swatch: '#f59e0b',
  },
  {
    id: 'mono',
    name: 'Pure Monochrome',
    bg: '#000000',
    cardBg: '#121212',
    border: '#2a2a2a',
    accent: '#e4e4e7',
    accentDim: 'rgba(255, 255, 255, 0.12)',
    statsBg: '#1c1c1c',
    taskBg: '#171717',
    text: '#fafafa',
    subtext: '#a1a1aa',
    swatch: '#ffffff',
  },
];

export interface ShareCardTask {
  title: string;
  status: 'completed' | 'partial' | 'pending' | 'not_completed' | 'done' | 'not_done';
  progressPercent?: number;
  durationMinutes?: number;
  estimatedMinutes?: number;
  actualMinutes?: number;
  tag?: string;
}

export interface ShareCardData {
  title: string;
  eyebrow?: string;
  dateFormatted: string;
  completedCount: number;
  totalCount: number;
  plannedMinutes: number;
  completedMinutes: number;
  streak?: number;
  tasks: ShareCardTask[];
  authorName?: string;
  challengeTitle?: string;
  dayNumber?: number;
  totalDays?: number;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

export function fmtMinutes(mins: number): string {
  if (!mins || mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * High-DPI 2x Retina canvas renderer for the social share card
 */
export function renderShareCardCanvas(
  data: ShareCardData,
  theme: ShareTheme,
  options?: { showProfileName?: boolean; profileFullName?: string }
): HTMLCanvasElement {
  const dpr = 2;
  const W = 1200;
  const displayTasks = data.tasks.slice(0, 8);
  const hasMore = data.tasks.length > displayTasks.length;
  const H = Math.max(720, 420 + displayTasks.length * 64 + (hasMore ? 36 : 0));

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context not available.');

  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // Ambient Radial Glowing Mesh
  const glow1 = ctx.createRadialGradient(W - 140, 100, 10, W - 140, 100, 600);
  glow1.addColorStop(0, `${theme.accent}24`);
  glow1.addColorStop(1, 'transparent');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(120, H - 100, 10, 120, H - 100, 500);
  glow2.addColorStop(0, `${theme.accent}12`);
  glow2.addColorStop(1, 'transparent');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Main Card Container
  const mx = 48;
  const my = 48;
  const cw = W - mx * 2;
  const ch = H - my * 2;

  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  drawRoundRect(ctx, mx, my, cw, ch, 24);
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top Bar: Brand Pill on Left, Date & Status on Right
  const topY = my + 30;

  // SelfTrackr Brand Tag Pill
  ctx.fillStyle = theme.statsBg;
  ctx.beginPath();
  drawRoundRect(ctx, mx + 36, topY, 150, 32, 16);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Lightning bolt icon + SelfTrackr word
  ctx.fillStyle = theme.accent;
  ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('⚡ SelfTrackr', mx + 50, topY + 21);

  // Right side: Eyebrow + Formatted Date
  const dateStr = data.dateFormatted.toUpperCase();
  const eyebrowLabel = data.eyebrow || "TODAY'S LOG";

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accent;
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`● ${eyebrowLabel}`, mx + cw - 36, topY + 14);

  ctx.fillStyle = theme.subtext;
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(dateStr, mx + cw - 36, topY + 31);
  ctx.textAlign = 'left';

  // Hero Card Title
  const titleY = my + 102;
  ctx.fillStyle = theme.text;
  ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const displayTitle = data.title || "Today's Plan";
  ctx.fillText(displayTitle.slice(0, 50), mx + 36, titleY, cw - 72);

  // Subtitle / Momentum Tagline
  const pct = data.totalCount > 0 ? Math.round((data.completedCount / data.totalCount) * 100) : 0;
  const focusTimeStr = fmtMinutes(data.completedMinutes || data.plannedMinutes);
  ctx.fillStyle = theme.subtext;
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const subtitle = `🎯 ${data.completedCount} of ${data.totalCount} tasks completed (${pct}%) · ${focusTimeStr} focused`;
  ctx.fillText(subtitle, mx + 36, titleY + 28);

  // 3-Column Metrics Dashboard Strip
  const statsY = titleY + 48;
  const statsH = 78;
  ctx.fillStyle = theme.statsBg;
  ctx.beginPath();
  drawRoundRect(ctx, mx + 36, statsY, cw - 72, statsH, 16);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  const colW = (cw - 72) / 3;

  // Metric 1: Completion
  ctx.fillStyle = theme.accent;
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${data.completedCount} / ${data.totalCount}`, mx + 56, statsY + 38);
  ctx.fillStyle = theme.subtext;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Tasks Done (${pct}%)`, mx + 56, statsY + 58);

  // Metric 1 mini progress bar
  const progBarX = mx + 56;
  const progBarY = statsY + 64;
  const progBarW = 100;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  drawRoundRect(ctx, progBarX, progBarY, progBarW, 4, 2);
  ctx.fill();
  if (pct > 0) {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    drawRoundRect(ctx, progBarX, progBarY, Math.min(progBarW, Math.round(progBarW * (pct / 100))), 4, 2);
    ctx.fill();
  }

  // Divider 1
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(mx + 36 + colW, statsY + 16);
  ctx.lineTo(mx + 36 + colW, statsY + statsH - 16);
  ctx.stroke();

  // Metric 2: Deep Focus Time
  ctx.fillStyle = theme.text;
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(focusTimeStr, mx + 36 + colW + 28, statsY + 38);
  ctx.fillStyle = theme.subtext;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Focused Time Logged', mx + 36 + colW + 28, statsY + 58);

  // Divider 2
  ctx.beginPath();
  ctx.moveTo(mx + 36 + colW * 2, statsY + 16);
  ctx.lineTo(mx + 36 + colW * 2, statsY + statsH - 16);
  ctx.stroke();

  // Metric 3: Momentum / Streak
  const streakVal = data.streak && data.streak > 0 ? `${data.streak} Days` : pct === 100 ? '100% Done' : 'In Motion';
  const streakLabel = data.streak && data.streak > 0 ? 'Current Streak 🔥' : pct === 100 ? 'Sprint Completed 🎯' : 'Execution Pace ⚡';
  ctx.fillStyle = theme.accent;
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(streakVal, mx + 36 + colW * 2 + 28, statsY + 38);
  ctx.fillStyle = theme.subtext;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(streakLabel, mx + 36 + colW * 2 + 28, statsY + 58);

  // Sequenced Tasks Rows
  let curY = statsY + statsH + 20;

  if (displayTasks.length === 0) {
    // Empty state container
    ctx.fillStyle = theme.taskBg;
    ctx.beginPath();
    drawRoundRect(ctx, mx + 36, curY, cw - 72, 80, 14);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.stroke();

    ctx.fillStyle = theme.subtext;
    ctx.font = '500 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ No tasks logged yet for this day. Plan and conquer on selftrackr.app', mx + cw / 2, curY + 46);
    ctx.textAlign = 'left';
    curY += 92;
  } else {
    displayTasks.forEach((task, idx) => {
      const isDone = task.status === 'completed' || task.status === 'done';
      const isPartial = task.status === 'partial';
      const rowH = 52;

      // Card container for each task
      ctx.fillStyle = theme.taskBg;
      ctx.beginPath();
      drawRoundRect(ctx, mx + 36, curY, cw - 72, rowH, 12);
      ctx.fill();
      ctx.strokeStyle = isDone ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Sequence number badge (#01, #02...)
      const seqStr = `#${String(idx + 1).padStart(2, '0')}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      drawRoundRect(ctx, mx + 50, curY + 12, 38, 28, 6);
      ctx.fill();
      ctx.fillStyle = theme.subtext;
      ctx.font = '700 11.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(seqStr, mx + 69, curY + 30);
      ctx.textAlign = 'left';

      // Status pill badge
      const statusX = mx + 98;
      const statusY = curY + 14;
      if (isDone) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
        ctx.beginPath();
        drawRoundRect(ctx, statusX, statusY, 78, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#34d399';
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('✓ DONE', statusX + 13, statusY + 16);
      } else if (isPartial) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.beginPath();
        drawRoundRect(ctx, statusX, statusY, 82, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(`◷ ${task.progressPercent ?? 50}%`, statusX + 15, statusY + 16);
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        drawRoundRect(ctx, statusX, statusY, 74, 24, 6);
        ctx.fill();
        ctx.fillStyle = theme.subtext;
        ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('○ TO DO', statusX + 12, statusY + 16);
      }

      // Task Title
      const titleStartX = statusX + 90;
      const maxTitleW = cw - 320;
      ctx.fillStyle = isDone ? theme.subtext : theme.text;
      ctx.font = isDone
        ? '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        : '600 15.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

      ctx.fillText(task.title.slice(0, 60), titleStartX, curY + 32, maxTitleW);

      // Duration Tag on Right
      const estMins = task.estimatedMinutes ?? task.durationMinutes ?? 0;
      const isPart = task.status === 'partial';
      const isFin = task.status === 'completed' || task.status === 'done';
      const actMins = task.actualMinutes ?? (isFin ? estMins : isPart ? Math.round(estMins * ((task.progressPercent || 50) / 100)) : 0);

      let durationText = '';
      if (isPart && estMins > 0) {
        durationText = `⏱ ${fmtMinutes(actMins)} / ${fmtMinutes(estMins)}`;
      } else if (isFin && (actMins > 0 || estMins > 0)) {
        durationText = `⏱ ${fmtMinutes(actMins || estMins)}`;
      } else if (estMins > 0) {
        durationText = `⏱ ${fmtMinutes(estMins)}`;
      }

      if (durationText) {
        ctx.textAlign = 'right';
        ctx.fillStyle = isPart ? '#fbbf24' : isFin ? theme.accent : theme.subtext;
        ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(durationText, mx + cw - 52, curY + 32);
        ctx.textAlign = 'left';
      }

      curY += 60;
    });

    if (hasMore) {
      ctx.fillStyle = theme.subtext;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`+ ${data.tasks.length - displayTasks.length} more tasks tracked on selftrackr.app`, mx + 42, curY + 18);
    }
  }

  // Footer / Verification Bar
  const footDividerY = my + ch - 54;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(mx + 36, footDividerY);
  ctx.lineTo(mx + cw - 36, footDividerY);
  ctx.stroke();

  const footY = footDividerY + 28;

  // Left: Brand link
  ctx.fillStyle = theme.subtext;
  ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('selftrackr.app', mx + 36, footY);

  // Center: Verified Proof
  ctx.fillStyle = theme.accent;
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡ Verified Daily Execution Proof', mx + cw / 2, footY);

  // Right: Author Attribution
  const author = (options?.showProfileName && options?.profileFullName?.trim()) ? options.profileFullName.trim() : null;
  if (author) {
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.text;
    ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`by ${author}`, mx + cw - 36, footY);
  }
  ctx.textAlign = 'left';

  return canvas;
}

/**
 * 100% Reliable copy or download handler
 */
export async function copyOrDownloadCard(
  canvas: HTMLCanvasElement,
  filename: string,
  onMessage: (msg: string) => void,
  onError: (msg: string) => void
) {
  try {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas conversion failed'))), 'image/png');
    });

    let copiedToClipboard = false;
    if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && 'write' in navigator.clipboard) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        copiedToClipboard = true;
        onMessage('⚡ High-resolution social card copied to clipboard!');
      } catch (clipErr) {
        console.warn('Clipboard image write failed, triggering direct download fallback:', clipErr);
      }
    }

    if (!copiedToClipboard) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onMessage('Image downloaded to your device (ready to share on X / LinkedIn)!');
    }
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Could not export social card.');
  }
}

/**
 * Generates viral, high-converting formatted text for Twitter / X
 */
export function generateTwitterText(data: ShareCardData): string {
  const pct = data.totalCount > 0 ? Math.round((data.completedCount / data.totalCount) * 100) : 0;
  const streakText = data.streak && data.streak > 0 ? ` | 🔥 ${data.streak}d streak` : '';
  const focusMins = data.completedMinutes || data.plannedMinutes;
  const focusText = focusMins > 0 ? ` | ⏱️ ${fmtMinutes(focusMins)}` : '';

  const taskLines = data.tasks.slice(0, 8).map((t, i) => {
    const isDone = t.status === 'completed' || t.status === 'done';
    const isPartial = t.status === 'partial';
    const icon = isDone ? '✅' : isPartial ? '⏳' : '⬜';
    const est = t.estimatedMinutes ?? t.durationMinutes ?? 0;
    const act = t.actualMinutes ?? (isDone ? est : isPartial ? Math.round(est * ((t.progressPercent || 50) / 100)) : 0);
    const dur = isPartial && est > 0
      ? ` (${fmtMinutes(act)} logged · ${t.progressPercent || 50}% of ${fmtMinutes(est)})`
      : est > 0
      ? ` (${fmtMinutes(isDone ? (act || est) : est)})`
      : '';
    return `${String(i + 1).padStart(2, '0')}. ${icon} ${t.title}${dur}`;
  }).join('\n');

  const moreText = data.tasks.length > 8 ? `\n...and ${data.tasks.length - 8} more tasks` : '';

  const header = data.challengeTitle
    ? `🏆 ${data.challengeTitle} — Day ${data.dayNumber || 1}`
    : `🎯 ${data.title || "Today's Log"} — ${data.dateFormatted}`;

  return `${header}\n\n` +
    `⚡ Execution: ${data.completedCount}/${data.totalCount} completed (${pct}%)${focusText}${streakText}\n\n` +
    `${taskLines}${moreText}\n\n` +
    `Consistency compounds. Tracking daily momentum with @SelfTrackr 🚀\n` +
    `#BuildInPublic #100DaysOfCode #Productivity #SelfTrackr\n` +
    `https://selftrackr.app`;
}

/**
 * Generates high-impact professional narrative text for LinkedIn
 */
export function generateLinkedInText(data: ShareCardData, authorName?: string): string {
  const pct = data.totalCount > 0 ? Math.round((data.completedCount / data.totalCount) * 100) : 0;
  const focusHours = ((data.completedMinutes || data.plannedMinutes) / 60).toFixed(1);

  const taskLines = data.tasks.slice(0, 10).map((t, i) => {
    const isDone = t.status === 'completed' || t.status === 'done';
    const isPartial = t.status === 'partial';
    const est = t.estimatedMinutes ?? t.durationMinutes ?? 0;
    const act = t.actualMinutes ?? (isDone ? est : isPartial ? Math.round(est * ((t.progressPercent || 50) / 100)) : 0);
    const statusLabel = isDone ? '[Completed]' : isPartial ? `[${t.progressPercent || 50}% Done]` : '[Planned]';
    const dur = isPartial && est > 0
      ? ` · ${fmtMinutes(act)} logged of ${fmtMinutes(est)}`
      : est > 0
      ? ` · ${fmtMinutes(isDone ? (act || est) : est)}`
      : '';
    return `${i + 1}. ${statusLabel} ${t.title}${dur}`;
  }).join('\n');

  const authorTag = authorName ? ` — ${authorName}` : '';
  const header = data.challengeTitle
    ? `⚡ Challenge Sprint Log: ${data.challengeTitle} (Day ${data.dayNumber || 1})`
    : `⚡ Today's Execution Log — ${data.dateFormatted}${authorTag}`;

  return `${header}\n\n` +
    `"Consistency isn't about perfection; it's about compounding daily effort."\n\n` +
    `📊 Today's Snapshot:\n` +
    `• Goals Achieved: ${data.completedCount} of ${data.totalCount} (${pct}% execution rate)\n` +
    `• Deep Focus Time: ~${focusHours} hours\n\n` +
    `🎯 Daily Milestones:\n` +
    `${taskLines}\n\n` +
    `Public accountability keeps the standard high. What did you move forward today?\n\n` +
    `Track your daily momentum: https://selftrackr.app\n` +
    `#Productivity #BuildInPublic #SoftwareEngineering #Growth #SelfTrackr`;
}

/**
 * Live Interactive Card Preview Component
 */
export function ShareCardPreview({
  data,
  theme,
  showAuthor,
  authorName,
}: {
  data: ShareCardData;
  theme: ShareTheme;
  showAuthor: boolean;
  authorName?: string;
}) {
  const pct = data.totalCount > 0 ? Math.round((data.completedCount / data.totalCount) * 100) : 0;
  const displayTasks = data.tasks.slice(0, 6);
  const hasMore = data.tasks.length > displayTasks.length;
  const focusTimeStr = fmtMinutes(data.completedMinutes || data.plannedMinutes);
  const displayTitle = data.title || "Today's Plan";
  const eyebrowLabel = data.eyebrow || "TODAY'S LOG";

  return (
    <div
      className="share-card-wysiwyg"
      style={{
        backgroundColor: theme.bg,
        boxShadow: `0 24px 48px -12px rgba(0, 0, 0, 0.7), 0 0 0 1px ${theme.border}`,
      }}
    >
      {/* Ambient background glow */}
      <div
        className="share-preview-ambient-glow"
        style={{
          background: `radial-gradient(circle at top right, ${theme.accent}25 0%, transparent 70%)`,
        }}
      />

      {/* Inner card frame */}
      <div
        className="share-preview-inner-card"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
        }}
      >
        {/* Top bar */}
        <div className="share-preview-top-bar">
          <div
            className="share-preview-brand-pill"
            style={{
              backgroundColor: theme.statsBg,
              borderColor: theme.border,
              color: theme.accent,
            }}
          >
            ⚡ SelfTrackr
          </div>
          <div className="share-preview-date-group">
            <span className="share-preview-live-tag" style={{ color: theme.accent }}>
              ● {eyebrowLabel}
            </span>
            <span className="share-preview-date-text" style={{ color: theme.subtext }}>
              {data.dateFormatted}
            </span>
          </div>
        </div>

        {/* Hero title & subtitle */}
        <div className="share-preview-hero">
          <h2 className="share-preview-title" style={{ color: theme.text }}>
            {displayTitle}
          </h2>
          <p className="share-preview-subtitle" style={{ color: theme.subtext }}>
            🎯 {data.completedCount} of {data.totalCount} tasks completed ({pct}%) · {focusTimeStr} focused
          </p>
        </div>

        {/* 3-Column metrics pod */}
        <div
          className="share-preview-metrics-strip"
          style={{
            backgroundColor: theme.statsBg,
            borderColor: theme.border,
          }}
        >
          <div className="share-preview-metric-pod">
            <span className="pod-value" style={{ color: theme.accent }}>
              {data.completedCount} / {data.totalCount}
            </span>
            <span className="pod-label" style={{ color: theme.subtext }}>
              Tasks Done ({pct}%)
            </span>
            <div className="pod-progress-bar">
              <div
                className="pod-progress-fill"
                style={{ width: `${pct}%`, backgroundColor: theme.accent }}
              />
            </div>
          </div>

          <div className="share-preview-divider" />

          <div className="share-preview-metric-pod">
            <span className="pod-value" style={{ color: theme.text }}>
              {focusTimeStr}
            </span>
            <span className="pod-label" style={{ color: theme.subtext }}>
              Deep Focus
            </span>
          </div>

          <div className="share-preview-divider" />

          <div className="share-preview-metric-pod">
            <span className="pod-value" style={{ color: theme.accent }}>
              {data.streak && data.streak > 0 ? `${data.streak} Days` : pct === 100 ? '100% Done' : 'In Motion'}
            </span>
            <span className="pod-label" style={{ color: theme.subtext }}>
              {data.streak && data.streak > 0 ? 'Day Streak 🔥' : 'Momentum ⚡'}
            </span>
          </div>
        </div>

        {/* Sequenced tasks list */}
        <div className="share-preview-tasks-list">
          {displayTasks.length === 0 ? (
            <div className="share-preview-empty" style={{ color: theme.subtext }}>
              ✨ Clean slate — Add tasks to track your daily progress.
            </div>
          ) : (
            displayTasks.map((t, idx) => {
              const isDone = t.status === 'completed' || t.status === 'done';
              const isPartial = t.status === 'partial';

              return (
                <div
                  key={idx}
                  className="share-preview-task-row"
                  style={{
                    backgroundColor: theme.taskBg,
                    borderColor: isDone ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <span className="share-preview-seq-tag">
                    #{String(idx + 1).padStart(2, '0')}
                  </span>

                  {isDone ? (
                    <span className="share-preview-status-pill done">✓ DONE</span>
                  ) : isPartial ? (
                    <span className="share-preview-status-pill partial">
                      ◷ {t.progressPercent ?? 50}%
                    </span>
                  ) : (
                    <span className="share-preview-status-pill pending">○ TO DO</span>
                  )}

                  <span
                    className={`share-preview-task-title ${isDone ? 'done-text' : ''}`}
                    style={{ color: isDone ? theme.subtext : theme.text }}
                  >
                    {t.title}
                  </span>

                  {(() => {
                    const estMins = t.estimatedMinutes ?? t.durationMinutes ?? 0;
                    const isPart = t.status === 'partial';
                    const isFin = t.status === 'completed' || t.status === 'done';
                    const actMins = t.actualMinutes ?? (isFin ? estMins : isPart ? Math.round(estMins * ((t.progressPercent || 50) / 100)) : 0);

                    if (isPart && estMins > 0) {
                      return (
                        <span className="share-preview-task-dur partial-dur" style={{ color: '#fbbf24', fontWeight: 600 }}>
                          ⏱ {fmtMinutes(actMins)} / {fmtMinutes(estMins)}
                        </span>
                      );
                    }
                    if (isFin && (actMins > 0 || estMins > 0)) {
                      return (
                        <span className="share-preview-task-dur done-dur" style={{ color: theme.accent, fontWeight: 600 }}>
                          ⏱ {fmtMinutes(actMins || estMins)}
                        </span>
                      );
                    }
                    if (estMins > 0) {
                      return (
                        <span className="share-preview-task-dur" style={{ color: theme.subtext }}>
                          ⏱ {fmtMinutes(estMins)}
                        </span>
                      );
                    }
                    return null;
                  })()}
                </div>
              );
            })
          )}

          {hasMore && (
            <div className="share-preview-more" style={{ color: theme.subtext }}>
              + {data.tasks.length - displayTasks.length} more tasks tracked on selftrackr.app
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="share-preview-footer" style={{ borderTopColor: 'rgba(255, 255, 255, 0.08)' }}>
          <span className="share-preview-foot-link" style={{ color: theme.subtext }}>
            selftrackr.app
          </span>
          <span className="share-preview-foot-verified" style={{ color: theme.accent }}>
            ⚡ Verified Daily Execution Proof
          </span>
          {showAuthor && authorName ? (
            <span className="share-preview-foot-author" style={{ color: theme.text }}>
              by {authorName}
            </span>
          ) : (
            <span />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Complete Senior Designer Share Studio Widget
 */
export function ShareStudioWidget({
  data,
  defaultThemeId = 'obsidian',
  authorFullName,
  onMessage,
  onError,
}: {
  data: ShareCardData;
  defaultThemeId?: string;
  authorFullName?: string;
  onMessage: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [themeId, setThemeId] = useState(defaultThemeId);
  const [showAuthor, setShowAuthor] = useState(true);
  const [copyingImage, setCopyingImage] = useState(false);
  const [copiedType, setCopiedType] = useState<string | null>(null);

  const currentTheme = SHARE_THEMES.find((t) => t.id === themeId) || SHARE_THEMES[0];
  const activeAuthorName = authorFullName || data.authorName || 'User';

  const flashCopied = (type: string) => {
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleCopyImage = async () => {
    setCopyingImage(true);
    try {
      const canvas = renderShareCardCanvas(data, currentTheme, {
        showProfileName: showAuthor,
        profileFullName: activeAuthorName,
      });
      const safeFilename = `selftrackr-${(data.title || 'todays-plan').toLowerCase().replace(/[^a-z0-9]/g, '-')}.png`;
      await copyOrDownloadCard(canvas, safeFilename, onMessage, onError);
      flashCopied('image');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not generate card image.');
    } finally {
      setCopyingImage(false);
    }
  };

  const handleDownloadImage = () => {
    try {
      const canvas = renderShareCardCanvas(data, currentTheme, {
        showProfileName: showAuthor,
        profileFullName: activeAuthorName,
      });
      const safeFilename = `selftrackr-${(data.title || 'todays-plan').toLowerCase().replace(/[^a-z0-9]/g, '-')}.png`;
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = safeFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onMessage('Image downloaded to your device!');
      flashCopied('download');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not download card image.');
    }
  };

  const handleCopyTwitter = async () => {
    try {
      const text = generateTwitterText(data);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        onMessage('Formatted post copied! Ready to paste into X / Twitter.');
        flashCopied('twitter');
      } else {
        throw new Error('Clipboard not accessible');
      }
    } catch {
      onError('Could not copy text to clipboard.');
    }
  };

  const handleCopyLinkedIn = async () => {
    try {
      const text = generateLinkedInText(data, showAuthor ? activeAuthorName : undefined);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        onMessage('LinkedIn update copied to clipboard!');
        flashCopied('linkedin');
      } else {
        throw new Error('Clipboard not accessible');
      }
    } catch {
      onError('Could not copy text to clipboard.');
    }
  };

  const handleDirectTweet = () => {
    const text = generateTwitterText(data);
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="share-studio-widget">
      {/* Studio Header */}
      <div className="share-studio-header-row">
        <div className="share-studio-title-block">
          <span className="share-studio-icon-badge">⚡</span>
          <div>
            <h3>Today's Plan · Social Share Card Studio</h3>
            <p>Export an aesthetic, viral proof of today's work formatted for Twitter (X) and LinkedIn.</p>
          </div>
        </div>
      </div>

      {/* Theme selection pills */}
      <div className="share-theme-row">
        <span className="share-theme-label">Style Palette:</span>
        {SHARE_THEMES.map((th) => (
          <button
            key={th.id}
            type="button"
            className={`share-theme-chip ${themeId === th.id ? 'active' : ''}`}
            onClick={() => setThemeId(th.id)}
          >
            <span className="share-theme-swatch" style={{ background: th.swatch }} />
            {th.name}
          </button>
        ))}
      </div>

      {/* Signature toggle */}
      <div className="share-signature-toggle-row">
        <label className="share-toggle-label">
          <input
            type="checkbox"
            className="share-toggle-checkbox"
            checked={showAuthor}
            onChange={(e) => setShowAuthor(e.target.checked)}
          />
          <span>Include verified profile signature ({activeAuthorName})</span>
        </label>
      </div>

      {/* Live WYSIWYG Card Preview */}
      <div className="share-preview-container">
        <div className="share-preview-eyebrow">
          <span>LIVE SOCIAL CARD PREVIEW</span>
          <span className="share-preview-pill-res">2x Retina 1200px</span>
        </div>
        <ShareCardPreview
          data={data}
          theme={currentTheme}
          showAuthor={showAuthor}
          authorName={activeAuthorName}
        />
      </div>

      {/* Multi-Action Export Bar */}
      <div className="share-action-grid">
        <button
          type="button"
          className="share-btn-primary"
          onClick={handleCopyImage}
          disabled={copyingImage}
        >
          {copyingImage ? (
            <span>Rendering 2x Card...</span>
          ) : copiedType === 'image' ? (
            <span>✓ Card Image Copied!</span>
          ) : (
            <>
              <span>📋</span> Copy Image Card
            </>
          )}
        </button>

        <button
          type="button"
          className="share-btn-secondary"
          onClick={handleDownloadImage}
          title="Download PNG to device"
        >
          {copiedType === 'download' ? '✓ Downloaded' : '⬇️ Download PNG'}
        </button>

        <button
          type="button"
          className="share-btn-social twitter"
          onClick={handleCopyTwitter}
          title="Copy formatted post with emojis & tags for Twitter / X"
        >
          {copiedType === 'twitter' ? '✓ Copied for X!' : '𝕏 Copy for X'}
        </button>

        <button
          type="button"
          className="share-btn-social direct-tweet"
          onClick={handleDirectTweet}
          title="Open tweet composer in a new tab"
        >
          🐦 Post to X
        </button>

        <button
          type="button"
          className="share-btn-social linkedin"
          onClick={handleCopyLinkedIn}
          title="Copy professional achievement format for LinkedIn"
        >
          {copiedType === 'linkedin' ? '✓ Copied for LinkedIn!' : 'in Copy for LinkedIn'}
        </button>
      </div>
    </div>
  );
}
