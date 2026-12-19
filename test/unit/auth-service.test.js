import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  parseCookies,
} from '../../src/services/auth.js';

describe('Unit: auth service', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('segredo123');
    assert.ok(hash.includes(':'));
    assert.equal(await verifyPassword('segredo123', hash), true);
    assert.equal(await verifyPassword('errada', hash), false);
  });

  it('signs and verifies HMAC session tokens and rejects tampered or expired tokens', () => {
    const secret = 'test-secret-key';
    const token = signSessionToken({ userId: 42, role: 'admin' }, secret, 60);
    const decoded = verifySessionToken(token, secret);
    assert.equal(decoded.userId, 42);
    assert.equal(decoded.role, 'admin');

    const tampered = `${token}x`;
    assert.equal(verifySessionToken(tampered, secret), null);

    const expired = signSessionToken({ userId: 42, role: 'admin' }, secret, -10);
    assert.equal(verifySessionToken(expired, secret), null);
  });

  it('parses Cookie header into key-value pairs', () => {
    const parsed = parseCookies('mds_session=abc.123; theme=light');
    assert.deepEqual(parsed, { mds_session: 'abc.123', theme: 'light' });
    assert.deepEqual(parseCookies(''), {});
  });
});
