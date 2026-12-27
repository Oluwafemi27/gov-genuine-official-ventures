const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../frontend/app/gov-role-theme.js'), 'utf8');
const roles = ['owner', 'teacher', 'bursar', 'student', 'parent', 'visitor'];

function createTheme(dark = false) {
  const values = new Map();
  const root = {
    dataset: {},
    style: {
      setProperty: (name, value) => values.set(name, value),
      removeProperty: (name) => values.delete(name),
    },
    removeAttribute(name) { delete this.dataset[name.replace(/^data-/, '')]; },
  };
  const body = {
    dataset: {},
    removeAttribute(name) { delete this.dataset[name.replace(/^data-/, '')]; },
  };
  const media = { matches: dark, addEventListener: (_name, callback) => { media.onChange = callback; } };
  const window = { matchMedia: () => media };
  class Observer { observe() {} }

  vm.runInNewContext(source, {
    window,
    document: { documentElement: root, body },
    MutationObserver: Observer,
  });

  return { window, root, body, media, values };
}

function luminance(hex) {
  const values = hex.match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16) / 255);
  const channels = values.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('role themes stay distinct and meet text contrast in light and dark mode', () => {
  const theme = createTheme();
  const baseShades = new Set();

  for (const role of roles) {
    theme.media.matches = false;
    theme.window.GOVRoleTheme.apply(role);
    assert.equal(theme.root.dataset.role, role);
    assert.equal(theme.body.dataset.role, role);
    baseShades.add(theme.values.get('--role-base'));
    assert.ok(contrast(theme.values.get('--gr'), '#ffffff') >= 4.5);
    assert.ok(contrast(theme.values.get('--role-action'), '#ffffff') >= 4.5);

    theme.media.matches = true;
    theme.media.onChange();
    assert.ok(contrast(theme.values.get('--gr'), '#17221C') >= 4.5);
  }

  assert.equal(baseShades.size, roles.length);
});

test('clearing the active role removes its attributes and custom properties', () => {
  const theme = createTheme();
  theme.window.GOVRoleTheme.apply('teacher');
  theme.window.GOVRoleTheme.apply(null);

  assert.equal(theme.root.dataset.role, undefined);
  assert.equal(theme.body.dataset.role, undefined);
  assert.equal(theme.values.size, 0);
});

test('public routes keep their role palette when another role is signed in', () => {
  const theme = createTheme();
  const routes = [
    ['bursar', 'bursar'],
    ['student', 'student'],
    ['portal', 'parent'],
    ['school-result', 'parent'],
    ['join', 'teacher'],
  ];

  for (const [route, expectedRole] of routes) {
    theme.window.GOVRoleTheme.apply(theme.window.GOVRoleTheme.forRoute(route, 'owner'));
    assert.equal(theme.root.dataset.role, expectedRole);
  }

  assert.equal(theme.window.GOVRoleTheme.forRoute('dashboard', 'teacher'), 'teacher');
  assert.equal(theme.window.GOVRoleTheme.forRoute('landing', null), 'visitor');
});
