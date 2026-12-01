import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, cleanContacts, contactsFromModelOutput, fallbackParse } from '../src/services/contactDraft.js';

test('normalizes WhatsApp style phone numbers', () => {
  assert.equal(normalizePhone('whatsapp:+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('(022) 1234 5678'), '0221234 5678'.replace(' ', ''));
  assert.equal(normalizePhone(''), '');
});

test('cleanContacts drops nameless entries and invalid fields', () => {
  const out = cleanContacts([
    { name: 'Rahul Verma', company: 'Acme', phone: '+91 98765 43210', email: 'RAHUL@Acme.com', notes: 'partnership' },
    { name: '', company: 'Nobody' },
    { name: 'Priya', phone: '12', email: 'not-an-email' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].email, 'rahul@acme.com');
  assert.equal(out[0].phone, '+919876543210');
  assert.equal(out[1].phone, null);
  assert.equal(out[1].email, null);
});

test('caps the number of contacts per message', () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ name: `P${i}` }));
  assert.equal(cleanContacts(many).length, 10);
});

test('model output: fenced JSON works, junk returns null', () => {
  const ok = contactsFromModelOutput('```json\n{"contacts":[{"name":"Anita Rao","company":null}]}\n```');
  assert.equal(ok[0].name, 'Anita Rao');
  assert.equal(contactsFromModelOutput('sorry, no'), null);
});

test('fallback parser handles one contact per line', () => {
  const out = fallbackParse('Met Rahul Verma from Acme, rahul@acme.com, +91 98765 43210, interested in partnership\nPriya Sharma - priya@xyz.io');
  assert.equal(out.length, 2);
  assert.equal(out[0].name, 'Rahul Verma');
  assert.equal(out[0].company, 'Acme');
  assert.equal(out[0].email, 'rahul@acme.com');
  assert.equal(out[0].phone, '+919876543210');
  assert.match(out[0].notes, /partnership/);
  assert.equal(out[1].name, 'Priya Sharma');
  assert.equal(out[1].email, 'priya@xyz.io');
});
