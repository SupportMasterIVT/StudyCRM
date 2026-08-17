import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate, templateValues } from '../services/communicationTemplateService.js';

test('communication templates substitute all supported variables', () => {
  const values = templateValues({ name: 'Asha', targetCountry1: 'Germany', enrolledUniversity: 'TU Munich' });
  assert.equal(renderTemplate('Hi {Name}: {Country} / {University}', values), 'Hi Asha: Germany / TU Munich');
});

test('an explicit university overrides the enrolled university', () => {
  const values = templateValues({ name: 'Asha', enrolledUniversity: 'Old University' }, 'New University');
  assert.equal(renderTemplate('{University}', values), 'New University');
});

test('unknown placeholders remain visible instead of being silently erased', () => {
  assert.equal(renderTemplate('Hello {Name} {Unsupported}', { Name: 'Asha' }), 'Hello Asha {Unsupported}');
});
