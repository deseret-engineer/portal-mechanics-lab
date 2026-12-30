import { visibleRules } from './settings.js';
// Signed acceleration is shown numerically. Heat uses the magnitude on a
// logarithmic scale so both gravity and short shocks remain distinguishable.
export function gLabel(value) {
  const g = value / 9.80665,
    a = Math.abs(g),
    digits = a < 10 ? 2 : a < 100 ? 1 : 0;
  return (
    (a < 0.005
      ? '0'
      : a >= 1e6
        ? (g / 1e6).toFixed(1) + 'M'
        : a >= 1e4
          ? (g / 1000).toFixed(1) + 'k'
          : g.toFixed(digits)) + ' g'
  );
}
export function heatColor(reading, limit, dark) {
  const ratio = Math.min(1, Math.log1p(Math.abs(reading) / 9.80665) / Math.log1p(limit));
  const stops = dark
    ? [
        [44, 54, 65],
        [133, 62, 59],
        [255, 54, 43],
      ]
    : [
        [231, 235, 240],
        [251, 157, 133],
        [209, 21, 24],
      ];
  const i = ratio < 0.5 ? 0 : 1;
  return (
    'rgb(' +
    stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * (2 * ratio - i))).join(',') +
    ')'
  );
}
export function meterPanel(element, onPick) {
  const buttons = [];
  let peak = false;
  function setup(p, compare) {
    buttons.length = 0;
    element.hidden = p.object !== 'sensor';
    element.replaceChildren();
    if (element.hidden) return;
    element.style.setProperty('--cells', p.cells);
    element.classList.toggle('multiple', compare);
    const head = document.createElement('div');
    head.className = 'meterHead';
    const label = document.createElement('strong');
    label.textContent = 'Axial load';
    head.append(label);
    const toggle = document.createElement('button');
    toggle.textContent = peak ? 'Peak' : 'Live';
    toggle.title = 'Switch between instantaneous and peak magnitude';
    toggle.onclick = () => {
      peak = !peak;
      toggle.textContent = peak ? 'Peak' : 'Live';
      onPick(null);
    };
    head.append(toggle);
    element.append(head);
    const grid = document.createElement('div');
    grid.className = 'meterGrid';
    const ids = visibleRules(p, compare);
    for (const id of ids) {
      const column = document.createElement('div');
      column.className = 'meterColumn';
      if (compare) {
        const name = document.createElement('strong');
        name.textContent = id;
        column.append(name);
      }
      for (let i = 0; i < p.cells; i++) {
        const button = document.createElement('button');
        button.type = 'button';
        const chip = document.createElement('span'),
          value = document.createElement('span');
        chip.className = 'heatSquare';
        chip.textContent = String(i + 1);
        value.className = 'heatValue';
        button.append(chip, value);
        button.onclick = () => onPick(i);
        buttons.push({ button, id, i, chip, value });
        column.append(button);
      }
      grid.append(column);
    }
    element.append(grid);
    const foot = document.createElement('div');
    foot.className = 'meterFoot';
    foot.textContent = '1 = nose · Red at ' + gLabel(p.fullScale * 9.80665);
    element.append(foot);
  }
  function paint(p, runs, index, selected, dark) {
    for (const { button, id, i, chip, value } of buttons) {
      const f = runs[id]?.frames[index];
      if (!f) continue;
      const reading = peak ? f.peaks[i] : f.readings[i];
      const intensity = Math.log1p(Math.abs(reading) / 9.80665) / Math.log1p(p.fullScale);
      chip.style.background = heatColor(reading, p.fullScale, dark);
      chip.style.color = dark || intensity > 0.72 ? 'white' : '#1b2431';
      value.textContent = gLabel(reading);
      const title =
        'Case ' + id + ' · Sensor ' + (i + 1) + ' · ' + (peak ? 'peak ' : '') + value.textContent;
      button.title = title;
      button.setAttribute('aria-label', title);
      button.setAttribute('aria-pressed', String(selected === i));
    }
  }
  return {
    setup,
    paint,
    get peak() {
      return peak;
    },
    set peak(value) {
      peak = value;
    },
  };
}
