// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { getUiLanguage, getUiLocale, initI18n, t } from '../../app/src/i18n.js?v=20261218-header-nl-copy-v2';
import { initI18n as initChartI18n, t as chartT } from '../../app/src/i18n.js?v=20261219-soc-chart-popup-v1';
import { mountForecastAccuracyTooltip } from '../../app/src/forecast-accuracy-tooltip.js?v=20261218-header-nl-copy-v2';
import { renderGuardBlockPreview } from '../../app/src/live-block-guard-tooltip.js?v=20261218-header-nl-copy-v2';
import { updateMonthlyBatteryCalibrationUI } from '../../app/src/state.js';

afterEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('OptiVolt interface language', () => {
  it('translates the Now marker through the chart language instance', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select>';
    initChartI18n();
    expect(chartT('Now')).toBe('Nu');
  });

  it('starts in English unless a language was saved', () => {
    document.body.innerHTML = '<label>Language<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select></label><p>Optimizer</p>';
    initI18n();
    expect(getUiLanguage()).toBe('en');
    expect(getUiLocale()).toBe('en-GB');
    expect(document.querySelector('p').textContent).toBe('Optimizer');
  });

  it('restores Dutch and translates strategy names and UI strings', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<label>Language<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select></label><p>Self-Sufficiency</p><p>Live block guard</p>';
    initI18n();
    expect(document.querySelector('#app-language').value).toBe('nl');
    expect(getUiLocale()).toBe('nl-NL');
    expect([...document.querySelectorAll('p')].map(node => node.textContent)).toEqual(['Nul op de meter', 'Live blokbewaking']);
  });

  it('switches language in the browser without translating user data', () => {
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><p>Recompute</p><input value="sensor.user_defined" />';
    initI18n();
    const selector = document.querySelector('#app-language');
    selector.value = 'nl';
    selector.dispatchEvent(new Event('change'));
    expect(document.querySelector('p').textContent).toBe('Herberekenen');
    expect(document.querySelector('input').value).toBe('sensor.user_defined');
    expect(localStorage.getItem('optivolt-language')).toBe('nl');
  });

  it('translates predictor controls when their cards are added after page startup', async () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><div id="predictors"></div>';
    initI18n();
    const card = document.createElement('div');
    card.innerHTML = '<label>Lookback (weeks)</label><select><option>Historical</option><option>Temperature</option></select><p>Which past days are averaged into the profile a forecast day uses.</p>';
    document.querySelector('#predictors').appendChild(card);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(card.textContent).toContain('Terugkijkperiode (weken)');
    expect(card.textContent).toContain('Historisch');
    expect(card.textContent).toContain('Temperatuur');
    expect(card.textContent).toContain('Bepaalt welke dagen uit de historie worden gemiddeld voor een voorspellingsdag.');
  });

  it('translates known runtime phrases and leaves unknown values unchanged', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select>';
    initI18n();
    expect(t('Winter mode')).toBe('Wintermodus');
    expect(t('Confirm strategy change')).toBe('Strategiewijziging bevestigen');
    expect(t('Green follows horizon-wide cost optimization with solar used for household demand first. It charges or uses stored energy when doing so lowers forecast costs. Battery export is allowed only when revenue clears the cheapest later replacement cost. Surplus solar may be exported only when that beats storing it for later. Both export decisions include battery losses, battery wear, and the configured profit margin. Otherwise, solar surplus is curtailed.'))
      .toContain('Groen optimaliseert de kosten over de hele ingestelde periode');
    expect(t('Plan updated and sent to Victron (11:27)')).toBe('Plan bijgewerkt en naar Victron gestuurd (11:27)');
    expect(t('Today (2026-12-17): actual through 15:41, planned after Now.')).toBe('Vandaag (2026-12-17): werkelijk tot 15:41, gepland na Nu.');
    expect(t('No planned power flows available for tomorrow (2026-12-18).')).toBe('Geen geplande energiestromen beschikbaar voor morgen (2026-12-18).');
    expect(t('Monitoring SoC; future charging block recognized')).toBe('SoC bewaken; toekomstig laadblok herkend');
    expect(t('Automatic adjustment blocked: plan not confirmed as sent to Victron')).toBe('Automatische aanpassing geblokkeerd: plan niet bevestigd als naar Victron verzonden');
    expect(t('Worst day error: —')).toBe('Max. error: —');
    expect(t('Search starts za 2 jan; target completion di 5 jan, 11:42.'))
      .toBe('Zoeken start za 2 jan; voltooiing uiterlijk di 5 jan, 11:42.');
    expect(t('Load forecast updated')).toBe('Belastingvoorspelling aangepast');
    expect(t('PV forecast skipped')).toBe('Zonne-energievoorspelling overgeslagen');
    expect(t('Validation complete — 21 combinations evaluated')).toBe('Validatie afgerond — 21 combinaties geëvalueerd');
    expect(t('Predictor updated: Heat Pump Energy / historical / 4w / week/weekend / mean'))
      .toBe('Voorspeller aangepast: Heat Pump Energy / historisch / 4w / week/weekend / gemiddelde');
    expect(t('Updated')).toBe('Aangepast');
    expect(t('Fetching HA data and running validation…')).toBe('HA-gegevens ophalen en validatie uitvoeren…');
    expect(t('Lookback (weeks)')).toBe('Terugkijkperiode (weken)');
    expect(t('A profile per weekday')).toBe('Een profiel per weekdag');
    expect(t('Temperature Bins')).toBe('Temperatuurklassen');
    expect(t('Automatic calibration is active: the battery has reached 100% and is in its configured hold period.'))
      .toBe('Automatische accukalibratie is actief: de accu heeft 100% bereikt en wordt volgens instelling op 100% gehouden.');
    expect(t('IMPORT COST')).toBe('IMPORT-KOSTEN');
    expect(t('BATTERY WEAR COST')).toBe('BATTERIJ-SLIJTAGE-KOSTEN');
    expect(t('sensor.my_custom_entity')).toBe('sensor.my_custom_entity');
  });

  it('uses Dutch for DA reliability and chart explanations', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><button id="da">DA</button>';
    initI18n();
    const tooltip = mountForecastAccuracyTooltip(document.querySelector('#da'));
    tooltip.update({
      scorePercent: 91,
      days: 30,
      slots: 2880,
      worstDailyWapePercent: 15.5,
      worstDailyDeliveryDay: '2026-12-10',
      windowDays: 30,
      twoDayAhead: { scorePercent: 84.2, days: 30, slots: 2880, worstDailyWapePercent: 19.3, worstDailyDeliveryDay: '2026-12-11' },
    });
    const text = document.querySelector('#forecast-accuracy-tooltip').textContent;
    expect(text).toContain('Betrouwbaarheid prijsvoorspelling — DA en 2DA');
    expect(text).toContain('DA-betrouwbaarheid: 91,0% over 30 volledige leveringsdagen (2880 kwartieren).');
    expect(text).toContain('grootste dagfout: 15,5% WAPE op');
    expect(text).not.toContain('across');
    expect(text).not.toContain('largest daily error');
  });

  it('renders the live block tooltip in Dutch, including its SVG legend', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><div id="guard"></div>';
    initI18n();
    const host = document.querySelector('#guard');
    renderGuardBlockPreview(host, {
      blockPreview: {
        recognized: true,
        isFuture: true,
        direction: 'charge',
        basis: 'soc-taper-region',
        taperThreshold_percent: 95,
        recognitionSoc_percent: 96,
        startIndex: 0,
        endIndex: 0,
        slots: [{ index: 0, startMs: 1797100000000, endMs: 1797100900000, chargePower_W: 2000, dischargePower_W: 0, active: true, inBlock: true }],
      },
    });
    expect(host.querySelector('strong').textContent).toBe('Toekomstig laadblok');
    expect(host.textContent).toContain('Alleen voorbeeld');
    expect(host.textContent).toContain('Blauw: laden · oranje: ontladen');
    expect(host.querySelector('svg').getAttribute('aria-label')).toContain('Gepland batterijvermogen');
  });

  it('uses explicit, sensible hyphenation for long Dutch cost labels', () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><p>IMPORT COST</p><p>BATTERY WEAR COST</p>';
    initI18n();
    expect([...document.querySelectorAll('p')].map(node => node.textContent)).toEqual([
      'IMPORT-KOSTEN',
      'BATTERIJ-SLIJTAGE-KOSTEN',
    ]);
  });

  it('shows the Dutch battery-calibration search date without a time', async () => {
    localStorage.setItem('optivolt-language', 'nl');
    document.body.innerHTML = '<select id="app-language"><option value="en">English</option><option value="nl">Nederlands</option></select><p id="status"></p><p id="plan"></p>';
    initI18n();
    const searchAtMs = Date.now() + 5 * 24 * 60 * 60 * 1000;
    const deadlineMs = searchAtMs + 3 * 60 * 60 * 1000;
    updateMonthlyBatteryCalibrationUI({
      monthlyBatteryCalibrationEnabled: { checked: true },
      monthlyBatteryCalibrationStatus: document.querySelector('#status'),
      monthlyCalibrationPlanRow: { classList: { toggle() {} } },
      monthlyCalibrationPlanStatus: document.querySelector('#plan'),
    }, { state: 'idle', searchAtMs, deadlineMs });
    await new Promise(resolve => setTimeout(resolve, 0));

    const planMessage = document.querySelector('#plan').textContent;
    expect(planMessage).toMatch(/^Zoeken start /);
    expect(planMessage).toContain('; voltooiing uiterlijk ');
    expect(planMessage).not.toMatch(/^Zoeken start .*, \d{2}:\d{2};/);
  });
});
