// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updatePlanStrategyChoices, wireGlobalInputs } from '../../app/src/ui-binding.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('optimizer strategy choices', () => {
  it.each(['aggressive', 'green', 'winter', 'self_sufficiency'])('marks %s as selected', (strategy) => {
    const choices = document.createElement('div');
    choices.innerHTML = `
      <button data-plan-strategy-choice="aggressive" aria-pressed="false"></button>
      <button data-plan-strategy-choice="green" aria-pressed="false"></button>
      <button data-plan-strategy-choice="winter" aria-pressed="false"></button>
      <button data-plan-strategy-choice="self_sufficiency" aria-pressed="false"></button>
    `;

    updatePlanStrategyChoices({ planStrategyChoices: choices }, strategy);

    for (const choice of choices.querySelectorAll('[data-plan-strategy-choice]')) {
      expect(choice.getAttribute('aria-pressed')).toBe(String(choice.dataset.planStrategyChoice === strategy));
    }
  });

  it('selects Trade for an unsupported strategy value', () => {
    const choices = document.createElement('div');
    choices.innerHTML = '<button data-plan-strategy-choice="aggressive"></button><button data-plan-strategy-choice="green"></button><button data-plan-strategy-choice="winter"></button><button data-plan-strategy-choice="self_sufficiency"></button>';

    updatePlanStrategyChoices({ planStrategyChoices: choices }, 'unknown');

    expect(choices.querySelector('[data-plan-strategy-choice="aggressive"]').getAttribute('aria-pressed')).toBe('true');
    expect(choices.querySelector('[data-plan-strategy-choice="green"]').getAttribute('aria-pressed')).toBe('false');
    expect(choices.querySelector('[data-plan-strategy-choice="winter"]').getAttribute('aria-pressed')).toBe('false');
    expect(choices.querySelector('[data-plan-strategy-choice="self_sufficiency"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('updates and saves the strategy when a card is clicked', () => {
    const strategy = document.createElement('select');
    strategy.dataset.settingsInput = '';
    strategy.innerHTML = '<option value="aggressive">Trade</option><option value="green">Green</option><option value="winter">Winter mode</option><option value="self_sufficiency">Self-Sufficiency</option>';
    strategy.value = 'aggressive';

    const choices = document.createElement('div');
    choices.innerHTML = `
      <button type="button" data-plan-strategy-choice="aggressive" aria-pressed="true">Trade</button>
      <button type="button" data-plan-strategy-choice="green" aria-pressed="false">Green</button>
      <button type="button" data-plan-strategy-choice="winter" aria-pressed="false">Winter mode</button>
      <button type="button" data-plan-strategy-choice="self_sufficiency" aria-pressed="false">Self-Sufficiency</button>
    `;
    document.body.append(strategy, choices);
    const onInput = vi.fn();

    wireGlobalInputs({ strategy, planStrategyChoices: choices }, { onInput, updateTerminalCustomUI: () => {} });
    choices.querySelector('[data-plan-strategy-choice="green"]').click();

    expect(strategy.value).toBe('green');
    expect(choices.querySelector('[data-plan-strategy-choice="green"]').getAttribute('aria-pressed')).toBe('true');
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('can select Self-Sufficiency from its card', () => {
    const strategy = document.createElement('select');
    strategy.dataset.settingsInput = '';
    strategy.innerHTML = '<option value="aggressive">Trade</option><option value="self_sufficiency">Self-Sufficiency</option>';
    strategy.value = 'aggressive';
    const choices = document.createElement('div');
    choices.innerHTML = '<button data-plan-strategy-choice="aggressive" aria-pressed="true">Trade</button><button data-plan-strategy-choice="self_sufficiency" aria-pressed="false">Self-Sufficiency</button>';
    document.body.append(strategy, choices);
    const onInput = vi.fn();
    wireGlobalInputs({ strategy, planStrategyChoices: choices }, { onInput, updateTerminalCustomUI: () => {} });

    choices.querySelector('[data-plan-strategy-choice="self_sufficiency"]').click();

    expect(strategy.value).toBe('self_sufficiency');
    expect(choices.querySelector('[data-plan-strategy-choice="self_sufficiency"]').getAttribute('aria-pressed')).toBe('true');
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('requires confirmation before changing strategy and leaves it unchanged on cancel', () => {
    const strategy = document.createElement('select');
    strategy.dataset.settingsInput = '';
    strategy.innerHTML = '<option value="aggressive">Trade</option><option value="green">Green</option>';
    strategy.value = 'aggressive';
    const choices = document.createElement('div');
    choices.innerHTML = `
      <button type="button" data-plan-strategy-choice="aggressive" aria-pressed="true"><span class="plan-strategy-mark" data-strategy="aggressive"><svg><path d="M0 0"></path></svg></span><span class="plan-strategy-name">Trade</span></button>
      <button type="button" data-plan-strategy-choice="green" aria-pressed="false"><span class="plan-strategy-mark" data-strategy="green"><svg><path d="M1 1"></path></svg></span><span class="plan-strategy-name">Green</span></button>
    `;
    const dialog = document.createElement('dialog');
    dialog.id = 'strategy-confirm-dialog';
    dialog.innerHTML = '<h2 id="strategy-confirm-title"></h2><div id="strategy-confirm-icon"></div><div id="strategy-confirm-name"></div><p id="strategy-confirm-description"></p><button id="strategy-confirm-ok">OK</button><button id="strategy-confirm-cancel">Cancel</button>';
    document.body.append(strategy, choices, dialog);
    const onInput = vi.fn();
    wireGlobalInputs({
      strategy,
      planStrategyChoices: choices,
      strategyConfirmDialog: dialog,
      strategyConfirmTitle: dialog.querySelector('#strategy-confirm-title'),
      strategyConfirmIcon: dialog.querySelector('#strategy-confirm-icon'),
      strategyConfirmName: dialog.querySelector('#strategy-confirm-name'),
      strategyConfirmDescription: dialog.querySelector('#strategy-confirm-description'),
      strategyConfirmOk: dialog.querySelector('#strategy-confirm-ok'),
      strategyConfirmCancel: dialog.querySelector('#strategy-confirm-cancel'),
    }, { onInput, updateTerminalCustomUI: () => {} });

    choices.querySelector('[data-plan-strategy-choice="green"]').click();

    expect(strategy.value).toBe('aggressive');
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('#strategy-confirm-name').textContent).toBe('Green');
    expect(dialog.querySelector('#strategy-confirm-icon svg path').getAttribute('d')).toBe('M1 1');
    expect(dialog.querySelector('#strategy-confirm-description').textContent).toContain('household demand first');
    expect(onInput).not.toHaveBeenCalled();

    dialog.querySelector('#strategy-confirm-cancel').click();
    expect(dialog.open).toBe(false);
    expect(strategy.value).toBe('aggressive');
    expect(onInput).not.toHaveBeenCalled();

    choices.querySelector('[data-plan-strategy-choice="green"]').click();
    dialog.querySelector('#strategy-confirm-ok').click();
    expect(dialog.open).toBe(false);
    expect(strategy.value).toBe('green');
    expect(choices.querySelector('[data-plan-strategy-choice="green"]').getAttribute('aria-pressed')).toBe('true');
    expect(onInput).toHaveBeenCalledTimes(1);
  });
});
