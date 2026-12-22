import React, { useMemo, useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  Calculator,
  LineChart as LineChartIcon,
  BarChart3,
  Copy,
  Check,
  RotateCcw,
  Sun,
  Moon,
  Plus,
  Minus,
  ShieldCheck,
  Sparkles,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

type TabMode = "salary" | "percent" | "history";
type HistInputMode = "pct" | "baht";
type ChartKind = "area" | "bar";

interface HistoryPoint {
  label: string;
  salary: number;
  pct: number | null;
  diff: number;
}

interface RankInfo {
  emoji: string;
  title: string;
  subtitle: string;
  tone: "emerald" | "cyan" | "amber" | "rose" | "slate";
}

function formatMoney(num: number): string {
  if (!Number.isFinite(num)) return "0";
  const hasDecimals = Math.abs(num % 1) > 0.005;
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
}

function formatSignedMoney(num: number): string {
  if (!Number.isFinite(num)) return "0 ฿";
  const rounded = Math.abs(num) < 0.005 ? 0 : num;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${formatMoney(Math.abs(rounded))} ฿`;
}

function formatSignedPercent(num: number): string {
  if (!Number.isFinite(num)) return "0.00%";
  const rounded = Math.abs(num) < 0.0005 ? 0 : num;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)}%`;
}

function parseInput(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (cleaned === "") return NaN;
  return Number(cleaned);
}

function getRank(annualPct: number): RankInfo {
  if (!Number.isFinite(annualPct)) {
    return { emoji: "📡", title: "รอสัญญาณข้อมูล", subtitle: "กรอกตัวเลขเพื่อวิเคราะห์", tone: "slate" };
  }
  if (annualPct < 0) {
    return { emoji: "🛡️", title: "โหมดประคองฐาน", subtitle: "ต่ำกว่าฐานเดิม", tone: "rose" };
  }
  if (annualPct === 0) {
    return { emoji: "☕", title: "นิ่งมั่นคง", subtitle: "ฐานเงินเดือนคงที่", tone: "slate" };
  }
  if (annualPct < 4) {
    return { emoji: "🌱", title: "ออกตัวได้ดี", subtitle: "เติบโตต่อเนื่อง", tone: "cyan" };
  }
  if (annualPct < 7) {
    return { emoji: "🚀", title: "เติบโตสม่ำเสมอ", subtitle: "จังหวะแข็งแรง", tone: "emerald" };
  }
  if (annualPct < 10) {
    return { emoji: "🔥", title: "ทะยานเหนือค่าเฉลี่ย", subtitle: "ผลงานโดดเด่น", tone: "amber" };
  }
  return { emoji: "👑", title: "สายโปรโตไว", subtitle: "ก้าวกระโดดชัดเจน", tone: "emerald" };
}

function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [dark, setDark] = useState<boolean>(true);
  const [tab, setTab] = useState<TabMode>("salary");

  // Single-year calculator state (kept strictly in memory)
  const [oldSalaryRaw, setOldSalaryRaw] = useState<string>("10000");
  const [newSalaryRaw, setNewSalaryRaw] = useState<string>("10500");
  const [raisePctRaw, setRaisePctRaw] = useState<string>("5");

  // Tenure history state (kept strictly in memory)
  const [histStartRaw, setHistStartRaw] = useState<string>("20000");
  const [histYears, setHistYears] = useState<number>(4);
  const [histInputMode, setHistInputMode] = useState<HistInputMode>("pct");
  const [histPctValues, setHistPctValues] = useState<string[]>(["5", "6", "4", "8"]);
  const [histBahtValues, setHistBahtValues] = useState<string[]>([
    "21000",
    "22260",
    "23150.4",
    "25002.43",
  ]);
  const [chartKind, setChartKind] = useState<ChartKind>("area");

  // UI feedback
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pulseBurst, setPulseBurst] = useState<number>(0);

  // Persist only theme preference (never salary inputs)
  useEffect(() => {
    try {
      const saved = localStorage.getItem("salary-studio-theme");
      if (saved === "light") setDark(false);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("salary-studio-theme", next ? "dark" : "light");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1900);
    return () => clearTimeout(t);
  }, [toast]);

  const handleCopy = useCallback(
    async (text: string, key: string, msg = "คัดลอกผลลัพธ์แล้ว") => {
      const ok = await copyToClipboard(text);
      if (ok) {
        setCopiedKey(key);
        showToast(msg);
        setTimeout(() => setCopiedKey(null), 1500);
      } else {
        showToast("ไม่สามารถคัดลอกได้อัตโนมัติ");
      }
    },
    [showToast]
  );

  // Single-year calculations
  const singleStats = useMemo(() => {
    const oldVal = parseInput(oldSalaryRaw);
    const validOld = Number.isFinite(oldVal) && oldVal > 0;
    if (!validOld) {
      return { valid: false, reason: "กรุณากรอกเงินเดือนเดิมให้มากกว่า 0 บาท" as string | null };
    }

    let newVal = NaN;
    let pct = NaN;
    if (tab === "salary") {
      newVal = parseInput(newSalaryRaw);
      if (!Number.isFinite(newVal) || newVal < 0) {
        return { valid: false, reason: null };
      }
      pct = ((newVal - oldVal) / oldVal) * 100;
    } else {
      const rawPct = parseInput(raisePctRaw);
      if (!Number.isFinite(rawPct)) {
        return { valid: false, reason: null };
      }
      newVal = Math.max(0, oldVal * (1 + rawPct / 100));
      pct = ((newVal - oldVal) / oldVal) * 100;
    }

    const diff = newVal - oldVal;
    return {
      valid: true,
      oldVal,
      newVal,
      pct,
      diff,
      diffYear: diff * 12,
      rank: getRank(pct),
    };
  }, [oldSalaryRaw, newSalaryRaw, raisePctRaw, tab]);

  // History series calculations
  const historyStats = useMemo(() => {
    const start = parseInput(histStartRaw);
    const validStart = Number.isFinite(start) && start > 0;
    const points: HistoryPoint[] = [
      { label: "เริ่มต้น", salary: validStart ? start : 0, pct: null, diff: 0 },
    ];

    if (!validStart) {
      return {
        valid: false,
        start: 0,
        points,
        endSalary: 0,
        totalDiff: 0,
        totalPct: 0,
        cagr: 0,
        rank: getRank(NaN),
      };
    }

    let prev = start;
    for (let i = 0; i < histYears; i++) {
      let cur = prev;
      let pct = 0;
      if (histInputMode === "pct") {
        const parsed = parseInput(histPctValues[i] ?? "0");
        pct = Number.isFinite(parsed) ? parsed : 0;
        cur = Math.max(0, prev * (1 + pct / 100));
        pct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
      } else {
        const parsed = parseInput(histBahtValues[i] ?? String(prev));
        cur = Number.isFinite(parsed) && parsed >= 0 ? parsed : prev;
        pct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
      }
      points.push({
        label: `ปีที่ ${i + 1}`,
        salary: Math.round(cur * 100) / 100,
        pct,
        diff: cur - prev,
      });
      prev = cur;
    }

    const endSalary = points[points.length - 1].salary;
    const totalDiff = endSalary - start;
    const totalPct = (totalDiff / start) * 100;
    const cagr =
      histYears > 0 && endSalary > 0
        ? (Math.pow(endSalary / start, 1 / histYears) - 1) * 100
        : 0;

    return {
      valid: true,
      start,
      points,
      endSalary,
      totalDiff,
      totalPct,
      cagr,
      rank: getRank(cagr),
    };
  }, [histStartRaw, histYears, histInputMode, histPctValues, histBahtValues]);

  // Adjust array sizes when years change
  const updateYears = useCallback(
    (next: number) => {
      const clamped = Math.min(30, Math.max(1, Math.round(next)));
      setHistYears(clamped);
      setHistPctValues((prev) => {
        const copy = [...prev];
        while (copy.length < clamped) copy.push("5");
        return copy;
      });
      setHistBahtValues((prev) => {
        const copy = [...prev];
        const start = parseInput(histStartRaw);
        let last =
          copy.length > 0
            ? parseInput(copy[copy.length - 1])
            : Number.isFinite(start) && start > 0
              ? start
              : 20000;
        while (copy.length < clamped) {
          last = Math.round(last * 1.05 * 100) / 100;
          copy.push(String(last));
        }
        return copy;
      });
    },
    [histStartRaw]
  );

  const switchHistInputMode = useCallback(
    (nextMode: HistInputMode) => {
      if (nextMode === histInputMode) return;
      if (nextMode === "baht") {
        setHistBahtValues(
          historyStats.points.slice(1).map((p) => String(Math.round(p.salary * 100) / 100))
        );
      } else {
        setHistPctValues(
          historyStats.points
            .slice(1)
            .map((p) => String(Math.round((p.pct ?? 0) * 100) / 100))
        );
      }
      setHistInputMode(nextMode);
    },
    [histInputMode, historyStats.points]
  );

  const quickFillPct = useCallback(
    (val: number) => {
      setHistInputMode("pct");
      setHistPctValues(Array.from({ length: histYears }, () => String(val)));
      showToast(`เติม +${val}% ให้ครบทุกปีแล้ว`);
      if (val >= 10) setPulseBurst((n) => n + 1);
    },
    [histYears, showToast]
  );

  const handleReset = useCallback(() => {
    setOldSalaryRaw("10000");
    setNewSalaryRaw("10500");
    setRaisePctRaw("5");
    setHistStartRaw("20000");
    setHistYears(4);
    setHistInputMode("pct");
    setHistPctValues(["5", "6", "4", "8"]);
    setHistBahtValues(["21000", "22260", "23150.4", "25002.43"]);
    setChartKind("area");
    showToast("รีเซ็ตเป็นค่าตัวอย่างแล้ว");
  }, [showToast]);

  // Gauge arc math (cap at 25% for visual ring fullness)
  const gaugePct = singleStats.valid ? Math.min(Math.max(Math.abs(singleStats.pct ?? 0), 0), 25) : 0;
  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (gaugePct / 25) * ringCirc;
  const isNegative = singleStats.valid && (singleStats.diff ?? 0) < -0.0001;
  const isPositive = singleStats.valid && (singleStats.diff ?? 0) > 0.0001;

  // Theme tokens
  const shellClass = dark
    ? "bg-[#05080f] text-slate-100"
    : "bg-slate-50 text-slate-900";
  const cardClass = dark
    ? "bg-slate-900/70 border-slate-800/90 shadow-[0_24px_80px_-20px_rgba(16,185,129,0.22)]"
    : "bg-white/90 border-slate-200/80 shadow-[0_20px_60px_-20px_rgba(15,23,42,0.16)]";
  const surfaceClass = dark
    ? "bg-slate-950/60 border-slate-800"
    : "bg-slate-50/90 border-slate-200/80";
  const inputClass = dark
    ? "bg-slate-950/80 border-slate-700/80 text-white placeholder-slate-500 focus:border-emerald-400 focus:ring-emerald-500/25"
    : "bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:ring-emerald-200";
  const mutedText = dark ? "text-slate-400" : "text-slate-500";
  const tickColor = dark ? "#94a3b8" : "#64748b";
  const gridColor = dark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.08)";

  return (
    <div
      className={`relative min-h-screen w-full overflow-x-hidden transition-colors duration-300 ${shellClass} flex items-center justify-center p-3 sm:p-6`}
      style={{ fontFamily: '"Inter", "Noto Sans Thai", system-ui, sans-serif' }}
    >
      {/* Ambient Cyber Grid & Glow Orbs */}
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage: dark
              ? "linear-gradient(rgba(16,185,129,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.07) 1px, transparent 1px)"
              : "linear-gradient(rgba(16,185,129,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(14,165,233,0.06) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
        <div className="absolute -top-32 -left-24 h-80 w-80 rounded-full bg-emerald-500/20 blur-[100px]" />
        <div className="absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-cyan-500/20 blur-[110px]" />
      </div>

      {/* Main Futuristic HUD Card */}
      <main
        className={`relative z-10 w-full max-w-3xl rounded-[28px] border backdrop-blur-2xl overflow-hidden transition-colors duration-300 ${cardClass}`}
      >
        {/* Top Glowing Accent Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-teal-500" />

        {/* Header */}
        <header className="px-5 sm:px-7 pt-5 pb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase border ${
                  dark
                    ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-300"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Private Mode
              </span>
              <span
                className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-medium ${mutedText}`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                ข้อมูลอยู่ในเครื่องคุณเท่านั้น
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-2 flex items-center gap-2">
              <span className="bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 bg-clip-text text-transparent">
                คำนวณเงินเดือนขึ้น
              </span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPulseBurst((n) => n + 1);
                showToast("ยินดีด้วยกับทุกก้าวที่เติบโต! 🎉");
              }}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border active:scale-95 transition ${
                dark
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ฉลอง</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="สลับโหมดมืด/สว่าง"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center active:scale-95 transition ${
                dark
                  ? "bg-slate-800/80 border-slate-700 text-amber-300 hover:bg-slate-800"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Celebration Pulse Ring */}
        {pulseBurst > 0 && (
          <div
            key={pulseBurst}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
          >
            <div className="h-44 w-44 rounded-full border-4 border-emerald-400/70 animate-ping" />
          </div>
        )}

        <div className="px-5 sm:px-7 pb-6 space-y-5">
          {/* Navigation Tabs */}
          <nav
            role="tablist"
            aria-label="โหมดการคำนวณ"
            className={`grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border ${surfaceClass}`}
          >
            {(
              [
                { id: "salary", label: "หา % เงินขึ้น", icon: Calculator },
                { id: "percent", label: "คิดจาก % ที่ขึ้น", icon: Zap },
                { id: "history", label: "กราฟอายุงาน", icon: TrendingUp },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition active:scale-[0.98] ${
                    active
                      ? dark
                        ? "bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_20px_-6px_rgba(16,185,129,0.5)]"
                        : "bg-white text-emerald-700 border border-emerald-200 shadow-sm"
                      : `${mutedText} hover:text-emerald-400 border border-transparent`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* SINGLE-YEAR VIEW (Tabs 1 & 2) */}
          {tab !== "history" && (
            <section className="space-y-5">
              {/* Inputs Bento Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className={`rounded-2xl border p-4 ${surfaceClass}`}>
                  <label
                    htmlFor="old-salary-input"
                    className={`block text-xs font-semibold uppercase tracking-wide mb-2 ${mutedText}`}
                  >
                    เงินเดือนเดิม (บาท/เดือน)
                  </label>
                  <div className="relative">
                    <input
                      id="old-salary-input"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={oldSalaryRaw}
                      onChange={(e) => setOldSalaryRaw(e.target.value)}
                      placeholder="เช่น 10000"
                      className={`w-full rounded-xl border px-4 py-3 pr-12 text-xl font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                    />
                    <span className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold ${mutedText}`}>
                      ฿
                    </span>
                  </div>
                </div>

                {tab === "salary" ? (
                  <div className={`rounded-2xl border p-4 ${surfaceClass}`}>
                    <label
                      htmlFor="new-salary-input"
                      className={`block text-xs font-semibold uppercase tracking-wide mb-2 ${mutedText}`}
                    >
                      เงินเดือนใหม่ (บาท/เดือน)
                    </label>
                    <div className="relative">
                      <input
                        id="new-salary-input"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={newSalaryRaw}
                        onChange={(e) => setNewSalaryRaw(e.target.value)}
                        placeholder="เช่น 10500"
                        className={`w-full rounded-xl border px-4 py-3 pr-12 text-xl font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                      />
                      <span className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold ${mutedText}`}>
                        ฿
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className={`rounded-2xl border p-4 space-y-2.5 ${surfaceClass}`}>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="raise-pct-input"
                        className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}
                      >
                        เปอร์เซ็นต์ที่ปรับขึ้น (%)
                      </label>
                      <span className="text-xs font-bold text-emerald-400 tabular-nums">
                        {raisePctRaw || "0"}%
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="raise-pct-input"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={raisePctRaw}
                        onChange={(e) => setRaisePctRaw(e.target.value)}
                        placeholder="เช่น 5"
                        className={`w-full rounded-xl border px-4 py-2.5 pr-10 text-xl font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                      />
                      <span className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold ${mutedText}`}>
                        %
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="25"
                      step="0.5"
                      value={Number.isFinite(parseInput(raisePctRaw)) ? Math.min(25, Math.max(0, parseInput(raisePctRaw))) : 0}
                      onChange={(e) => setRaisePctRaw(e.target.value)}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[3, 5, 7, 10, 15].map((preset) => {
                        const active = Math.abs(parseInput(raisePctRaw) - preset) < 0.001;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setRaisePctRaw(String(preset));
                              if (preset >= 10) setPulseBurst((n) => n + 1);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              active
                                ? "bg-emerald-500 text-slate-950 shadow-sm"
                                : dark
                                  ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                                  : "bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50"
                            }`}
                          >
                            +{preset}%
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Futuristic Telemetry Result Bento */}
              <div
                className={`rounded-3xl border p-5 sm:p-6 transition-all ${
                  isNegative
                    ? dark
                      ? "bg-gradient-to-br from-rose-950/60 via-slate-900/90 to-slate-950 border-rose-500/30"
                      : "bg-gradient-to-br from-rose-50 via-white to-orange-50/60 border-rose-200"
                    : dark
                      ? "bg-gradient-to-br from-emerald-950/50 via-slate-900/90 to-cyan-950/40 border-emerald-500/30"
                      : "bg-gradient-to-br from-emerald-50 via-white to-cyan-50/70 border-emerald-200"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  {/* SVG Circular Growth Gauge */}
                  <div className="relative flex items-center justify-center shrink-0 self-center sm:self-auto">
                    <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                      <circle
                        cx="70"
                        cy="70"
                        r={ringRadius}
                        strokeWidth="11"
                        fill="none"
                        className={dark ? "stroke-slate-800" : "stroke-slate-200/80"}
                      />
                      <circle
                        cx="70"
                        cy="70"
                        r={ringRadius}
                        strokeWidth="11"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        className={`transition-all duration-500 ${
                          isNegative
                            ? "stroke-rose-500"
                            : isPositive
                              ? "stroke-emerald-400"
                              : "stroke-slate-400"
                        }`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                      <span className="text-xl leading-none">
                        {singleStats.valid ? singleStats.rank?.emoji : "📡"}
                      </span>
                      <span
                        className={`text-lg font-extrabold tabular-nums mt-1 ${
                          isNegative
                            ? "text-rose-400"
                            : isPositive
                              ? dark
                                ? "text-emerald-300"
                                : "text-emerald-700"
                              : mutedText
                        }`}
                      >
                        {singleStats.valid ? formatSignedPercent(singleStats.pct ?? 0) : "—"}
                      </span>
                    </div>
                  </div>

                  {/* Main Telemetry Numbers */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p
                          className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${
                            isNegative
                              ? "text-rose-400"
                              : dark
                                ? "text-emerald-400"
                                : "text-emerald-700"
                          }`}
                        >
                          {isNegative ? (
                            <ArrowDownRight className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                          {tab === "salary" ? "อัตราปรับขึ้นสุทธิ" : "ฐานเงินเดือนใหม่"}
                        </p>
                        <p
                          className={`text-3xl sm:text-5xl font-extrabold tracking-tight tabular-nums mt-1 ${
                            isNegative
                              ? "text-rose-400"
                              : dark
                                ? "text-white"
                                : "text-slate-900"
                          }`}
                        >
                          {singleStats.valid
                            ? tab === "salary"
                              ? formatSignedPercent(singleStats.pct ?? 0)
                              : `${formatMoney(singleStats.newVal ?? 0)} ฿`
                            : "—"}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!singleStats.valid) {
                            showToast("กรอกข้อมูลให้ครบก่อนคัดลอก");
                            return;
                          }
                          const txt = `เงินเดือนเดิม ${formatMoney(singleStats.oldVal ?? 0)} ฿ → ใหม่ ${formatMoney(singleStats.newVal ?? 0)} ฿ (${formatSignedPercent(singleStats.pct ?? 0)}, ${formatSignedMoney(singleStats.diff ?? 0)}/เดือน, ${formatSignedMoney(singleStats.diffYear ?? 0)}/ปี)`;
                          handleCopy(txt, "single");
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border active:scale-95 transition shrink-0 ${
                          dark
                            ? "bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm"
                        }`}
                      >
                        {copiedKey === "single" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        คัดลอกผล
                      </button>
                    </div>

                    {!singleStats.valid && singleStats.reason && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300">
                        {singleStats.reason}
                      </div>
                    )}

                    {/* Mini KPI Grid */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className={`rounded-xl border p-2.5 ${surfaceClass}`}>
                        <p className={`text-[10px] sm:text-[11px] font-medium ${mutedText}`}>
                          ส่วนต่าง/เดือน
                        </p>
                        <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5">
                          {singleStats.valid ? formatSignedMoney(singleStats.diff ?? 0) : "—"}
                        </p>
                      </div>
                      <div className={`rounded-xl border p-2.5 ${surfaceClass}`}>
                        <p className={`text-[10px] sm:text-[11px] font-medium ${mutedText}`}>
                          ส่วนต่าง/ปี (×12)
                        </p>
                        <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5">
                          {singleStats.valid ? formatSignedMoney(singleStats.diffYear ?? 0) : "—"}
                        </p>
                      </div>
                      <div className={`rounded-xl border p-2.5 ${surfaceClass}`}>
                        <p className={`text-[10px] sm:text-[11px] font-medium ${mutedText}`}>
                          {tab === "salary" ? "เงินเดือนใหม่" : "เปอร์เซ็นต์"}
                        </p>
                        <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5">
                          {singleStats.valid
                            ? tab === "salary"
                              ? `${formatMoney(singleStats.newVal ?? 0)} ฿`
                              : formatSignedPercent(singleStats.pct ?? 0)
                            : "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Comparison Bars */}
                <div className="mt-5 pt-4 border-t border-slate-500/15 space-y-2.5">
                  <div>
                    <div className={`flex justify-between text-xs mb-1 ${mutedText}`}>
                      <span>ฐานเดิม</span>
                      <span className="tabular-nums font-semibold">
                        {singleStats.valid ? `${formatMoney(singleStats.oldVal ?? 0)} ฿` : "0 ฿"}
                      </span>
                    </div>
                    <div className={`h-2.5 w-full rounded-full overflow-hidden ${dark ? "bg-slate-800" : "bg-slate-200/80"}`}>
                      <div
                        className="h-full rounded-full bg-slate-400 transition-all duration-500"
                        style={{
                          width: singleStats.valid
                            ? `${Math.max(
                                ((singleStats.oldVal ?? 0) /
                                  Math.max(singleStats.oldVal ?? 1, singleStats.newVal ?? 1, 1)) *
                                  100,
                                2
                              )}%`
                            : "0%",
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold">ฐานใหม่</span>
                      <span className="tabular-nums font-bold text-emerald-400">
                        {singleStats.valid ? `${formatMoney(singleStats.newVal ?? 0)} ฿` : "0 ฿"}
                      </span>
                    </div>
                    <div className={`h-2.5 w-full rounded-full overflow-hidden ${dark ? "bg-slate-800" : "bg-slate-200/80"}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isNegative
                            ? "bg-gradient-to-r from-rose-500 to-orange-400"
                            : "bg-gradient-to-r from-emerald-400 to-cyan-400"
                        }`}
                        style={{
                          width: singleStats.valid
                            ? `${Math.max(
                                ((singleStats.newVal ?? 0) /
                                  Math.max(singleStats.oldVal ?? 1, singleStats.newVal ?? 1, 1)) *
                                  100,
                                2
                              )}%`
                            : "0%",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* TENURE HISTORY & RECHARTS GRAPH (Tab 3) */}
          {tab === "history" && (
            <section className="space-y-5">
              {/* Top Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className={`rounded-2xl border p-4 ${surfaceClass}`}>
                  <label
                    htmlFor="hist-start-input"
                    className={`block text-xs font-semibold uppercase tracking-wide mb-2 ${mutedText}`}
                  >
                    เงินเดือนเริ่มต้นปีแรก (บาท)
                  </label>
                  <div className="relative">
                    <input
                      id="hist-start-input"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={histStartRaw}
                      onChange={(e) => setHistStartRaw(e.target.value)}
                      placeholder="เช่น 20000"
                      className={`w-full rounded-xl border px-4 py-2.5 pr-12 text-lg font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                    />
                    <span className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold ${mutedText}`}>
                      ฿
                    </span>
                  </div>
                </div>

                <div className={`rounded-2xl border p-4 ${surfaceClass}`}>
                  <label
                    htmlFor="hist-years-input"
                    className={`block text-xs font-semibold uppercase tracking-wide mb-2 ${mutedText}`}
                  >
                    อยู่ที่บริษัทนี้มากี่ปี
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="ลดจำนวนปี"
                      onClick={() => updateYears(histYears - 1)}
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center active:scale-95 transition ${
                        dark
                          ? "bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      id="hist-years-input"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="30"
                      value={histYears}
                      onChange={(e) => {
                        const v = parseInput(e.target.value);
                        if (Number.isFinite(v) && v >= 1 && v <= 30) updateYears(v);
                      }}
                      className={`w-full rounded-xl border px-3 py-2.5 text-center text-lg font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                    />
                    <button
                      type="button"
                      aria-label="เพิ่มจำนวนปี"
                      onClick={() => updateYears(histYears + 1)}
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center active:scale-95 transition ${
                        dark
                          ? "bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Fill + Mode Switch */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-xs font-semibold mr-1 ${mutedText}`}>เติมทุกปีไว:</span>
                  {[3, 5, 7, 10].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => quickFillPct(v)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                        dark
                          ? "bg-slate-800/80 border-slate-700 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                      }`}
                    >
                      +{v}%
                    </button>
                  ))}
                </div>

                <div className={`inline-flex p-0.5 rounded-xl border ${surfaceClass}`}>
                  <button
                    type="button"
                    onClick={() => switchHistInputMode("pct")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      histInputMode === "pct"
                        ? dark
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-white text-emerald-700 shadow-sm"
                        : mutedText
                    }`}
                  >
                    กรอกเป็น %
                  </button>
                  <button
                    type="button"
                    onClick={() => switchHistInputMode("baht")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      histInputMode === "baht"
                        ? dark
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-white text-emerald-700 shadow-sm"
                        : mutedText
                    }`}
                  >
                    กรอกเป็นเงินเดือน (฿)
                  </button>
                </div>
              </div>

              {/* Year Inputs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {Array.from({ length: histYears }).map((_, idx) => {
                  const pt = historyStats.points[idx + 1];
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition hover:border-emerald-400/50 ${surfaceClass}`}
                    >
                      <span className="text-xs font-bold w-12 shrink-0 text-emerald-400">
                        ปีที่ {idx + 1}
                      </span>
                      <div className="relative flex-1 min-w-0">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={
                            histInputMode === "pct"
                              ? (histPctValues[idx] ?? "")
                              : (histBahtValues[idx] ?? "")
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (histInputMode === "pct") {
                              setHistPctValues((prev) => {
                                const next = [...prev];
                                next[idx] = val;
                                return next;
                              });
                            } else {
                              setHistBahtValues((prev) => {
                                const next = [...prev];
                                next[idx] = val;
                                return next;
                              });
                            }
                          }}
                          className={`w-full rounded-lg border px-2.5 py-1.5 pr-7 text-sm font-bold outline-none focus:ring-2 transition tabular-nums ${inputClass}`}
                        />
                        <span className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold ${mutedText}`}>
                          {histInputMode === "pct" ? "%" : "฿"}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-right w-24 shrink-0 tabular-nums">
                        {historyStats.valid && pt
                          ? histInputMode === "pct"
                            ? `${formatMoney(pt.salary)} ฿`
                            : formatSignedPercent(pt.pct ?? 0)
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* KPI Bento Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-600 text-slate-950 p-3.5 shadow-lg shadow-emerald-500/20">
                  <p className="text-[11px] font-bold opacity-80">เงินเดือนปัจจุบัน</p>
                  <p className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
                    {historyStats.valid ? `${formatMoney(historyStats.endSalary)} ฿` : "—"}
                  </p>
                </div>
                <div className={`rounded-2xl border p-3.5 ${surfaceClass}`}>
                  <p className={`text-[11px] font-medium ${mutedText}`}>เพิ่มรวมทั้งหมด</p>
                  <p className="text-base font-extrabold tabular-nums mt-0.5">
                    {historyStats.valid ? formatSignedMoney(historyStats.totalDiff) : "—"}
                  </p>
                </div>
                <div className={`rounded-2xl border p-3.5 ${surfaceClass}`}>
                  <p className={`text-[11px] font-medium ${mutedText}`}>เติบโตรวม</p>
                  <p
                    className={`text-base font-extrabold tabular-nums mt-0.5 ${
                      historyStats.totalPct < 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {historyStats.valid ? formatSignedPercent(historyStats.totalPct) : "—"}
                  </p>
                </div>
                <div className={`rounded-2xl border p-3.5 ${surfaceClass}`}>
                  <p className={`text-[11px] font-medium ${mutedText}`}>เฉลี่ยต่อปี</p>
                  <p className="text-base font-extrabold tabular-nums mt-0.5 flex items-center gap-1">
                    {historyStats.valid ? formatSignedPercent(historyStats.cagr) : "—"}
                    <span className="text-sm">{historyStats.rank.emoji}</span>
                  </p>
                </div>
              </div>

              {/* Interactive Recharts Panel */}
              <div className={`rounded-3xl border p-4 sm:p-5 ${surfaceClass}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-bold">กราฟการเติบโตของเงินเดือน</h2>
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                        dark
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-emerald-50 border-emerald-200 text-emerald-700"
                      }`}
                    >
                      {historyStats.rank.emoji} {historyStats.rank.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className={`inline-flex p-0.5 rounded-lg border ${
                        dark ? "bg-slate-900 border-slate-800" : "bg-slate-100 border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setChartKind("area")}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                          chartKind === "area"
                            ? dark
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-white text-emerald-700 shadow-sm"
                            : mutedText
                        }`}
                      >
                        <LineChartIcon className="w-3.5 h-3.5" />
                        เส้น
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartKind("bar")}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                          chartKind === "bar"
                            ? dark
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-white text-emerald-700 shadow-sm"
                            : mutedText
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        แท่ง
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!historyStats.valid) {
                          showToast("กรอกเงินเดือนเริ่มต้นก่อนคัดลอก");
                          return;
                        }
                        const lines = [
                          `สรุปเงินเดือน (${histYears} ปี): ${formatMoney(historyStats.start)} ฿ → ${formatMoney(historyStats.endSalary)} ฿ (${formatSignedPercent(historyStats.totalPct)})`,
                        ];
                        historyStats.points.slice(1).forEach((pt) => {
                          lines.push(
                            `${pt.label}: ${formatMoney(pt.salary)} ฿ (${formatSignedPercent(pt.pct ?? 0)})`
                          );
                        });
                        handleCopy(lines.join("\n"), "history", "คัดลอกสรุปแล้ว");
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border active:scale-95 transition ${
                        dark
                          ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {copiedKey === "history" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      คัดลอกสรุป
                    </button>
                  </div>
                </div>

                {!historyStats.valid ? (
                  <div className="h-64 flex items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-300 px-4 text-center">
                    กรุณากรอกเงินเดือนเริ่มต้นปีแรกให้มากกว่า 0 บาทเพื่อคำนวณและวาดกราฟ
                  </div>
                ) : (
                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartKind === "area" ? (
                        <AreaChart
                          data={historyStats.points}
                          margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="neonEmerald" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="4 4" stroke={gridColor} vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: tickColor, fontSize: 12, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            domain={["auto", "auto"]}
                            tick={{ fill: tickColor, fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            width={72}
                            tickFormatter={(v) => `${Number(v).toLocaleString("th-TH")}`}
                          />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || !payload.length) return null;
                              const pt = payload[0].payload as HistoryPoint;
                              return (
                                <div
                                  className={`rounded-xl border px-3 py-2 text-xs shadow-xl backdrop-blur-md ${
                                    dark
                                      ? "bg-slate-900/95 border-emerald-500/30 text-slate-100"
                                      : "bg-white/95 border-slate-200 text-slate-900"
                                  }`}
                                >
                                  <p className="font-bold text-emerald-400">{pt.label}</p>
                                  <p className="font-semibold mt-0.5 tabular-nums">
                                    {formatMoney(pt.salary)} ฿/เดือน
                                  </p>
                                  {pt.pct !== null && (
                                    <p className={`tabular-nums mt-0.5 ${mutedText}`}>
                                      ปรับ {formatSignedPercent(pt.pct)} ({formatSignedMoney(pt.diff)})
                                    </p>
                                  )}
                                </div>
                              );
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="salary"
                            stroke="#10b981"
                            strokeWidth={3}
                            fillOpacity={1}
                            fill="url(#neonEmerald)"
                            activeDot={{ r: 7, fill: "#34d399", stroke: dark ? "#05080f" : "#fff", strokeWidth: 2 }}
                          />
                        </AreaChart>
                      ) : (
                        <BarChart
                          data={historyStats.points}
                          margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="neonBar" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#10b981" stopOpacity={0.95} />
                              <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.75} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="4 4" stroke={gridColor} vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: tickColor, fontSize: 12, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            domain={["auto", "auto"]}
                            tick={{ fill: tickColor, fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            width={72}
                            tickFormatter={(v) => `${Number(v).toLocaleString("th-TH")}`}
                          />
                          <Tooltip
                            cursor={{ fill: dark ? "rgba(16,185,129,0.08)" : "rgba(16,185,129,0.06)" }}
                            content={({ active, payload }) => {
                              if (!active || !payload || !payload.length) return null;
                              const pt = payload[0].payload as HistoryPoint;
                              return (
                                <div
                                  className={`rounded-xl border px-3 py-2 text-xs shadow-xl backdrop-blur-md ${
                                    dark
                                      ? "bg-slate-900/95 border-emerald-500/30 text-slate-100"
                                      : "bg-white/95 border-slate-200 text-slate-900"
                                  }`}
                                >
                                  <p className="font-bold text-emerald-400">{pt.label}</p>
                                  <p className="font-semibold mt-0.5 tabular-nums">
                                    {formatMoney(pt.salary)} ฿/เดือน
                                  </p>
                                  {pt.pct !== null && (
                                    <p className={`tabular-nums mt-0.5 ${mutedText}`}>
                                      ปรับ {formatSignedPercent(pt.pct)} ({formatSignedMoney(pt.diff)})
                                    </p>
                                  )}
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="salary" fill="url(#neonBar)" radius={[10, 10, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={handleReset}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold transition hover:text-emerald-400 ${mutedText}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              รีเซ็ตค่าตัวอย่าง
            </button>
          </div>
        </div>
      </main>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full text-xs font-semibold shadow-2xl border backdrop-blur-md ${
            dark
              ? "bg-slate-900/95 border-emerald-500/40 text-emerald-200"
              : "bg-slate-900 border-slate-700 text-white"
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}