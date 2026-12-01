import http from 'http';
import { Readable } from 'stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockRepository, mockPushService } = vi.hoisted(() => ({
    mockRepository: {
        findOneBy: vi.fn(),
        find: vi.fn().mockResolvedValue([]),
        create: vi.fn((data: any) => data),
        save: vi.fn(),
        delete: vi.fn().mockResolvedValue(undefined),
    },
    mockPushService: {
        sendToAdmins: vi.fn().mockResolvedValue(undefined),
    }
}));

vi.mock('services/database', () => ({
    default: {
        getRepository: vi.fn(() => mockRepository),
    },
    AppDataSource: {
        getRepository: vi.fn(() => mockRepository),
    }
}));

vi.mock('services/push', () => ({
    default: mockPushService,
}));

import PrDigestController from '../../server/controllers/prDigestController';
import SessionController from '../../server/controllers/sessionController';

function createMockRequest(options: {
    method?: string;
    url?: string;
    headers?: Record<string, string>;
    body?: any;
}): http.IncomingMessage {
    const stream = new Readable();
    if (options.body !== undefined) {
        stream.push(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    stream.push(null);
    const req = stream as unknown as http.IncomingMessage;
    req.method = options.method || 'GET';
    req.url = options.url || '/';
    req.headers = options.headers || {};
    return req;
}

const PR_URL = 'https://github.com/org/core-repo/pull/42';
const TOKEN_HEADER = { 'x-pr-digest-token': 'test-token-secret-123' };

describe('PrDigestController', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        process.env.PR_DIGEST_TOKEN = 'test-token-secret-123';
    });

    describe('getDigest', () => {
        it('returns 401 Unauthorized if user is not an admin', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce(undefined);
            const req = createMockRequest({});
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.getDigest(req, res);
            expect(response.status).toBe(401);
            expect(JSON.parse(response.response)).toBe('Unauthorized');
        });

        it('returns 404 if no digest is stored', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: true } as any);
            mockRepository.findOneBy.mockResolvedValueOnce(null);

            const req = createMockRequest({});
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.getDigest(req, res);
            expect(response.status).toBe(404);
            expect(JSON.parse(response.response)).toBe('No digest yet');
        });

        it('returns 200 with stored payload and pending acks when digest exists and user is admin', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: true } as any);
            const digest = { checkedAt: new Date().toISOString(), prs: [] };
            mockRepository.findOneBy.mockResolvedValueOnce({ id: 1, payload: JSON.stringify(digest) });
            mockRepository.find.mockResolvedValueOnce([{ id: 3, url: PR_URL, requestedAt: new Date() }]);

            const req = createMockRequest({});
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.getDigest(req, res);
            expect(response.status).toBe(200);
            expect(JSON.parse(response.response)).toEqual({ ...digest, pendingAcks: [PR_URL] });
        });
    });

    describe('saveDigest', () => {
        it('returns 401 Unauthorized if token is missing or incorrect', async () => {
            const req = createMockRequest({
                headers: { 'x-pr-digest-token': 'wrong-token' },
                body: { checkedAt: new Date().toISOString(), prs: [] }
            });
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.saveDigest(req, res);
            expect(response.status).toBe(401);
            expect(JSON.parse(response.response)).toBe('Unauthorized');
        });

        it('returns 400 for invalid digest shape', async () => {
            const req = createMockRequest({
                headers: { 'x-pr-digest-token': 'test-token-secret-123' },
                body: { checkedAt: 'invalid-date', prs: 'not-an-array' }
            });
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.saveDigest(req, res);
            expect(response.status).toBe(400);
            expect(JSON.parse(response.response)).toBe('Invalid digest');
        });

        it('saves valid digest, sends alerts, and returns 200', async () => {
            const validBody = {
                checkedAt: new Date().toISOString(),
                jiraUrl: 'https://jira.example.com',
                prs: [
                    {
                        section: 'red',
                        repo: 'core-repo',
                        number: 42,
                        url: 'https://github.com/org/core-repo/pull/42',
                        tickets: ['PROV-123'],
                        owners: ['AL'],
                        draft: false,
                        status: 'Needs review',
                        events: [
                            {
                                at: new Date().toISOString(),
                                actor: 'BOB',
                                action: 'opened'
                            }
                        ]
                    }
                ]
            };

            const previousPayload = JSON.stringify({
                checkedAt: new Date(Date.now() - 3600_000).toISOString(),
                prs: []
            });
            mockRepository.findOneBy.mockResolvedValueOnce({ id: 1, payload: previousPayload });
            mockRepository.save.mockResolvedValueOnce({ id: 1, payload: JSON.stringify(validBody) });

            const req = createMockRequest({
                headers: { 'x-pr-digest-token': 'test-token-secret-123' },
                body: validBody
            });
            const res = {} as http.ServerResponse;

            const response = await PrDigestController.saveDigest(req, res);
            expect(response.status).toBe(200);
            expect(JSON.parse(response.response)).toBe('Saved');
            expect(mockPushService.sendToAdmins).toHaveBeenCalledTimes(1);
        });
    });
    describe('saveDigest applied acks', () => {
        const digest = { checkedAt: new Date().toISOString(), prs: [] };

        it('clears each applied ack up to the time pr-watch pulled it', async () => {
            mockRepository.findOneBy.mockResolvedValueOnce(null);
            const at = '2026-12-01T14:00:00.000Z';
            const req = createMockRequest({
                headers: TOKEN_HEADER,
                body: { ...digest, appliedAcks: [{ url: PR_URL, at }] }
            });

            const response = await PrDigestController.saveDigest(req, {} as http.ServerResponse);
            expect(response.status).toBe(200);
            expect(mockRepository.delete).toHaveBeenCalledTimes(1);
            const where = mockRepository.delete.mock.calls[0][0];
            expect(where.url).toBe(PR_URL);
            expect(where.requestedAt.value).toEqual(new Date(at));
        });

        it('returns 400 for malformed applied acks', async () => {
            const req = createMockRequest({
                headers: TOKEN_HEADER,
                body: { ...digest, appliedAcks: [{ url: 'https://example.com/x', at: 'soon' }] }
            });

            const response = await PrDigestController.saveDigest(req, {} as http.ServerResponse);
            expect(response.status).toBe(400);
            expect(mockRepository.save).not.toHaveBeenCalled();
            expect(mockRepository.delete).not.toHaveBeenCalled();
        });

        it('keeps the ackable flag', async () => {
            mockRepository.findOneBy.mockResolvedValueOnce(null);
            const pr = { section: 'red', repo: 'core-repo', number: 42, url: PR_URL, tickets: [], status: 'needs your review', events: [], ackable: true };
            const req = createMockRequest({ headers: TOKEN_HEADER, body: { ...digest, prs: [pr] } });

            await PrDigestController.saveDigest(req, {} as http.ServerResponse);
            expect(JSON.parse(mockRepository.save.mock.calls[0][0].payload).prs[0].ackable).toBe(true);
        });
    });

    describe('ackPr', () => {
        const stored = { id: 1, payload: JSON.stringify({ checkedAt: new Date().toISOString(), prs: [{ url: PR_URL }] }) };

        it('returns 401 if user is not an admin', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: false } as any);
            const req = createMockRequest({ method: 'POST', body: { url: PR_URL } });

            const response = await PrDigestController.ackPr(req, {} as http.ServerResponse);
            expect(response.status).toBe(401);
            expect(mockRepository.save).not.toHaveBeenCalled();
        });

        it('returns 400 for a URL that is not a GitHub PR', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: true } as any);
            const req = createMockRequest({ method: 'POST', body: { url: 'https://example.com/pull/1' } });

            const response = await PrDigestController.ackPr(req, {} as http.ServerResponse);
            expect(response.status).toBe(400);
        });

        it('returns 404 for a PR not in the digest', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: true } as any);
            mockRepository.findOneBy.mockResolvedValueOnce(stored);
            const req = createMockRequest({ method: 'POST', body: { url: 'https://github.com/org/core-repo/pull/7' } });

            const response = await PrDigestController.ackPr(req, {} as http.ServerResponse);
            expect(response.status).toBe(404);
            expect(mockRepository.save).not.toHaveBeenCalled();
        });

        it('queues the ack, refreshing the time of one already queued', async () => {
            vi.spyOn(SessionController, 'getUser').mockReturnValueOnce({ isAdmin: true } as any);
            const earlier = new Date('2026-12-01T12:00:00Z');
            mockRepository.findOneBy
                .mockResolvedValueOnce(stored)
                .mockResolvedValueOnce({ id: 5, url: PR_URL, requestedAt: earlier });
            const req = createMockRequest({ method: 'POST', body: { url: PR_URL } });

            const response = await PrDigestController.ackPr(req, {} as http.ServerResponse);
            expect(response.status).toBe(200);
            const saved = mockRepository.save.mock.calls[0][0];
            expect(saved.id).toBe(5);
            expect(saved.url).toBe(PR_URL);
            expect(saved.requestedAt.getTime()).toBeGreaterThan(earlier.getTime());
        });
    });

    describe('getAcks', () => {
        it('returns 401 without the token', async () => {
            const response = await PrDigestController.getAcks(createMockRequest({}), {} as http.ServerResponse);
            expect(response.status).toBe(401);
        });

        it('lists queued acks with ISO times', async () => {
            mockRepository.find.mockResolvedValueOnce([{ id: 5, url: PR_URL, requestedAt: new Date('2026-12-01T14:00:00Z') }]);

            const response = await PrDigestController.getAcks(createMockRequest({ headers: TOKEN_HEADER }), {} as http.ServerResponse);
            expect(response.status).toBe(200);
            expect(JSON.parse(response.response)).toEqual([{ url: PR_URL, at: '2026-12-01T14:00:00.000Z' }]);
        });
    });
});
