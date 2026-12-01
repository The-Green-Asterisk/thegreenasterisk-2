import el from '@elements';
import PushService from '@services/pushService';
import { getData, postData } from '@services/request';
import errorPage from '@views/errorPage/errorPage.template';
import PrDigest, { PrDigestPr, PrDigestSection } from '../../entities/PrDigest';

const SECTIONS: [PrDigestSection, string][] = [
    ['red', 'Red Alert'],
    ['yellow', 'Yellow Alert'],
    ['green', 'Green Alert']
];
// pr-watch pushes at least hourly while the laptop is awake
const STALE_MINUTES = 65;
let digestSection: HTMLElement | null | undefined = null;

export default async function prDigest() {
    el.title.textContent = 'PR Digest';
    digestSection = el.prDigest?.querySelector('.digest');
    if (!el.checkAdmin()) {
        notFound();
        return;
    }

    setUpPush().catch(error => {
        console.warn('Could not initialize push notifications:', error);
    });
    await renderDigest();
    setInterval(() => {
        if (document.visibilityState === 'visible') renderDigest();
    }, 60_000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') renderDigest();
    }, { signal: el.signal });
}

function notFound() {
    el.prDigest?.replaceWith(errorPage(404));
}

async function setUpPush() {
    const box = el.prDigest?.querySelector<HTMLElement>('.push');
    if (!box) return;

    // iOS only allows push from the site added to the Home Screen
    if (!PushService.isSupported()) {
        box.replaceChildren(make('p', PushService.isIos()
            ? 'For notifications on iPhone or iPad, tap Share, then Add to Home Screen. Open The Green Asterisk from there and pick PR Digest from the menu.'
            : "This browser can't show push notifications."));
        return;
    }

    try {
        const registration = await PushService.registerServiceWorker('/sw.js');
        await renderPush(box, registration);
    } catch (error) {
        console.warn('Error setting up notifications:', error);
        box.replaceChildren(make('p', "Notifications couldn't be set up in this browser."));
    }
}

async function renderPush(box: HTMLElement, registration: ServiceWorkerRegistration) {
    let subscription: PushSubscription | null = null;
    try {
        subscription = await PushService.getSubscription(registration);
    } catch (error) {
        console.warn('PushManager storage access restricted:', error);
        box.replaceChildren(make('p', "Notifications are not supported in this browsing context."));
        return;
    }

    if (subscription && Notification.permission === 'granted') {
        // Re-saved on every visit in case the server dropped it
        PushService.saveSubscription(subscription, 'pr-digest').catch(() => { });
        const button = make('button', 'Turn off');
        button.addEventListener('click', async () => {
            try {
                await PushService.unsubscribe(subscription, 'pr-digest');
            } catch (err: any) {
                alert(`Couldn't turn notifications off: ${err?.error || err?.message || err}`);
            }
            await renderPush(box, registration);
        }, { signal: el.signal });
        box.replaceChildren(make('span', 'Notifications are on for Red and Yellow Alerts.'), button);
    } else if (Notification.permission === 'denied') {
        box.replaceChildren(make('p', 'Notifications are blocked for this site in your browser settings.'));
    } else {
        const button = make('button', 'Turn on notifications');
        button.addEventListener('click', async () => {
            try {
                if (await PushService.requestPermission() === 'granted') {
                    await PushService.subscribe(registration, 'pr-digest');
                }
                await renderPush(box, registration);
            } catch (error) {
                console.error('Error turning on notifications:', error);
                box.replaceChildren(make('p', "Notifications couldn't be turned on. Try again later."));
            }
        }, { signal: el.signal });
        box.replaceChildren(button);
    }
}

async function renderDigest() {
    if (!digestSection) return;

    let digest: PrDigest;
    try {
        digest = await getData<PrDigest>('/get-pr-digest');
    } catch (error) {
        if (error === 'Unauthorized') {
            notFound();
        } else {
            digestSection.replaceChildren(make('h1', 'PR Digest'), make('p', 'No digest has been pushed yet.'));
        }
        return;
    }

    // Everything in the digest is set as text, never parsed as HTML
    const checkedAt = new Date(digest.checkedAt);
    const minutesAgo = Math.round((Date.now() - checkedAt.getTime()) / 60_000);
    const checked = make('p', `Checked ${formatTime(checkedAt)} (${minutesAgo < 1 ? 'just now' : `${minutesAgo} min ago`})`, 'checked');
    if (minutesAgo > STALE_MINUTES) {
        checked.classList.add('stale');
        checked.append(make('span', 'The laptop may be asleep, so this could be out of date.'));
    }

    // The refresh rebuilds every card, so focus goes back where it was
    const focused = focusKey();
    const pending = new Set(digest.pendingAcks ?? []);
    digestSection.replaceChildren(make('h1', 'PR Digest'), checked);
    for (const [key, heading] of SECTIONS) {
        const prs = digest.prs.filter(pr => pr.section === key);
        if (!prs.length) continue;
        const group = make('div', '', `alert ${key}`);
        group.append(make('h2', heading), ...prs.map(pr => buildPr(pr, pending.has(pr.url), digest.jiraUrl)));
        digestSection.append(group);
    }
    if (!digest.prs.length) digestSection.append(make('p', 'No open PRs.'));
    restoreFocus(focused);
}

function focusKey() {
    const active = document.activeElement as HTMLElement | null;
    const card = active?.closest<HTMLElement>('el-pr-digest .pr');
    if (!active || !card?.dataset.url || !active.dataset.focus) return null;
    return { url: card.dataset.url, focus: active.dataset.focus };
}

function restoreFocus(key: ReturnType<typeof focusKey>) {
    if (!key || !digestSection) return;
    const card = [...digestSection.querySelectorAll<HTMLElement>('.pr')].find(pr => pr.dataset.url === key.url);
    // An ack that went through leaves its note where the button was
    const target = card?.querySelector<HTMLElement>(`[data-focus="${key.focus}"]`)
        ?? (key.focus === 'ack' ? card?.querySelector<HTMLElement>('[data-focus="ack-note"]') : null);
    target?.focus();
}

async function acknowledge(pr: PrDigestPr, button: HTMLButtonElement) {
    const status = el.prDigest?.querySelector<HTMLElement>('.ack-status');
    button.disabled = true;
    try {
        await postData('/ack-pr-digest', { url: pr.url });
        const note = ackNote();
        button.replaceWith(note);
        note.focus();
        if (status) status.textContent = `${pr.repo} #${pr.number} acknowledged. It clears on the laptop's next check.`;
    } catch (error: any) {
        button.disabled = false;
        button.focus();
        if (status) status.textContent = `Couldn't acknowledge ${pr.repo} #${pr.number}: ${typeof error === 'string' ? error : 'try again'}.`;
    }
}

function ackNote() {
    const note = make('span', 'Acknowledged, clears on the next check', 'ack-note');
    note.dataset.focus = 'ack-note';
    // Focusable only so focus has somewhere to land when the button goes
    note.tabIndex = -1;
    return note;
}

function buildPr(pr: PrDigestPr, ackPending: boolean, jiraUrl?: string) {
    const card = make('article', '', 'pr');
    card.dataset.url = pr.url;

    const link = make('a', `${pr.repo} #${pr.number}`) as HTMLAnchorElement;
    link.dataset.focus = 'pr';
    if (pr.url.startsWith('https://github.com/')) link.href = pr.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const title = make('span', '', 'pr-title');
    title.append(link);
    // Digests saved before owners were sent have none
    if (pr.owners?.length) {
        const owners = make('span', pr.owners.join(', '), 'owners');
        owners.title = 'Owner';
        title.append(owners);
    }
    if (pr.draft) title.append(make('span', 'draft', 'draft'));
    const heading = make('div', '', 'pr-heading');
    heading.append(title);
    if (pr.tickets.length) {
        // Jira's URL comes with the digest, since this code is public
        const tickets = make('span', '', 'tickets');
        pr.tickets.forEach((ticket, i) => {
            if (i > 0) tickets.append(', ');
            if (jiraUrl && /^PROV-\d+$/.test(ticket)) {
                const ticketLink = make('a', ticket) as HTMLAnchorElement;
                ticketLink.href = `${jiraUrl}/browse/${ticket}`;
                ticketLink.dataset.focus = `ticket-${ticket}`;
                ticketLink.target = '_blank';
                ticketLink.rel = 'noopener noreferrer';
                tickets.append(ticketLink);
            } else {
                tickets.append(ticket);
            }
        });
        heading.append(tickets);
    }

    const events = make('ul', '', 'events');
    events.append(...pr.events.map(event => {
        const item = make('li', ` ${event.actor ? `${event.actor} ` : ''}${event.action}`);
        item.prepend(make('time', formatTime(new Date(event.at))));
        return item;
    }));

    // The draft badge says it, so the status doesn't need to
    const status = pr.draft ? pr.status.replace(/, draft$/, '') : pr.status;
    const statusLine = make('div', '', 'status-line');
    statusLine.append(make('p', status, 'status'));
    if (pr.ackable && pr.section !== 'green') {
        if (ackPending) {
            statusLine.append(ackNote());
        } else {
            const button = make('button', 'Acknowledge', 'ack') as HTMLButtonElement;
            button.type = 'button';
            button.dataset.focus = 'ack';
            button.setAttribute('aria-label', `Acknowledge ${pr.repo} #${pr.number}`);
            button.addEventListener('click', () => acknowledge(pr, button), { signal: el.signal });
            statusLine.append(button);
        }
    }
    card.append(heading, statusLine, events);
    return card;
}

function make(tag: string, text = '', className = '') {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
}

function formatTime(date: Date) {
    return date.toLocaleString([], { month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' });
}
