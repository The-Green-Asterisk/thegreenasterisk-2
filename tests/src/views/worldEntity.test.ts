import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetData = vi.fn();
const mockPostData = vi.fn();
const mockPutData = vi.fn();
const mockDelData = vi.fn();

vi.mock('@services/request', () => ({
    getData: (...args: any[]) => mockGetData(...args),
    postData: (...args: any[]) => mockPostData(...args),
    putData: (...args: any[]) => mockPutData(...args),
    delData: (...args: any[]) => mockDelData(...args),
    getHtml: vi.fn(),
}));

vi.mock('@views/commentSection/commentSection.ctrl', () => ({
    default: vi.fn(),
}));

import el from '@elements';
import { Category, Segment, Stat, User, World, WorldEntity } from '@entities';
import worldEntityCtrl from '../../../src/views/manyWorlds/worldEntity.ctrl';
import worldEntityTemplate from '../../../src/views/manyWorlds/worldEntity.template';

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('worldEntityCtrl segment and stat state synchronization', () => {
    const world = new World('Cronus', 'World desc');
    world.id = 1;
    const category = new Category('Characters', '');
    category.id = 1;

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = '';
        document.title = '';

        const admin = new User();
        admin.id = 1;
        admin.isAdmin = true;
        admin.firstName = 'Admin';
        admin.lastName = 'User';
        admin.username = 'admin';
        el.currentUser = admin;
        el.sessionKey = 'test-session';

        mockGetData.mockResolvedValue([]);
    });

    function mountEntity(entity: WorldEntity) {
        const wrapper = document.createElement('el-many-worlds');
        wrapper.appendChild(worldEntityTemplate(entity, category, world));
        document.body.appendChild(wrapper);
        return worldEntityCtrl(entity, category, world);
    }

    it('preserves saved segment descriptions when adding subsequent segments', async () => {
        const entity = new WorldEntity('Darvell', 'Short', 'Main desc', '', [world], [category], [], [], [], []);
        entity.id = 76;

        let nextSegmentId = 156;
        // Simulate server /edit-entity cloning the entity (returning fresh objects) and assigning IDs to new segments
        mockPutData.mockImplementation((url: string, body: any) => {
            if (url === '/edit-entity') {
                const cloned = JSON.parse(JSON.stringify(body));
                for (const seg of cloned.segments) {
                    if (!seg.id) seg.id = nextSegmentId++;
                    if (seg.isActive === undefined) seg.isActive = true;
                }
                return Promise.resolve(cloned);
            }
            if (url === '/edit-segment') {
                return Promise.resolve(JSON.parse(JSON.stringify(body)));
            }
            return Promise.resolve(body);
        });

        await mountEntity(entity);

        const promptSpy = vi.spyOn(window, 'prompt');

        // 1. Add Segment 1
        promptSpy.mockReturnValueOnce('Segment One');
        (document.getElementById('add-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // 2. Edit & Save Segment 1
        const seg1El = document.querySelector('.entity-segment[data-id="156"]')!;
        (seg1El.querySelector('.edit-segment-btn') as HTMLButtonElement).click();
        seg1El.querySelector('p')!.innerHTML = 'Saved text for segment one.';
        (seg1El.querySelector('.save-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // 3. Add Segment 2
        promptSpy.mockReturnValueOnce('Segment Two');
        (document.getElementById('add-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // Check payload sent to /edit-entity when adding Segment 2: Segment 1 MUST still have its saved text
        const secondAddCall = mockPutData.mock.calls.filter(c => c[0] === '/edit-entity')[1];
        const seg1InPayload = secondAddCall[1].segments.find((s: Segment) => s.id === 156);
        expect(seg1InPayload?.description).toBe('Saved text for segment one.');

        // 4. Edit & Save Segment 2
        const seg2El = document.querySelector('.entity-segment[data-id="157"]')!;
        (seg2El.querySelector('.edit-segment-btn') as HTMLButtonElement).click();
        seg2El.querySelector('p')!.innerHTML = 'Saved text for segment two.';
        (seg2El.querySelector('.save-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // 5. Add Segment 3
        promptSpy.mockReturnValueOnce('Segment Three');
        (document.getElementById('add-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // Both Segment 1 and Segment 2 MUST retain their descriptions in the third /edit-entity call
        const thirdAddCall = mockPutData.mock.calls.filter(c => c[0] === '/edit-entity')[2];
        expect(thirdAddCall[1].segments.find((s: Segment) => s.id === 156)?.description).toBe('Saved text for segment one.');
        expect(thirdAddCall[1].segments.find((s: Segment) => s.id === 157)?.description).toBe('Saved text for segment two.');
    });

    it('keeps segment edits in sync after an earlier entity description update', async () => {
        const seg = new Segment('History', 'Original history', 1, true);
        seg.id = 10;
        const entity = new WorldEntity('Grim', 'Short', 'Initial desc', '', [world], [category], [], [seg], [], []);
        entity.id = 3;

        mockPutData.mockImplementation((_url: string, body: any) =>
            Promise.resolve(JSON.parse(JSON.stringify(body)))
        );

        await mountEntity(entity);

        // Edit entity description first (triggers entity replacement from /edit-entity response)
        (document.querySelector('.edit-entity-description') as HTMLElement).click();
        document.querySelector('#entity-description p')!.innerHTML = 'Updated main desc';
        (document.getElementById('save-entity-description-btn') as HTMLButtonElement).click();
        await flushPromises();

        // Now edit the pre-existing segment
        const segEl = document.querySelector('.entity-segment[data-id="10"]')!;
        (segEl.querySelector('.edit-segment-btn') as HTMLButtonElement).click();
        segEl.querySelector('p')!.innerHTML = 'Updated history';
        (segEl.querySelector('.save-segment-btn') as HTMLButtonElement).click();
        await flushPromises();

        // Now edit short description (triggers another /edit-entity)
        vi.spyOn(window, 'prompt').mockReturnValueOnce('New short desc');
        (document.getElementById('edit-short-description-btn') as HTMLButtonElement).click();
        await flushPromises();

        const editEntityCalls = mockPutData.mock.calls.filter(c => c[0] === '/edit-entity');
        const lastPayload = editEntityCalls[editEntityCalls.length - 1][1];
        expect(lastPayload.segments.find((s: Segment) => s.id === 10)?.description).toBe('Updated history');
    });

    it('removes deleted stats from in-memory entity so subsequent entity saves do not resurrect them', async () => {
        const stat = new Stat('Level', '9', true);
        stat.id = 42;
        const entity = new WorldEntity('Grim', 'Short', 'Desc', '', [world], [category], [stat], [], [], []);
        entity.id = 3;

        mockDelData.mockResolvedValue(undefined);
        mockPutData.mockImplementation((_url: string, body: any) =>
            Promise.resolve(JSON.parse(JSON.stringify(body)))
        );

        await mountEntity(entity);

        vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
        (document.querySelector('#entity-stats .fa-times') as HTMLElement).click();
        await flushPromises();

        vi.spyOn(window, 'prompt').mockReturnValueOnce('Updated short');
        (document.getElementById('edit-short-description-btn') as HTMLButtonElement).click();
        await flushPromises();

        const editEntityCall = mockPutData.mock.calls.find(c => c[0] === '/edit-entity');
        expect(editEntityCall?.[1].stats).toHaveLength(0);
    });
});
