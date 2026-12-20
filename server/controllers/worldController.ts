import http from "http";
import AppDataSource from "services/database";
import { Brackets } from "typeorm";
import { Category } from "services/database/entity/Category";
import { Segment } from "services/database/entity/Segment";
import { Stat } from "services/database/entity/Stat";
import { World } from "services/database/entity/World";
import { WorldEntity } from "services/database/entity/WorldEntity";
import StorageService from "services/storage";
import BaseController from "./baseController";
import SessionController from "./sessionController";

export default class WorldController extends BaseController {
    constructor() {
        super();
    }

    private static canEditEntity(userId: number, isAdmin: boolean, entity: WorldEntity): boolean {
        if (isAdmin) return true;
        return !!entity.editors?.some(editor => editor.id === userId);
    }

    public static async createWorld(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const newWorld = await this.readBody<World>(req);
            if (!newWorld || !newWorld.name) {
                return {
                    response: JSON.stringify('World name is required'),
                    status: 400
                };
            }

            if (!newWorld.description) {
                newWorld.description = '';
            }

            const worldRepository = AppDataSource.getRepository(World);
            const createdWorld = worldRepository.create(newWorld);
            const savedWorld = await worldRepository.save(createdWorld);
            return {
                response: JSON.stringify(savedWorld),
                status: 201
            };
        } catch (error) {
            console.error("Error creating world:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async getWorlds(req: http.IncomingMessage, res: http.ServerResponse) {
        try {
            const worldRepository = AppDataSource.getRepository(World);
            const worlds = await worldRepository.find();
            return {
                response: JSON.stringify(worlds),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching worlds:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async editWorld(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const updatedWorld = await this.readBody<World>(req);
            if (!updatedWorld || !updatedWorld.id) {
                return {
                    response: JSON.stringify('World ID is required'),
                    status: 400
                };
            }
            const worldRepository = AppDataSource.getRepository(World);
            const existingWorld = await worldRepository.findOneBy({ id: updatedWorld.id });
            if (!existingWorld) {
                return {
                    response: JSON.stringify('World not found'),
                    status: 404
                };
            }
            const mergedWorld = worldRepository.merge(existingWorld, updatedWorld);
            const savedWorld = await worldRepository.save(mergedWorld);
            return {
                response: JSON.stringify(savedWorld),
                status: 200
            };
        } catch (error) {
            console.error("Error editing world:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async getCategories(req: http.IncomingMessage, res: http.ServerResponse) {
        const { worldId } = this.parseUrlQuery(req.url);
        if (!worldId || isNaN(Number(worldId)) || Array.isArray(worldId)) {
            return {
                response: JSON.stringify('Invalid worldId parameter'),
                status: 400
            };
        }
        try {
            const categoryRepository = AppDataSource.getRepository(Category);
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);

            const categories = await categoryRepository.find({
                where: { worlds: { id: Number(worldId) } },
                relations: { tags: true }
            });


            for (const category of categories) {
                category.worldEntities = await worldEntityRepository
                    .createQueryBuilder('entity')
                    .leftJoinAndSelect('entity.tags', 'tags')
                    .leftJoinAndSelect('entity.categories', 'categories')
                    .innerJoin('entity.worlds', 'world')
                    .innerJoin('entity.categories', 'category')
                    .where('world.id = :worldId', { worldId: Number(worldId) })
                    .andWhere('category.id = :categoryId', { categoryId: category.id })
                    .orderBy('RAND()')
                    .limit(5)
                    .getMany();
            }

            return {
                response: JSON.stringify(categories),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching categories:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async createCategory(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const newCategory = await this.readBody<Category>(req);
            if (!newCategory || !newCategory.name) {
                return {
                    response: JSON.stringify('Category name is required'),
                    status: 400
                };
            }
            if (!newCategory.worlds || newCategory.worlds.length === 0) {
                return {
                    response: JSON.stringify('At least one world must be associated with the category'),
                    status: 400
                };
            }
            const categoryRepository = AppDataSource.getRepository(Category);
            // find if category already exists in any of the worlds
            const existingCategory = await categoryRepository.findOne({
                where: { name: newCategory.name }
            });
            if (existingCategory) {
                // attach new world to existing category
                existingCategory.worlds = existingCategory.worlds.concat(newCategory.worlds);
                const savedCategory = await categoryRepository.save(existingCategory);
                return {
                    response: JSON.stringify(savedCategory),
                    status: 200
                };
            }
            const createdCategory = categoryRepository.create(newCategory);
            const savedCategory = await categoryRepository.save(createdCategory);
            return {
                response: JSON.stringify(savedCategory),
                status: 201
            };
        } catch (error) {
            console.error("Error creating category:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async getCategory(req: http.IncomingMessage, res: http.ServerResponse) {
        const { categoryId, worldId } = this.parseUrlQuery(req.url);
        if (!categoryId || isNaN(Number(categoryId)) || Array.isArray(categoryId) ||
            !worldId || isNaN(Number(worldId)) || Array.isArray(worldId)) {
            return {
                response: JSON.stringify('Invalid categoryId or worldId parameter'),
                status: 400
            };
        }
        try {
            const categoryRepository = AppDataSource.getRepository(Category);
            const category = await categoryRepository.findOne({
                where: { id: Number(categoryId), worlds: { id: Number(worldId) } },
                relations: { worlds: true, tags: true }
            });

            if (!category) {
                return {
                    response: JSON.stringify('Category not found'),
                    status: 404
                };
            }

            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            category.worldEntities = await worldEntityRepository.find({
                where: { worlds: { id: Number(worldId) }, categories: { id: category.id } },
                relations: { tags: true }
            });

            return {
                response: JSON.stringify(category),
                status: 200
            };

        } catch (error) {
            console.error("Error fetching category:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async getEntities(req: http.IncomingMessage, res: http.ServerResponse) {
        const { categoryId } = this.parseUrlQuery(req.url);
        if (!categoryId || isNaN(Number(categoryId)) || Array.isArray(categoryId)) {
            return {
                response: JSON.stringify('Invalid categoryId parameter'),
                status: 400
            };
        }
        try {
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const entities = await worldEntityRepository.find({
                where: { categories: { id: Number(categoryId) } },
                relations: { tags: true, categories: true, worlds: true }
            });
            if (!entities || entities.length === 0) {
                return {
                    response: JSON.stringify([]),
                    status: 200
                };
            }
            // organize entities into an array of arrays based on the first letter of their name
            const organizedEntities: WorldEntity[][] = [];
            for (let i = 0; i < 26; i++) {
                organizedEntities.push([]);
            }
            for (const entity of entities) {
                const firstLetter = entity.name.charAt(0).toUpperCase();
                const index = firstLetter.charCodeAt(0) - 65;
                if (!organizedEntities[index]) {
                    organizedEntities[index] = [];
                }
                organizedEntities[index].push(entity);
            }
            return {
                response: JSON.stringify(organizedEntities),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching entities:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async searchEntities(req: http.IncomingMessage, res: http.ServerResponse) {
        const { worldId, q } = this.parseUrlQuery(req.url);
        const parsedWorldId = Number(worldId);
        if (!worldId || Array.isArray(worldId) || isNaN(parsedWorldId) || parsedWorldId <= 0) {
            return {
                response: JSON.stringify('Invalid worldId parameter'),
                status: 400
            };
        }

        const search = typeof q === 'string' ? q.trim() : '';
        if (!search) {
            return {
                response: JSON.stringify([]),
                status: 200
            };
        }

        try {
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const pattern = `%${search.toLowerCase()}%`;

            const entities = await worldEntityRepository
                .createQueryBuilder('entity')
                .leftJoinAndSelect('entity.tags', 'tags')
                .leftJoinAndSelect('entity.categories', 'categories')
                .innerJoin('entity.worlds', 'world')
                .where('world.id = :worldId', { worldId: parsedWorldId })
                .andWhere(new Brackets(qb => {
                    qb.where('LOWER(entity.name) LIKE :pattern', { pattern })
                        .orWhere('LOWER(entity.shortDescription) LIKE :pattern', { pattern })
                        .orWhere('LOWER(entity.description) LIKE :pattern', { pattern })
                        .orWhere('LOWER(tags.name) LIKE :pattern', { pattern });
                }))
                .orderBy('entity.name', 'ASC')
                .take(50)
                .getMany();

            return {
                response: JSON.stringify(entities),
                status: 200
            };
        } catch (error) {
            console.error("Error searching world entities:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async createEntity(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser?.isAdmin) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const newEntity = await this.readBody<WorldEntity>(req);
            if (!newEntity || !newEntity.name) {
                return {
                    response: JSON.stringify('Entity name is required'),
                    status: 400
                };
            }
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const createdEntity = worldEntityRepository.create(newEntity);
            const savedEntity = await worldEntityRepository.save(createdEntity);
            return {
                response: JSON.stringify(savedEntity),
                status: 201
            };
        } catch (error) {
            console.error("Error creating entity:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async getWorldEntity(req: http.IncomingMessage, res: http.ServerResponse) {
        const { entityId, categoryId, worldId } = this.parseUrlQuery(req.url);
        if (!entityId || isNaN(Number(entityId)) || Array.isArray(entityId) ||
            !categoryId || isNaN(Number(categoryId)) || Array.isArray(categoryId) ||
            !worldId || isNaN(Number(worldId)) || Array.isArray(worldId)) {
            return {
                response: JSON.stringify('Invalid entityId, categoryId, or worldId parameter'),
                status: 400
            };
        }
        try {
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const entity = await worldEntityRepository.findOne({
                where: {
                    id: Number(entityId),
                    categories: { id: Number(categoryId) },
                    worlds: { id: Number(worldId) }
                },
                relations: { tags: true, categories: true, worlds: true, segments: true, editors: true }
            });

            if (!entity) {
                return {
                    response: JSON.stringify('Entity not found'),
                    status: 404
                };
            }

            if (entity && entity.segments) {
                entity.segments = entity.segments.filter(segment => segment.isActive);
            }

            return {
                response: JSON.stringify(entity),
                status: 200
            };
        } catch (error) {
            console.error("Error fetching world entity:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async editEntity(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }

        const updatedEntity = await this.readBody<WorldEntity>(req);
        if (!updatedEntity || !updatedEntity.id) {
            return {
                response: JSON.stringify('Entity ID is required'),
                status: 400
            };
        }
        try {
            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const existingEntity = await worldEntityRepository.findOne({
                where: { id: updatedEntity.id },
                relations: { editors: true }
            });
            if (!existingEntity) {
                return {
                    response: JSON.stringify('Entity not found'),
                    status: 404
                };
            }

            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }

            if (updatedEntity.entityImgUrl !== undefined && existingEntity.entityImgUrl !== updatedEntity.entityImgUrl && existingEntity.entityImgUrl) {
                let fileName = existingEntity.entityImgUrl.split('/').pop()!;
                fileName = fileName.split('.').slice(0, -1).join('.');
                StorageService.deleteFileRemote(fileName);
            }

            updatedEntity.description = updatedEntity.description;

            const mergedEntity = worldEntityRepository.merge(existingEntity, updatedEntity);
            const savedEntity = await worldEntityRepository.save(mergedEntity);
            if (savedEntity.segments) {
                savedEntity.segments = savedEntity.segments.filter(segment => segment.isActive);
            }
            return {
                response: JSON.stringify(savedEntity),
                status: 200
            };
        } catch (error) {
            console.error("Error editing entity:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async editSegment(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const updatedSegment = await this.readBody<Segment>(req);
            if (!updatedSegment || !updatedSegment.id) {
                return {
                    response: JSON.stringify('Segment ID is required'),
                    status: 400
                };
            }
            const segmentRepository = AppDataSource.getRepository(Segment);
            const existingSegment = await segmentRepository.findOne({
                where: { id: updatedSegment.id },
                relations: { worldEntity: { editors: true } }
            });
            if (!existingSegment) {
                return {
                    response: JSON.stringify('Segment not found'),
                    status: 404
                };
            }

            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingSegment.worldEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }

            updatedSegment.description = updatedSegment.description;

            const mergedSegment = segmentRepository.merge(existingSegment, updatedSegment);
            const savedSegment = await segmentRepository.save(mergedSegment);
            return {
                response: JSON.stringify(savedSegment),
                status: 200
            };
        } catch (error) {
            console.error("Error editing segment:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async editSegments(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const updatedSegments = await this.readBody<Segment[]>(req);
            if (!updatedSegments || !Array.isArray(updatedSegments)) {
                return {
                    response: JSON.stringify('Invalid segments data'),
                    status: 400
                };
            }
            const segmentRepository = AppDataSource.getRepository(Segment);
            const savedSegments = [];
            for (const updatedSegment of updatedSegments) {
                if (!updatedSegment.id) {
                    continue;
                }
                const existingSegment = await segmentRepository.findOne({
                    where: { id: updatedSegment.id },
                    relations: { worldEntity: { editors: true } }
                });
                if (!existingSegment) {
                    continue;
                }
                if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingSegment.worldEntity)) {
                    continue;
                }
                const mergedSegment = segmentRepository.merge(existingSegment, updatedSegment);
                const savedSegment = await segmentRepository.save(mergedSegment);
                savedSegments.push(savedSegment);
            }
            return {
                response: JSON.stringify(savedSegments),
                status: 200
            };
        } catch (error) {
            console.error("Error editing segments:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async deleteSegment(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const segment = await this.readBody<Segment>(req);

            if (!segment || !segment.id) {
                return {
                    response: JSON.stringify('Segment ID is required'),
                    status: 400
                };
            }
            const segmentRepository = AppDataSource.getRepository(Segment);
            const existingSegment = await segmentRepository.findOne({
                where: { id: segment.id },
                relations: { worldEntity: { editors: true } }
            });
            if (!existingSegment) {
                return {
                    response: JSON.stringify('Segment not found'),
                    status: 404
                };
            }
            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingSegment.worldEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }
            existingSegment.isActive = false;
            await segmentRepository.save(existingSegment);
            return {
                response: JSON.stringify('Segment deleted successfully'),
                status: 200
            };
        } catch (error) {
            console.error("Error deleting segment:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async addStat(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const stat = await this.readBody<Stat>(req);
            if (!stat || !stat.name || !stat.value || !stat.worldEntity || !stat.worldEntity.id) {
                return {
                    response: JSON.stringify('Stat name, value, and associated WorldEntity are required'),
                    status: 400
                };
            }

            const worldEntityRepository = AppDataSource.getRepository(WorldEntity);
            const associatedEntity = await worldEntityRepository.findOne({
                where: { id: stat.worldEntity.id },
                relations: { editors: true }
            });
            if (!associatedEntity) {
                return {
                    response: JSON.stringify('Associated WorldEntity not found'),
                    status: 404
                };
            }

            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, associatedEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }

            const statRepository = AppDataSource.getRepository(Stat);
            const newStat = statRepository.create(stat);
            newStat.worldEntity = associatedEntity;
            const savedStat = await statRepository.save(newStat);

            return {
                response: JSON.stringify(savedStat),
                status: 201
            };
        } catch (error) {
            console.error("Error adding stat:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async editStat(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const updatedStat = await this.readBody<Stat>(req);
            if (!updatedStat || !updatedStat.id) {
                return {
                    response: JSON.stringify('Stat ID is required'),
                    status: 400
                };
            }

            const statRepository = AppDataSource.getRepository(Stat);
            const existingStat = await statRepository.findOne({
                where: { id: updatedStat.id },
                relations: { worldEntity: { editors: true } }
            });
            if (!existingStat) {
                return {
                    response: JSON.stringify('Stat not found'),
                    status: 404
                };
            }

            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingStat.worldEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }

            const mergedStat = statRepository.merge(existingStat, updatedStat);
            const savedStat = await statRepository.save(mergedStat);

            return {
                response: JSON.stringify(savedStat),
                status: 200
            };
        } catch (error) {
            console.error("Error editing stat:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }

    public static async deleteStat(req: http.IncomingMessage, res: http.ServerResponse) {
        const currentUser = SessionController.getUser(req);
        if (!currentUser) {
            return {
                response: JSON.stringify('Unauthorized'),
                status: 401
            };
        }
        try {
            const stat = await this.readBody<Stat>(req);
            if (!stat?.id) {
                return {
                    response: JSON.stringify('Stat ID is required'),
                    status: 400
                };
            }
            const statRepository = AppDataSource.getRepository(Stat);
            const existingStat = await statRepository.findOne({
                where: { id: stat.id },
                relations: { worldEntity: { editors: true } }
            });
            if (!existingStat) {
                return {
                    response: JSON.stringify('Stat not found'),
                    status: 404
                };
            }

            if (!this.canEditEntity(currentUser.id, currentUser.isAdmin, existingStat.worldEntity)) {
                return {
                    response: JSON.stringify('Forbidden'),
                    status: 403
                };
            }

            await statRepository.remove(existingStat);
            return {
                response: JSON.stringify('Stat deleted successfully'),
                status: 200
            };
        } catch (error) {
            console.error("Error deleting stat:", error);
            return {
                response: JSON.stringify('Internal Server Error'),
                status: 500
            };
        }
    }
}