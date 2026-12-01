import { createHash, timingSafeEqual } from "crypto";
import http from "http";
import { LessThanOrEqual } from "typeorm";
import AppDataSource from "services/database";
import { PrDigest } from "services/database/entity/PrDigest";
import { PrDigestAck } from "services/database/entity/PrDigestAck";
import PushService, { PushNotification } from "services/push";
import BaseController from "./baseController";
import SessionController from "./sessionController";

const SECTIONS = ['red', 'yellow', 'green'];
const PR_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/;
const ACTIONS = ['approved', 'requested changes', 'commented', 'pushed', 'updated the branch', 'opened', 'requested review', 'activity'];

type Digest = NonNullable<ReturnType<typeof PrDigestController['cleanDigest']>>;

export default class PrDigestController extends BaseController {

    public static async getDigest(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const digest = await AppDataSource.getRepository(PrDigest).findOneBy({ id: 1 });
            if (!digest) {
                return {
                    response: JSON.stringify('No digest yet'),
                    status: 404
                };
            }
            // Acks the laptop hasn't applied yet, so the page can show them
            const pending = await AppDataSource.getRepository(PrDigestAck).find();
            return {
                response: JSON.stringify({ ...JSON.parse(digest.payload), pendingAcks: pending.map(ack => ack.url) }),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching PR digest:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    /**
     * Called by the PR watch script on Steve's laptop, which has no Discord
     * session, so it authenticates with the PR_DIGEST_TOKEN shared secret.
     * The body is rebuilt field by field so nothing outside the expected
     * shape gets stored, even if the token leaks.
     */
    public static async saveDigest(req: http.IncomingMessage, res: http.ServerResponse) {
        if (!this.hasValidToken(req)) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const body = await this.readBody(req);
            const digest = this.cleanDigest(body);
            const applied = this.cleanAppliedAcks(body?.appliedAcks);
            if (!digest || !applied) {
                return {
                    response: JSON.stringify('Invalid digest'),
                    status: 400
                };
            }

            const repository = AppDataSource.getRepository(PrDigest);
            const previous = await repository.findOneBy({ id: 1 });
            await repository.save(repository.create({ id: 1, payload: JSON.stringify(digest) }));

            // Only up to the time pr-watch pulled, so a click since then stays queued
            const acks = AppDataSource.getRepository(PrDigestAck);
            for (const ack of applied) {
                await acks.delete({ url: ack.url, requestedAt: LessThanOrEqual(new Date(ack.at)) });
            }

            // Not awaited so the laptop's push isn't held up by slow push services
            if (previous) {
                PushService.sendToAdmins(this.newAlerts(JSON.parse(previous.payload), digest))
                    .catch(error => console.error("Error sending PR digest alerts:", error));
            }
            return {
                response: JSON.stringify('Saved'),
                status: 200
            };
        } catch (error) {
            console.error("Error saving PR digest:", error);
            return {
                response: JSON.stringify(error === 'Invalid JSON' ? error : 'Internal Server Error'),
                status: error === 'Invalid JSON' ? 400 : 500
            };
        }
    }

    /**
     * The Acknowledge button on the page. The ack is only queued here;
     * pr-watch pulls it on its next run and pushes the digest back.
     */
    public static async ackPr(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const body = await this.readBody(req);
            const url = body?.url;
            if (typeof url !== 'string' || !PR_URL.test(url)) {
                return {
                    response: JSON.stringify('Invalid PR'),
                    status: 400
                };
            }
            const digest = await AppDataSource.getRepository(PrDigest).findOneBy({ id: 1 });
            const prs: { url: string }[] = digest ? JSON.parse(digest.payload).prs : [];
            if (!prs.some(pr => pr.url === url)) {
                return {
                    response: JSON.stringify('PR not in the digest'),
                    status: 404
                };
            }

            const acks = AppDataSource.getRepository(PrDigestAck);
            const existing = await acks.findOneBy({ url });
            await acks.save(acks.create({ ...existing, url, requestedAt: new Date() }));
            return {
                response: JSON.stringify('Acknowledged'),
                status: 200
            };
        } catch (error) {
            console.error("Error acknowledging PR:", error);
            return {
                response: JSON.stringify(error === 'Invalid JSON' ? error : 'Internal Server Error'),
                status: error === 'Invalid JSON' ? 400 : 500
            };
        }
    }

    /** pr-watch pulls the queued acks with the same token it pushes with. */
    public static async getAcks(req: http.IncomingMessage, res: http.ServerResponse) {
        if (!this.hasValidToken(req)) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const acks = await AppDataSource.getRepository(PrDigestAck).find();
            return {
                response: JSON.stringify(acks.map(ack => ({ url: ack.url, at: new Date(ack.requestedAt).toISOString() }))),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching PR digest acks:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    /**
     * A PR alerts when it moves up to Red, or up to Yellow from Green, or gets
     * a new event while it's Red or Yellow. Green churn and a PR dropping from
     * Red to Yellow stay quiet.
     */
    private static newAlerts(previous: Digest, digest: Digest): PushNotification[] {
        const rank = (section?: string) => section === 'red' ? 2 : section === 'yellow' ? 1 : 0;
        const before = new Map(previous.prs.map(pr => [pr.url, pr]));
        return digest.prs
            .filter(pr => {
                const old = before.get(pr.url);
                const latest = pr.events[0]?.at ?? '';
                return rank(pr.section) > rank(old?.section)
                    || (rank(pr.section) > 0 && latest > (old?.events[0]?.at ?? ''));
            })
            .map(pr => {
                const event = pr.events[0];
                return {
                    title: `${pr.repo} #${pr.number}: ${pr.section === 'red' ? 'Red' : 'Yellow'} Alert`,
                    body: [event ? `${event.actor ? `${event.actor} ` : ''}${event.action}` : '', pr.status]
                        .filter(Boolean).join(', '),
                    tag: `${pr.repo}#${pr.number}`,
                    url: '/pr-digest',
                    urgency: pr.section === 'red' ? 'high' : 'normal'
                };
            });
    }

    private static hasValidToken(req: http.IncomingMessage): boolean {
        const expected = process.env.PR_DIGEST_TOKEN;
        const given = req.headers['x-pr-digest-token'];
        if (!expected || typeof given !== 'string') return false;
        const hash = (value: string) => createHash('sha256').update(value).digest();
        return timingSafeEqual(hash(given), hash(expected));
    }

    private static cleanDigest(body: any) {
        if (!body || !this.isDate(body.checkedAt) || !Array.isArray(body.prs)
            || !(body.jiraUrl === undefined || /^https:\/\/[\w.-]+$/.test(body.jiraUrl))) return null;
        const prs = [];
        for (const pr of body.prs) {
            if (!SECTIONS.includes(pr?.section)
                || !/^[\w.-]{1,100}$/.test(pr.repo)
                || !Number.isInteger(pr.number)
                || !PR_URL.test(pr.url)
                || !Array.isArray(pr.tickets) || !pr.tickets.every((t: any) => /^[A-Z]+-\d+$/.test(t))
                // optional so a digest from before owners were sent still saves
                || !(pr.owners === undefined || (Array.isArray(pr.owners) && pr.owners.every((o: any) => /^[A-Za-z]{1,4}$/.test(o))))
                || !(pr.draft === undefined || typeof pr.draft === 'boolean')
                || !(pr.ackable === undefined || typeof pr.ackable === 'boolean')
                || typeof pr.status !== 'string' || !/^[\w ,()#'-]{0,200}$/.test(pr.status)
                || !Array.isArray(pr.events)) return null;
            const events = [];
            for (const event of pr.events) {
                if (!this.isDate(event?.at)
                    || !(event.actor === null || /^[A-Za-z]{1,4}$/.test(event.actor))
                    || !ACTIONS.includes(event.action)) return null;
                events.push({ at: event.at, actor: event.actor, action: event.action });
            }
            prs.push({
                section: pr.section,
                repo: pr.repo,
                number: pr.number,
                url: pr.url,
                tickets: pr.tickets,
                owners: (pr.owners ?? []) as string[],
                draft: pr.draft === true,
                ackable: pr.ackable === true,
                status: pr.status,
                events
            });
        }
        return { checkedAt: body.checkedAt, jiraUrl: body.jiraUrl as string | undefined, prs };
    }

    /** Optional; a digest without it clears nothing. */
    private static cleanAppliedAcks(value: any): { url: string, at: string }[] | null {
        if (value === undefined) return [];
        if (!Array.isArray(value)) return null;
        const acks = [];
        for (const ack of value) {
            if (typeof ack?.url !== 'string' || !PR_URL.test(ack.url) || !this.isDate(ack.at)) return null;
            acks.push({ url: ack.url, at: ack.at as string });
        }
        return acks;
    }

    private static isDate(value: any): boolean {
        return typeof value === 'string' && !isNaN(Date.parse(value));
    }
}
