import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetData = vi.fn();
const mockPostData = vi.fn();
const mockPutData = vi.fn();

vi.mock('@services/request', () => ({
    getData: (...args: any[]) => mockGetData(...args),
    postData: (...args: any[]) => mockPostData(...args),
    putData: (...args: any[]) => mockPutData(...args),
    delData: vi.fn(),
    getHtml: vi.fn(),
}));

vi.mock('@views/commentSection/commentSection.ctrl', () => ({
    default: vi.fn(),
}));

import el from '@elements';
import manyWorlds from '../../../src/views/manyWorlds/manyWorlds.ctrl';
import manyWorldsTemplate from '../../../src/views/manyWorlds/manyWorlds.template';

describe('manyWorlds controller', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = '';
        document.title = '';
        el.currentUser = undefined;
        el.sessionKey = '';
        history.replaceState({}, '', '/many-worlds');
        document.body.appendChild(manyWorldsTemplate());
    });

    it('redirects /many-worlds to the first world in the tab list', async () => {
        const worlds = [
            { id: 1, name: 'Cronus', description: 'A fractured world.' },
            { id: 2, name: 'Aethel', description: 'Another realm.' },
        ];
        mockGetData.mockImplementation((url: string) => {
            if (url === '/get-worlds') return Promise.resolve(worlds);
            if (url === '/get-categories') return Promise.resolve([]);
            return Promise.resolve([]);
        });

        await manyWorlds({});

        expect(location.pathname).toBe('/many-worlds/world/1');
        expect(history.state).toEqual({ world: worlds[0] });
        expect(document.title).toBe('Many Worlds: Cronus');
        expect(document.querySelector('#world-description p')?.textContent?.trim()).toBe('A fractured world.');

        const tabs = Array.from(document.querySelectorAll('#tabs-container .tab'));
        expect(tabs).toHaveLength(2);
        expect(tabs[0].classList.contains('active')).toBe(true);
        expect(tabs[1].classList.contains('active')).toBe(false);
    });

    it('falls back to welcome message when no worlds exist', async () => {
        mockGetData.mockResolvedValueOnce([]);

        await manyWorlds({});

        expect(location.pathname).toBe('/many-worlds');
        expect(document.querySelector('#world-description p')?.textContent).toContain('Welcome to the Many Worlds app!');
    });

    it('opens the requested world directly when a world id is specified', async () => {
        const worlds = [
            { id: 1, name: 'Cronus', description: 'A fractured world.' },
            { id: 2, name: 'Aethel', description: 'Another realm.' },
        ];
        mockGetData.mockImplementation((url: string) => {
            if (url === '/get-worlds') return Promise.resolve(worlds);
            if (url === '/get-categories') return Promise.resolve([]);
            return Promise.resolve([]);
        });

        await manyWorlds({ world: 2 });

        expect(location.pathname).toBe('/many-worlds/world/2');
        expect(document.querySelector('#world-description p')?.textContent?.trim()).toBe('Another realm.');

        const tabs = Array.from(document.querySelectorAll('#tabs-container .tab'));
        expect(tabs[0].classList.contains('active')).toBe(false);
        expect(tabs[1].classList.contains('active')).toBe(true);
    });

    it('renders a View All link button at the bottom of each category container', async () => {
        const worlds = [{ id: 1, name: 'Cronus', description: 'A fractured world.' }];
        const categories = [
            {
                id: 10,
                name: 'Locations',
                worldEntities: [
                    { id: 100, name: 'Ironspire', shortDescription: 'A forged citadel.' },
                ],
            },
            {
                id: 11,
                name: 'Factions <script>alert(1)</script>',
                worldEntities: [],
            },
        ];
        mockGetData.mockImplementation((url: string) => {
            if (url === '/get-worlds') return Promise.resolve(worlds);
            if (url === '/get-categories') return Promise.resolve(categories);
            return Promise.resolve([]);
        });

        await manyWorlds({ world: 1 });
        await Promise.resolve();

        const containers = Array.from(document.querySelectorAll('.category-container'));
        expect(containers).toHaveLength(2);

        const firstBtn = containers[0].lastElementChild as HTMLAnchorElement;
        expect(firstBtn.tagName).toBe('A');
        expect(firstBtn.classList.contains('view-all-category-btn')).toBe(true);
        expect(firstBtn.getAttribute('href')).toBe('/many-worlds/world/1/category/10');
        expect(firstBtn.textContent).toBe('View All Locations');

        const secondBtn = containers[1].lastElementChild as HTMLAnchorElement;
        expect(secondBtn.tagName).toBe('A');
        expect(secondBtn.classList.contains('view-all-category-btn')).toBe(true);
        expect(secondBtn.getAttribute('href')).toBe('/many-worlds/world/1/category/11');
        expect(secondBtn.textContent).toBe('View All Factions <script>alert(1)</script>');
        expect(containers[1].querySelector('script')).toBeNull();
    });

    it('includes the View All link button when an admin adds a new category', async () => {
        el.currentUser = { id: 1, isAdmin: true } as any;
        const worlds = [{ id: 1, name: 'Cronus', description: 'A fractured world.' }];
        mockGetData.mockImplementation((url: string) => {
            if (url === '/get-worlds') return Promise.resolve(worlds);
            if (url === '/get-categories') return Promise.resolve([]);
            return Promise.resolve([]);
        });
        mockPostData.mockResolvedValueOnce({ id: 25, name: 'Artifacts' });
        const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('Artifacts');

        await manyWorlds({ world: 1 });
        await vi.waitFor(() => {
            expect(document.querySelector('#add-category-btn')).not.toBeNull();
        });

        (document.querySelector('#add-category-btn') as HTMLButtonElement).click();
        await vi.waitFor(() => {
            expect(document.querySelector('.category-container')).not.toBeNull();
        });

        const container = document.querySelector('.category-container')!;
        const viewAllBtn = container.lastElementChild as HTMLAnchorElement;
        expect(viewAllBtn.tagName).toBe('A');
        expect(viewAllBtn.classList.contains('view-all-category-btn')).toBe(true);
        expect(viewAllBtn.getAttribute('href')).toBe('/many-worlds/world/1/category/25');
        expect(viewAllBtn.textContent).toBe('View All Artifacts');

        promptSpy.mockRestore();
    });
});
