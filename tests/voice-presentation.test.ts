import test from 'node:test';
import assert from 'node:assert/strict';
import { composerAction, voicePresentation } from '../lib/voice-presentation';

test('composer switches between voice, send, stop and return without changing the draft', () => {
  assert.equal(composerAction('', false, false), 'voice');
  assert.equal(composerAction('  ', false, false), 'voice');
  assert.equal(composerAction('My reading', false, false), 'send');
  assert.equal(composerAction('My reading', false, true), 'text');
  assert.equal(composerAction('My reading', true, false), 'stop');
});
test('voice cannot appear to be listening before a connection exists', () => {
  assert.equal(voicePresentation('idle', false, null).phase, 'checking');
  assert.equal(voicePresentation('idle', false, false).phase, 'unavailable');
  assert.equal(voicePresentation('idle', false, true).phase, 'ready');
  assert.equal(voicePresentation('idle', false, true).phase, 'ready');
  assert.equal(voicePresentation('connecting', false, true).phase, 'connecting');
});
test('turn animations follow real session states and mute stops listening motion', () => {
  assert.equal(voicePresentation('listening', false, true).phase, 'listening');
  assert.equal(voicePresentation('thinking', false, true).phase, 'thinking');
  assert.equal(voicePresentation('listening', true, true).phase, 'muted');
  assert.equal(voicePresentation('thinking', true, true).phase, 'muted');
  // Muting the user's microphone must not imply Ollie's output stopped.
  assert.equal(voicePresentation('speaking', true, true).phase, 'speaking');
  assert.equal(voicePresentation('disconnected', false, true).phase, 'ended');
});
