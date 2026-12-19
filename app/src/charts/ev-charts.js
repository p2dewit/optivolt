import {
  createTooltipHandler, getChartAnimations,
  ttHeader, ttRow, ttSection, ttDivider, ttPrices,
} from '../chart-tooltip.js?v=20261218-header-nl-copy-v2';
import { SOLUTION_COLORS, dim } from './colors.js';
import { buildTimeAxisFromTimestamps, dsBar, getBaseOptions, getChartTheme, makeEnergyPriceOverlay, renderChart } from './core.js?v=20261219-soc-price-lines-mobile-v1';
import { makeEvArrivalPlugin, makeEvAwayBandPlugin, makeEvDeparturePlugin, makeEvTargetPlugin } from './ev-annotations.js';
import { evCurrentPerPhase } from '../ev-current.js';
import { getUiLocale, t } from '../i18n.js?v=20261218-header-nl-copy-v2';

const fmtOneDecimal = value => new Intl.NumberFormat(getUiLocale(), {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
}).format(value);

export function drawEvPowerChart(canvas, rows, _stepSize_m = 15, evSettings = {}, pricesKnownUntilMs = null) {
  const timestampsMs = rows.map(r => r.timestampMs);
  const axis = buildTimeAxisFromTimestamps(timestampsMs);
  const priceForecastBoundaryIdx = pricesKnownUntilMs != null
    ? timestampsMs.findIndex(ms => ms >= pricesKnownUntilMs)
    : -1;

  const theme = getChartTheme();

  const toSourceAmps = (r, key) => {
    const total_W = (r.g2ev || 0) + (r.pv2ev || 0) + (r.b2ev || 0);
    const ev_A = evCurrentPerPhase(r.ev_charge_A) ?? 0;
    return total_W > 0 ? ev_A * (r[key] || 0) / total_W : 0;
  };

  const datasets = [
    dsBar("Grid", rows.map(r => toSourceAmps(r, "g2ev")), SOLUTION_COLORS.g2ev, "ev"),
    dsBar("Solar", rows.map(r => toSourceAmps(r, "pv2ev")), SOLUTION_COLORS.pv2ev, "ev"),
    dsBar("Battery", rows.map(r => toSourceAmps(r, "b2ev")), SOLUTION_COLORS.b2ev, "ev"),
    {
      label: "Price",
      data: rows.map(r => r.ic ?? 0),
      type: "line",
      yAxisID: "y2",
      borderColor: "rgba(251, 191, 36, 0.5)",
      backgroundColor: "transparent",
      borderWidth: 1.5,
      stepped: true,
      ...(priceForecastBoundaryIdx >= 0 ? {
        segment: {
          borderDash: ctx => (ctx.p0DataIndex >= priceForecastBoundaryIdx ? [4, 3] : undefined),
        },
      } : {}),
      pointRadius: 0,
      order: 0,
    },
  ];

  const evTooltip = createTooltipHandler({
    renderContent: (idx, tooltip) => {
      const time = tooltip.title?.[0] ?? "";
      const row = rows[idx];
      const sources = [
        { key: "g2ev", color: SOLUTION_COLORS.g2ev, label: "Grid" },
        { key: "pv2ev", color: SOLUTION_COLORS.pv2ev, label: "Solar" },
        { key: "b2ev", color: SOLUTION_COLORS.b2ev, label: "Battery" },
      ].filter(s => toSourceAmps(row, s.key) > 0);

      let html = ttHeader(time);
      if (sources.length) {
        html += ttSection(`${t('Charging')} — ${fmtOneDecimal(evCurrentPerPhase(row.ev_charge_A) ?? 0)} A ${t('per phase')}`);
        for (const s of sources) {
          html += ttRow(s.color, t(s.label), `${fmtOneDecimal(toSourceAmps(row, s.key))} A`);
        }
      }
      html += ttDivider();
      html += ttPrices(`${fmtOneDecimal(row.ic ?? 0)}¢`);
      return html;
    },
  });

  const options = getBaseOptions({ ...axis, yTitle: "A", stacked: true }, {
    ...getChartAnimations('bar', rows.length),
    plugins: {
      tooltip: {
        mode: "index",
        intersect: false,
        enabled: false,
        external: evTooltip,
        callbacks: { title: axis.tooltipTitleCb },
      },
    },
  });
  options.scales.y2 = {
    type: "linear",
    position: "right",
    beginAtZero: false,
    ticks: {
      color: "rgba(251, 191, 36, 0.65)",
      font: { size: 10 },
      callback: (v) => `${v.toFixed(0)}¢`,
      maxTicksLimit: 4,
    },
    grid: { drawOnChartArea: false, color: theme.gridColor },
    title: { display: false },
  };

  const eventPlugins = [
    makeEvAwayBandPlugin(rows, evSettings?.trips),
    makeEvArrivalPlugin(rows, evSettings?.arrivals),
    makeEvDeparturePlugin(rows, evSettings?.departures),
  ].filter(Boolean);

  renderChart(canvas, {
    type: "bar",
    data: { labels: axis.labels, datasets },
    options,
    plugins: eventPlugins,
  });
}

export function drawEvSocChartTab(canvas, rows, evSettings = {}) {
  const timestampsMs = rows.map(r => r.timestampMs);
  const axis = buildTimeAxisFromTimestamps(timestampsMs);
  const priceOverlay = evSettings?.includeEnergyPrices
    ? makeEnergyPriceOverlay(rows, evSettings?.pricesKnownUntilMs)
    : { datasets: [], plugins: [] };
  const theme = getChartTheme();
  const currentEvSoc = Number(evSettings?.currentSocPercent);
  const hasCurrentEvSoc = Number.isFinite(currentEvSoc) && currentEvSoc >= 0 && currentEvSoc <= 100;
  const hasEvModel = rows.some(r => r.ev_soc_start_percent != null || (r.ev_soc_percent ?? 0) > 0);
  const evSocData = rows.map((row, index) => {
    if (index === 0 && hasCurrentEvSoc) return currentEvSoc;
    if (row.ev_soc_start_percent != null) return row.ev_soc_start_percent;
    if (hasEvModel) return row.ev_soc_percent ?? 0;
    return hasCurrentEvSoc ? currentEvSoc : row.ev_soc_percent ?? 0;
  });

  const plugins = [
    makeEvAwayBandPlugin(rows, evSettings?.trips),
    makeEvArrivalPlugin(rows, evSettings?.arrivals),
    makeEvDeparturePlugin(rows, evSettings?.departures),
    makeEvTargetPlugin(rows),
  ].filter(Boolean);

  renderChart(canvas, {
    type: "line",
    data: {
      labels: axis.labels,
      datasets: [
        {
          label: "EV SoC (%)",
          data: evSocData,
          borderColor: SOLUTION_COLORS.ev_charge,
          backgroundColor: SOLUTION_COLORS.ev_charge,
          borderWidth: 2,
          tension: 0.2,
          pointRadius: 0,
          hoverBorderColor: dim(SOLUTION_COLORS.ev_charge),
          clip: false,
          order: 2,
        },
        ...priceOverlay.datasets,
      ],
    },
    options: getBaseOptions({ ...axis, yTitle: "%" }, {
      ...getChartAnimations('line', rows.length),
      plugins: {
        legend: { display: Boolean(evSettings?.includeEnergyPrices) },
        tooltip: {
          mode: "index",
          intersect: false,
          enabled: false,
          external: createTooltipHandler({
            renderContent: (_idx, tooltip) => {
              const time = tooltip.title?.[0] ?? "";
              let html = ttHeader(time);
              for (const point of (tooltip.dataPoints ?? [])) {
                if (point.raw == null) continue;
                const isPrice = point.dataset.yAxisID === "y2";
                const value = isPrice ? `${fmtOneDecimal(point.raw)} c€/kWh` : `${Math.round(point.raw)}%`;
                html += ttRow(point.dataset.borderColor, t(point.dataset.label), value);
              }
              return html;
            },
          }),
          callbacks: { title: axis.tooltipTitleCb },
        },
      },
      layout: { padding: { bottom: 0 } },
      scales: {
        y: { min: 0, max: 100 },
        ...(evSettings?.includeEnergyPrices ? {
          y2: {
            type: "linear",
            position: "right",
            beginAtZero: false,
            ticks: { color: theme.axisTickColor, callback: value => `${fmtOneDecimal(value)} c`, maxTicksLimit: 5 },
            grid: { drawOnChartArea: false },
            title: { display: true, text: "c€/kWh", color: theme.axisTickColor },
          },
        } : {}),
      },
    }),
    plugins: [...plugins, ...priceOverlay.plugins],
  });
}
