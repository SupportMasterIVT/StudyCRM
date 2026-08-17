import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSession } from '../services/mxchatClient.js';

// Field names/shapes below match the real studyatw.com MxChat API response, confirmed
// live 2026-08-08 (see mxchatClient.js's own comment for the verification details).

test('parses a real-shaped session from its list of message rows', () => {
  const parsed = parseSession([
    {
      session_id: 'mxchat_chat_abc123',
      role: 'bot',
      user_email: 'asha@example.com',
      user_name: 'Asha Patel',
      user_identifier: '61.2.229.59',
      timestamp: '2026-08-01 10:00:00',
    },
    {
      session_id: 'mxchat_chat_abc123',
      role: 'user',
      user_email: 'asha@example.com',
      user_name: 'Asha Patel',
      user_identifier: '61.2.229.59',
      timestamp: '2026-08-01 10:00:05',
    },
  ]);
  assert.equal(parsed.name, 'Asha Patel');
  assert.equal(parsed.email, 'asha@example.com');
  assert.equal(parsed.phone, ''); // never present in the real API — not captured as structured data
  assert.equal(parsed.sessionId, 'mxchat_chat_abc123');
  assert.deepEqual(parsed.capturedAt, new Date('2026-08-01 10:00:00')); // earliest message in the session, not the latest
});

test('filters out a logged-in WordPress admin/test session', () => {
  const parsed = parseSession([
    {
      session_id: 'mxchat_chat_test',
      role: 'user',
      user_email: 'admin@masterivt.com',
      user_name: '',
      user_identifier: 'root',
      timestamp: '2026-08-01 10:00:00',
    },
  ]);
  assert.equal(parsed, null);
});

test('returns null when email is missing — never fabricates a lead from an incomplete session', () => {
  assert.equal(
    parseSession([{ session_id: 'a', user_name: 'No Email', user_identifier: '1.2.3.4', timestamp: '2026-08-01 10:00:00' }]),
    null
  );
});

test('returns null when name is missing', () => {
  assert.equal(
    parseSession([{ session_id: 'a', user_email: 'x@example.com', user_identifier: '1.2.3.4', timestamp: '2026-08-01 10:00:00' }]),
    null
  );
});

test('returns null when session id is missing', () => {
  assert.equal(
    parseSession([{ user_email: 'x@example.com', user_name: 'X', user_identifier: '1.2.3.4', timestamp: '2026-08-01 10:00:00' }]),
    null
  );
});

test('returns null for empty or non-array input instead of throwing', () => {
  assert.equal(parseSession(null), null);
  assert.equal(parseSession(undefined), null);
  assert.equal(parseSession([]), null);
  assert.equal(parseSession('not an array'), null);
});
