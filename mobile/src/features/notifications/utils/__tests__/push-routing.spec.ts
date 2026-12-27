import { parsePushPayload, PUSH_EVENTS } from '../push-payload';

const resourceId = '019a0000-0000-7000-8000-000000000001';

describe('push validation and UF §8 routing', () => {
  it('projects valid payloads and rejects unknown events and route injection', () => {
    expect(
      parsePushPayload({ eventType: 'N-08', resourceId, name: 'private' }),
    ).toEqual({ eventType: 'N-08', resourceId });
    for (const value of [
      null,
      'N-08',
      {},
      { eventType: 'N-09', resourceId },
      { eventType: 'N-08', resourceId: '../../admin' },
    ]) {
      expect(parsePushPayload(value)).toBeNull();
    }
  });

  it('ignores retired and deferred notifications', () => {
    expect(PUSH_EVENTS).toEqual(['N-08']);
    for (const eventType of [
      'N-01',
      'N-02',
      'N-03',
      'N-04',
      'N-05',
      'N-06',
      'N-07',
    ])
      expect(parsePushPayload({ eventType, resourceId })).toBeNull();
  });
});
