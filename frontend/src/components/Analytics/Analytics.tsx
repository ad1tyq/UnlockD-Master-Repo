import React, { useRef, useState } from "react";
import { formatMinor } from "../../lib/ledgerEngine";
import { parseCSV, parsePDFText } from "../../lib/statementParser";
import { autoCategorize, useAnalytics } from "../../hooks/useAnalytics";
import type { TxCategory } from "../../types/txmgmt";
import { CATEGORIES } from "../../types/txmgmt";
import "./Analytics.css";

// Dynamic CDN PDF.js Loader
const loadPdfJS = (): Promise<any> => {
  return new Promise((resolve, reject) => {
    if ((window as any).pdfjsLib) {
      resolve((window as any).pdfjsLib);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js";
    script.onload = () => {
      const pdfjs = (window as any).pdfjsLib;
      pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
      resolve(pdfjs);
    };
    script.onerror = (err) => reject(err);
    document.head.appendChild(script);
  });
};

const CATEGORY_COLORS: Record<TxCategory, string> = {
  groceries: "#3fa383", // Emerald
  dining: "#c6a15b", // Brass
  transport: "#5c8fc1", // Blue
  utilities: "#b06fb0", // Purple
  rent: "#c1573d", // Rust
  salary: "#3fa383", // Emerald
  shopping: "#d19a3d", // Amber
  entertainment: "#c084fc", // Light Purple
  health: "#14b8a6", // Teal
  transfer: "#6b7280", // Gray
  other: "#8c93a6", // Mist
};

export default function Analytics() {
  const {
    accounts,
    accountsById,
    transactions,
    stats,
    categoryData,
    trendData,
    recurringExpenses,
    // Filters
    filterAccountId,
    setFilterAccountId,
    filterDateFrom,
    setFilterDateFrom,
    filterDateTo,
    setFilterDateTo,
    // Preview
    previewTxs,
    setPreviewTxs,
    selectedPreviewIndices,
    addPreviewToLedger,
    toggleSelectAllPreview,
    toggleSelectPreview,
    updatePreviewRow,
  } = useAnalytics();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);

  // Active Tooltip States for Charts
  const [hoverCategory, setHoverCategory] = useState<any | null>(null);
  const [hoverTrendPoint, setHoverTrendPoint] = useState<any | null>(null);
  const [trendMousePos, setTrendMousePos] = useState<{ x: number; y: number } | null>(null);

  // File Upload Handlers
  const handleFile = (file: File) => {
    if (!file) return;
    setLoading(true);

    const isPDF = file.type === "application/pdf" || file.name.endsWith(".pdf");
    const isCSV = file.type === "text/csv" || file.name.endsWith(".csv");

    const reader = new FileReader();

    if (isPDF) {
      reader.onload = async (e) => {
        const buffer = e.target?.result as ArrayBuffer;
        if (!buffer) {
          setLoading(false);
          return;
        }
        try {
          const pdfjs = await loadPdfJS();
          const loadingTask = pdfjs.getDocument({ data: buffer });
          const pdf = await loadingTask.promise;
          let text = "";
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const strings = content.items.map((item: any) => item.str);
            text += strings.join("\n") + "\n";
          }

          const parsed = parsePDFText(text);
          if (parsed.length === 0) {
            alert("No text transactions could be parsed from this PDF statement. Make sure it is not a scanned image PDF.");
          } else {
            setPreviewTxs(
              parsed.map((row) => ({
                accountId: accounts[0]?.id || "acct-checking",
                merchant: row.merchant,
                description: row.description,
                category: autoCategorize(row.merchant),
                amountMinor: row.amountMinor,
                currency: "USD",
                date: row.date,
              }))
            );
          }
        } catch (err) {
          console.error("PDF extraction error:", err);
          alert("Error parsing PDF statement. Make sure the file is not corrupted.");
        } finally {
          setLoading(false);
        }
      };
      reader.readAsArrayBuffer(file);
    } else if (isCSV) {
      reader.onload = (e) => {
        const text = e.target?.result as string;
        if (!text) {
          setLoading(false);
          return;
        }
        try {
          const parsed = parseCSV(text);
          if (parsed.length === 0) {
            alert("No rows could be parsed. Check headers for 'date', 'merchant'/'description', and 'amount'.");
          } else {
            setPreviewTxs(
              parsed.map((row) => ({
                accountId: accounts[0]?.id || "acct-checking",
                merchant: row.merchant,
                description: row.description,
                category: autoCategorize(row.merchant),
                amountMinor: row.amountMinor,
                currency: "USD",
                date: row.date,
              }))
            );
          }
        } catch (err) {
          console.error("CSV Parse error:", err);
          alert("Error parsing CSV statement.");
        } finally {
          setLoading(false);
        }
      };
      reader.readAsText(file);
    } else {
      alert("Unsupported file type. Please upload a CSV or PDF file.");
      setLoading(false);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const onFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  // Rendering Interactive Donut Chart Slices
  const donutElements = React.useMemo(() => {
    const total = categoryData.reduce((sum, item) => sum + item.amountMinor, 0);
    if (total === 0) return null;

    let cumulativePct = 0;
    const r = 50;
    const circ = 2 * Math.PI * r; // ~314.16

    return categoryData.map((item) => {
      const pct = (item.amountMinor / total) * 100;
      const strokeDasharray = `${(pct * circ) / 100} ${circ}`;
      const strokeDashoffset = `-${(cumulativePct * circ) / 100}`;
      cumulativePct += pct;

      const color = CATEGORY_COLORS[item.category] || "#8c93a6";

      return (
        <circle
          key={item.category}
          cx="100"
          cy="100"
          r={r}
          fill="transparent"
          stroke={color}
          strokeWidth="14"
          strokeDasharray={strokeDasharray}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 100 100)"
          className="donut-slice"
          style={{ transition: "stroke-width 0.2s", cursor: "pointer" }}
          onMouseEnter={(e) => {
            setHoverCategory({
              category: item.category,
              amountMinor: item.amountMinor,
              percentage: pct,
              color,
              x: e.clientX - e.currentTarget.getBoundingClientRect().left + 40,
              y: e.clientY - e.currentTarget.getBoundingClientRect().top - 20,
            });
          }}
          onMouseMove={(e) => {
            setHoverCategory((prev: any) =>
              prev
                ? {
                    ...prev,
                    x: e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left + 15,
                    y: e.clientY - e.currentTarget.parentElement!.getBoundingClientRect().top - 45,
                  }
                : null
            );
          }}
          onMouseLeave={() => setHoverCategory(null)}
        />
      );
    });
  }, [categoryData]);

  // SVG Area / Line Chart configuration
  const lineChartPath = React.useMemo(() => {
    if (trendData.length < 2) return null;

    const w = 480;
    const h = 220;
    const paddingLeft = 60;
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 40;

    const graphWidth = w - paddingLeft - paddingRight;
    const graphHeight = h - paddingTop - paddingBottom;

    // Find min/max values
    const maxVal = Math.max(...trendData.map((d) => d.cumulativeExpense), 1000);
    const minVal = 0;

    const points = trendData.map((d, idx) => {
      const x = paddingLeft + (idx / (trendData.length - 1)) * graphWidth;
      const y = paddingTop + graphHeight - ((d.cumulativeExpense - minVal) / (maxVal - minVal)) * graphHeight;
      return { x, y, data: d };
    });

    const linePath = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${h - paddingBottom} L ${points[0].x} ${h - paddingBottom} Z`;

    return {
      linePath,
      areaPath,
      points,
      w,
      h,
      paddingLeft,
      paddingRight,
      paddingTop,
      paddingBottom,
      graphWidth,
      graphHeight,
      maxVal,
      minVal,
    };
  }, [trendData]);

  const handleTrendMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!lineChartPath || lineChartPath.points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    // Find nearest point along the X axis
    let nearest = lineChartPath.points[0];
    let minDist = Math.abs(nearest.x - mouseX);

    for (const p of lineChartPath.points) {
      const dist = Math.abs(p.x - mouseX);
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    }

    setHoverTrendPoint(nearest.data);
    setTrendMousePos({ x: nearest.x, y: nearest.y });
  };

  return (
    <div className="analytics">
      {/* Letterhead */}
      <header className="analytics__letterhead">
        <div className="analytics__mark">
          <div className="analytics__mark-glyph">A</div>
          <div>
            <h1 className="analytics__wordmark">UnlockD Analytics</h1>
            <p className="analytics__tagline">Statement Import & Visualizations</p>
          </div>
        </div>

        {/* Filters */}
        <div className="analytics__filters">
          <select
            className="analytics__select"
            value={filterAccountId}
            onChange={(e) => setFilterAccountId(e.target.value)}
          >
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="analytics__input-date"
            placeholder="From Date"
            value={filterDateFrom}
            onChange={(e) => setFilterDateFrom(e.target.value)}
          />
          <input
            type="date"
            className="analytics__input-date"
            placeholder="To Date"
            value={filterDateTo}
            onChange={(e) => setFilterDateTo(e.target.value)}
          />
        </div>
      </header>

      {/* Main KPI Stat Cards */}
      <section className="analytics-stats">
        <div className="stat-card">
          <span className="stat-card__label">Total Income</span>
          <span className="stat-card__value stat-card__value--income">
            {formatMinor(stats.totalIncome, "USD")}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Total Expenses</span>
          <span className="stat-card__value stat-card__value--expense">
            {formatMinor(stats.totalExpense, "USD")}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Net Savings</span>
          <span className={`stat-card__value ${stats.netSavings >= 0 ? "stat-card__value--income" : "stat-card__value--expense"}`}>
            {formatMinor(stats.netSavings, "USD")}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Savings Rate</span>
          <span className="stat-card__value">
            {stats.savingsRate.toFixed(1)}%
          </span>
        </div>
      </section>

      {/* Statement Upload Zone */}
      <section>
        <input
          type="file"
          id="statement-file-input"
          ref={fileInputRef}
          style={{ display: "none" }}
          accept=".csv,.pdf"
          onChange={onFileSelect}
        />
        <div
          className="upload-zone"
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          style={isDragging ? { borderColor: "#c6a15b", background: "rgba(198, 161, 91, 0.05)" } : {}}
        >
          <div className="upload-zone__icon">📥</div>
          <h2 className="upload-zone__title">
            {loading ? "Parsing Statement..." : "Import Statement (CSV / PDF)"}
          </h2>
          <p className="upload-zone__desc">
            Drag & drop your bank CSV or text-based PDF statement here, or click to browse.
          </p>
        </div>
      </section>

      {/* Upload Preview Table */}
      {previewTxs.length > 0 && (
        <section className="panel preview-panel">
          <div className="preview-header">
            <h3 className="preview-title">Preview Transactions ({previewTxs.length})</h3>
            <div className="preview-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setPreviewTxs([])}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={addPreviewToLedger}
              >
                Import Selected
              </button>
            </div>
          </div>

          <div className="table-wrapper">
            <table className="preview-table">
              <thead>
                <tr>
                  <th style={{ width: 40, textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={previewTxs.length > 0 && previewTxs.every((_, i) => selectedPreviewIndices[i])}
                      onChange={toggleSelectAllPreview}
                    />
                  </th>
                  <th>Date</th>
                  <th>Merchant</th>
                  <th>Account</th>
                  <th>Category</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {previewTxs.map((tx, idx) => (
                  <tr key={idx}>
                    <td style={{ textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={!!selectedPreviewIndices[idx]}
                        onChange={() => toggleSelectPreview(idx)}
                      />
                    </td>
                    <td>
                      <input
                        type="date"
                        className="preview-table__input"
                        value={tx.date}
                        onChange={(e) => updatePreviewRow(idx, { date: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="preview-table__input"
                        value={tx.merchant}
                        onChange={(e) => updatePreviewRow(idx, { merchant: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className="preview-table__select"
                        value={tx.accountId}
                        onChange={(e) => updatePreviewRow(idx, { accountId: e.target.value })}
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="preview-table__select"
                        value={tx.category}
                        onChange={(e) => updatePreviewRow(idx, { category: e.target.value as TxCategory })}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <input
                        type="text"
                        className="preview-table__input"
                        style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}
                        value={(tx.amountMinor / 100).toFixed(2)}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (!isNaN(val)) {
                            updatePreviewRow(idx, { amountMinor: Math.round(val * 100) });
                          }
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Visualizations & Recurring list */}
      <section className="analytics-layout">
        {/* Category Breakdown Donut */}
        <div className="panel">
          <h3 className="panel__title">Spending by Category</h3>
          <div className="chart-container">
            {categoryData.length === 0 ? (
              <p style={{ color: "var(--mist)" }}>No expense data to display.</p>
            ) : (
              <>
                <svg width="200" height="200" viewBox="0 0 200 200">
                  {donutElements}
                  {/* Central Text */}
                  <circle cx="100" cy="100" r="40" fill="var(--panel)" />
                  <text
                    x="100"
                    y="95"
                    textAnchor="middle"
                    fill="var(--mist)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    letterSpacing="0.1em"
                  >
                    TOTAL
                  </text>
                  <text
                    x="100"
                    y="115"
                    textAnchor="middle"
                    fill="var(--brass-bright)"
                    fontSize="15"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    ${(categoryData.reduce((sum, item) => sum + item.amountMinor, 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </text>
                </svg>

                {hoverCategory && (
                  <div
                    className="chart-tooltip"
                    style={{ left: hoverCategory.x, top: hoverCategory.y }}
                  >
                    <div style={{ fontWeight: 600, textTransform: "capitalize", color: hoverCategory.color }}>
                      {hoverCategory.category}
                    </div>
                    <div>{formatMinor(hoverCategory.amountMinor, "USD")}</div>
                    <div style={{ color: "var(--mist)" }}>{hoverCategory.percentage.toFixed(1)}%</div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="donut-legend">
            {categoryData.map((item) => (
              <div className="legend-item" key={item.category}>
                <div
                  className="legend-item__color"
                  style={{ background: CATEGORY_COLORS[item.category] || "#8c93a6" }}
                />
                <span className="legend-item__label">{item.category}</span>
                <span className="legend-item__value">
                  {formatMinor(item.amountMinor, "USD")}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Spend Trend Cumulative Area/Line Chart */}
        <div className="panel">
          <h3 className="panel__title">Spending Trend Over Time</h3>
          <div className="chart-container">
            {!lineChartPath ? (
              <p style={{ color: "var(--mist)" }}>No historical trend data to display.</p>
            ) : (
              <>
                <svg
                  width="100%"
                  height="220"
                  viewBox={`0 0 ${lineChartPath.w} ${lineChartPath.h}`}
                  onMouseMove={handleTrendMouseMove}
                  onMouseLeave={() => {
                    setHoverTrendPoint(null);
                    setTrendMousePos(null);
                  }}
                >
                  <defs>
                    <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--brass)" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="var(--brass)" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Grid Lines */}
                  <line
                    x1={lineChartPath.paddingLeft}
                    y1={lineChartPath.paddingTop}
                    x2={lineChartPath.w - lineChartPath.paddingRight}
                    y2={lineChartPath.paddingTop}
                    stroke="var(--hairline)"
                    strokeWidth="0.5"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1={lineChartPath.paddingLeft}
                    y1={lineChartPath.paddingTop + lineChartPath.graphHeight / 2}
                    x2={lineChartPath.w - lineChartPath.paddingRight}
                    y2={lineChartPath.paddingTop + lineChartPath.graphHeight / 2}
                    stroke="var(--hairline)"
                    strokeWidth="0.5"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1={lineChartPath.paddingLeft}
                    y1={lineChartPath.h - lineChartPath.paddingBottom}
                    x2={lineChartPath.w - lineChartPath.paddingRight}
                    y2={lineChartPath.h - lineChartPath.paddingBottom}
                    stroke="var(--hairline)"
                    strokeWidth="1"
                  />

                  {/* Y Axis Labels */}
                  <text
                    x={lineChartPath.paddingLeft - 8}
                    y={lineChartPath.paddingTop + 4}
                    textAnchor="end"
                    fill="var(--mist)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    ${Math.round(lineChartPath.maxVal / 100).toLocaleString()}
                  </text>
                  <text
                    x={lineChartPath.paddingLeft - 8}
                    y={lineChartPath.paddingTop + lineChartPath.graphHeight / 2 + 4}
                    textAnchor="end"
                    fill="var(--mist)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    ${Math.round(lineChartPath.maxVal / 200).toLocaleString()}
                  </text>
                  <text
                    x={lineChartPath.paddingLeft - 8}
                    y={lineChartPath.h - lineChartPath.paddingBottom + 4}
                    textAnchor="end"
                    fill="var(--mist)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    $0
                  </text>

                  {/* Area Fill */}
                  <path d={lineChartPath.areaPath} fill="url(#spendGrad)" />

                  {/* Stroke Line */}
                  <path
                    d={lineChartPath.linePath}
                    fill="none"
                    stroke="var(--brass)"
                    strokeWidth="2"
                  />

                  {/* X Axis Labels (Start, Mid, End) */}
                  {trendData.length > 0 && (
                    <>
                      <text
                        x={lineChartPath.paddingLeft}
                        y={lineChartPath.h - 15}
                        fill="var(--mist)"
                        fontSize="9"
                        fontFamily="var(--font-mono)"
                      >
                        {trendData[0].date.slice(5)}
                      </text>
                      <text
                        x={lineChartPath.paddingLeft + lineChartPath.graphWidth / 2}
                        y={lineChartPath.h - 15}
                        textAnchor="middle"
                        fill="var(--mist)"
                        fontSize="9"
                        fontFamily="var(--font-mono)"
                      >
                        {trendData[Math.floor(trendData.length / 2)].date.slice(5)}
                      </text>
                      <text
                        x={lineChartPath.w - lineChartPath.paddingRight}
                        y={lineChartPath.h - 15}
                        textAnchor="end"
                        fill="var(--mist)"
                        fontSize="9"
                        fontFamily="var(--font-mono)"
                      >
                        {trendData[trendData.length - 1].date.slice(5)}
                      </text>
                    </>
                  )}

                  {/* Interactive tooltip marker */}
                  {trendMousePos && (
                    <>
                      <line
                        x1={trendMousePos.x}
                        y1={lineChartPath.paddingTop}
                        x2={trendMousePos.x}
                        y2={lineChartPath.h - lineChartPath.paddingBottom}
                        stroke="var(--brass)"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle
                        cx={trendMousePos.x}
                        cy={trendMousePos.y}
                        r="5"
                        fill="var(--brass-bright)"
                        stroke="var(--ink)"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </svg>

                {hoverTrendPoint && trendMousePos && (
                  <div
                    className="chart-tooltip"
                    style={{ left: trendMousePos.x - 20, top: trendMousePos.y - 70 }}
                  >
                    <div style={{ fontWeight: 600 }}>{hoverTrendPoint.date}</div>
                    <div style={{ color: "var(--brass-bright)" }}>
                      Cum: {formatMinor(hoverTrendPoint.cumulativeExpense, "USD")}
                    </div>
                    <div style={{ color: "var(--mist)" }}>
                      Daily: {formatMinor(hoverTrendPoint.expense, "USD")}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Recurring Expense Detection */}
      <section className="panel">
        <h3 className="panel__title">Identified Recurring Expenses & Subscriptions</h3>
        {recurringExpenses.length === 0 ? (
          <p style={{ color: "var(--mist)", padding: "12px 0" }}>
            No recurring subscription pattern detected yet. Make sure you have periodic transactions loaded.
          </p>
        ) : (
          <ul className="recurring-list">
            {recurringExpenses.map((sub, idx) => (
              <li className="recurring-item" key={idx}>
                <div className="recurring-item__left">
                  <div className="recurring-item__badge">
                    {sub.merchant.charAt(0).toUpperCase()}
                  </div>
                  <div className="recurring-item__info">
                    <span className="recurring-item__merchant">{sub.merchant}</span>
                    <span className="recurring-item__meta">
                      Last paid: {sub.lastDate} &bull; Est. Next: {sub.nextEstimatedDate} &bull; Seen {sub.occurrences}x
                    </span>
                  </div>
                </div>
                <div className="recurring-item__right">
                  <div className="recurring-item__amount">
                    {formatMinor(sub.amountMinor, "USD")}
                  </div>
                  <div className="recurring-item__frequency">{sub.frequency}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
