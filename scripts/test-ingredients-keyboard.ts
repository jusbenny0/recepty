import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IngredientsList } from '../src/components/recipe/IngredientsList';
import { handleIngredientCheckboxKeyDown, isNestedIngredientControl } from '../src/lib/ingredient-checkbox';

const html = renderToStaticMarkup(
  React.createElement(IngredientsList, { ingredients: [{ name: 'sůl', amount: '1', unit: 'lžička' }] }),
);
const checkbox = html.match(/<li[^>]*role="checkbox"[^>]*>/)?.[0];
assert.ok(checkbox, 'řádek suroviny je checkbox');
assert.match(checkbox, /tabindex="0"/, 'checkbox řádek musí být dosažitelný tabulátorem');

function keyboardEvent(key: string, target: object, repeat = false, currentTarget = target) {
  const state = { prevented: false, stopped: false, toggled: 0 };
  handleIngredientCheckboxKeyDown({
    key,
    repeat,
    target: target as EventTarget,
    currentTarget: currentTarget as EventTarget,
    preventDefault: () => { state.prevented = true; },
    stopPropagation: () => { state.stopped = true; },
  }, () => { state.toggled++; });
  return state;
}

for (const key of [' ', 'Spacebar', 'Enter']) {
  assert.deepEqual(keyboardEvent(key, {}).toggled, 1, `${key} přepne zaostřenou surovinu`);
}
const space = keyboardEvent(' ', {});
assert.ok(space.prevented && space.stopped, 'mezerník nesmí spustit globální zkratku vaření');
assert.equal(keyboardEvent('ArrowRight', {}).toggled, 0, 'šipka zůstává globální zkratkou vaření');
assert.equal(keyboardEvent(' ', {}, true).toggled, 0, 'opakovaná klávesa nepřepíná několikrát');
assert.equal(keyboardEvent(' ', {}, false, {}).toggled, 0, 'klávesa z vnořeného prvku se nepřepíná jako řádek');

const row = {} as EventTarget;
const nestedControl = { closest: () => ({}) } as unknown as EventTarget;
assert.equal(isNestedIngredientControl(nestedControl, row), true, 'klik na vnořený ovládací prvek nepatří řádku');
assert.equal(isNestedIngredientControl(row, row), false, 'klik na samotný řádek patří řádku');

console.log('Klávesnicový přístup k odškrtávání suroviny prošel.');
