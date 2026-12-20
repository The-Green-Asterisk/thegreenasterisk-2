import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockQueryBuilder = {
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getMany: vi.fn(),
};

const mockWorldEntityRepo = {
    createQueryBuilder: vi.fn(() => mockQueryBuilder),
};

vi.mock('services/database', () => ({
    default: {
        getRepository: vi.fn(() => mockWorldEntityRepo),
    },
    AppDataSource: {
        getRepository: vi.fn(() => mockWorldEntityRepo),
    },
}));

import WorldController from '../../server/controllers/worldController';

describe('WorldController.searchEntities', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 400 when worldId is missing or invalid', async () => {
        const resMissing = await WorldController.searchEntities({ url: '/data/search-world-entities?q=dragon' } as any, {} as any);
        expect(resMissing.status).toBe(400);

        const resInvalid = await WorldController.searchEntities({ url: '/data/search-world-entities?worldId=abc&q=dragon' } as any, {} as any);
        expect(resInvalid.status).toBe(400);
    });

    it('returns empty array without querying when search query is blank', async () => {
        const res = await WorldController.searchEntities({ url: '/data/search-world-entities?worldId=2&q=%20%20' } as any, {} as any);
        expect(res.status).toBe(200);
        expect(JSON.parse(res.response)).toEqual([]);
        expect(mockWorldEntityRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('queries entities for the given worldId and search term', async () => {
        const expected = [
            { id: 10, name: 'Silver Dragon', shortDescription: 'Ancient wyrm', categories: [{ id: 3, name: 'Creatures' }] },
        ];
        mockQueryBuilder.getMany.mockResolvedValueOnce(expected);

        const res = await WorldController.searchEntities({ url: '/data/search-world-entities?worldId=2&q=Dragon' } as any, {} as any);
        expect(res.status).toBe(200);
        expect(JSON.parse(res.response)).toEqual(expected);
        expect(mockQueryBuilder.where).toHaveBeenCalledWith('world.id = :worldId', { worldId: 2 });
        expect(mockQueryBuilder.take).toHaveBeenCalledWith(50);
    });
});
