import CharacterController from 'controllers/characterController';
import CommentController from 'controllers/commentController';
import ConditionController from 'controllers/conditionController';
import ContactController from 'controllers/contactController';
import ItemController from 'controllers/itemController';
import LinkController from 'controllers/linkController';
import PrDigestController from 'controllers/prDigestController';
import ProfileController from 'controllers/profileController';
import PushController from 'controllers/pushController';
import RulesController from 'controllers/rulesController';
import SessionController from 'controllers/sessionController';
import SpellController from 'controllers/spellController';
import StorageController from 'controllers/storageController';
import UserController from 'controllers/userController';
import WorldController from 'controllers/worldController';
import YouTubeVideoController from 'controllers/youTubeVideoController';
import http from 'http';

export default class Routes {
    private url: string;
    constructor(
        public req: http.IncomingMessage,
        public res: http.ServerResponse
    ) {
        this.url = req.url?.replace(/\/data\//, '/') ?? '';
        this.url = this.url.split('?')[0];
    }

    @Method('GET')
    private ['/get-discord-creds'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SessionController.getDiscordCreds(req, res);
    }

    @Method('GET')
    private ['/auth-redirect'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SessionController.loginDiscord(req, res);
    }

    @Method('GET')
    private ['/check-auth'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        const isAuth = SessionController.checkAuth(req);
        return Promise.resolve({
            response: isAuth.toString(),
            header: 'application/json',
            status: 200
        });
    }

    @Method('GET')
    private ['/start'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SessionController.startNewSession(req, res);
    }

    @Method('GET')
    private ['/logout'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        SessionController.logout(req);
        return Promise.resolve({
            response: JSON.stringify('Logged out'),
            header: 'text/plain',
            status: 200
        });
    }

    @Method('GET')
    private ['/profile'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ProfileController.getUserProfile(req, res);
    }

    @Method('PUT')
    private ['/update-profile'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ProfileController.updateUserProfile(req, res);
    }

    @Method('GET')
    private ['/get-youtube-videos'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return YouTubeVideoController.getVideos(req, res);
    }

    @Method('POST')
    private ['/save-youtube-video'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return YouTubeVideoController.saveVideo(req, res);
    }

    @Method('DELETE')
    private ['/remove-youtube-video'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return YouTubeVideoController.removeVideo(req, res);
    }

    @Method('GET')
    private ['/get-current-season'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return YouTubeVideoController.getCurrentSeason(req, res);
    }

    @Method('PUT')
    private ['/set-current-season'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return YouTubeVideoController.setCurrentSeason(req, res);
    }

    @Method('GET')
    private ['/get-links'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.getLinks(req, res);
    }

    @Method('POST')
    private ['/save-link'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.saveLink(req, res);
    }

    @Method('POST')
    private ['/save-links'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.saveLinks(req, res);
    }

    @Method('PUT')
    private ['/edit-link'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.editLink(req, res);
    }

    @Method('DELETE')
    private ['/delete-link'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.deleteLink(req, res);
    }

    @Method('GET')
    private ['/create-link'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return LinkController.createLink(req, res);
    }

    @Method('POST')
    private ['/create-world'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.createWorld(req, res);
    }

    @Method('GET')
    private ['/get-worlds'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.getWorlds(req, res);
    }

    @Method('PUT')
    private ['/edit-world'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.editWorld(req, res);
    }

    @Method('GET')
    private ['/get-categories'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.getCategories(req, res);
    }

    @Method('POST')
    private ['/create-category'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.createCategory(req, res);
    }

    @Method('GET')
    private ['/get-category'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.getCategory(req, res);
    }

    @Method('GET')
    private ['/get-entities'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.getEntities(req, res);
    }

    @Method('POST')
    private ['/create-entity'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.createEntity(req, res);
    }

    @Method('GET')
    private ['/get-world-entity'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.getWorldEntity(req, res);
    }

    @Method('GET')
    private ['/search-world-entities'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.searchEntities(req, res);
    }

    @Method('PUT')
    private ['/edit-entity'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.editEntity(req, res);
    }

    @Method('PUT')
    private ['/edit-segment'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.editSegment(req, res);
    }
    @Method('PUT')
    private ['/edit-segments'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.editSegments(req, res);
    }

    @Method('DELETE')
    private ['/delete-segment'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.deleteSegment(req, res);
    }

    @Method('POST')
    private ['/add-comment'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CommentController.addComment(req, res);
    }

    @Method('GET')
    private ['/get-comments'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CommentController.getComments(req, res);
    }

    @Method('PUT')
    private ['/edit-comment'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CommentController.editComment(req, res);
    }

    @Method('DELETE')
    private ['/delete-comment'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CommentController.deleteComment(req, res);
    }

    @Method('POST')
    private ['/add-stat'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.addStat(req, res);
    }

    @Method('DELETE')
    private ['/delete-stat'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.deleteStat(req, res);
    }

    @Method('PUT')
    private ['/edit-stat'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return WorldController.editStat(req, res);
    }

    @Method('POST')
    private ['/upload-file'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return StorageController.uploadFile(req, res);
    }

    @Method('GET')
    private ['/get-all-users'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return UserController.getAllUsers(req, res);
    }

    @Method('GET')
    private ['/get-pr-digest'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PrDigestController.getDigest(req, res);
    }

    @Method('PUT')
    private ['/save-pr-digest'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PrDigestController.saveDigest(req, res);
    }

    @Method('POST')
    private ['/ack-pr-digest'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PrDigestController.ackPr(req, res);
    }

    @Method('GET')
    private ['/get-pr-digest-acks'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PrDigestController.getAcks(req, res);
    }

    @Method('GET')
    private ['/get-push-key'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PushController.getPushKey(req, res);
    }

    @Method('POST')
    private ['/save-push-subscription'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PushController.saveSubscription(req, res);
    }

    @Method('DELETE')
    private ['/delete-push-subscription'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return PushController.deleteSubscription(req, res);
    }

    @Method('POST')
    private ['/send-contact'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ContactController.sendContact(req, res);
    }

    @Method('GET')
    private ['/get-dndbeyond-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.getDndBeyondCharacter(req, res);
    }

    @Method('GET')
    private ['/get-character-equip-states'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.getCharacterEquipStates(req, res);
    }

    @Method('PUT')
    private ['/set-character-equip-state'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.setCharacterEquipState(req, res);
    }

    @Method('GET')
    private ['/get-saved-characters'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.getSavedCharacters(req, res);
    }

    @Method('GET')
    private ['/get-saved-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.getSavedCharacter(req, res);
    }

    @Method('POST')
    private ['/create-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.createCharacter(req, res);
    }

    @Method('PUT')
    private ['/save-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.saveCharacter(req, res);
    }

    @Method('PUT')
    private ['/update-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.updateCharacter(req, res);
    }

    @Method('DELETE')
    private ['/delete-saved-character'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return CharacterController.deleteSavedCharacter(req, res);
    }

    @Method('GET')
    private ['/get-spell'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.getSpell(req, res);
    }

    @Method('GET')
    private ['/get-spells'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.getSpells(req, res);
    }

    @Method('GET')
    private ['/search-spells'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.searchSpells(req, res);
    }

    @Method('POST')
    private ['/sync-character-spells'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.syncCharacterSpells(req, res);
    }

    @Method('POST')
    private ['/create-custom-spell'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.createCustomSpell(req, res);
    }

    @Method('PUT')
    private ['/edit-custom-spell'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return SpellController.editCustomSpell(req, res);
    }

    @Method('GET')
    private ['/get-item'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ItemController.getItem(req, res);
    }

    @Method('GET')
    private ['/search-items'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ItemController.searchItems(req, res);
    }

    @Method('POST')
    private ['/sync-character-items'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ItemController.syncCharacterItems(req, res);
    }

    @Method('POST')
    private ['/sync-character-rules'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return RulesController.syncCharacterRules(req, res);
    }

    @Method('POST')
    private ['/create-custom-item'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ItemController.createCustomItem(req, res);
    }

    @Method('PUT')
    private ['/edit-custom-item'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ItemController.editCustomItem(req, res);
    }

    @Method('GET')
    private ['/get-conditions'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return ConditionController.getConditions(req, res);
    }

    @Method('GET')
    private ['/get-rules'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return RulesController.getRules(req, res);
    }

    @Method('GET')
    private ['/api/rules/classes'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return RulesController.getClasses(req, res);
    }

    @Method('GET')
    private ['/api/rules/subclasses'](req: http.IncomingMessage, res: http.ServerResponse): ResponsePromise {
        return RulesController.getSubclasses(req, res);
    }

    get response(): ResponsePromise {
        const response = this[this.url] as RouteFunction
        if (typeof response !== 'function') {
            return Promise.resolve({
                response: '404 Not Found',
                header: 'text/plain',
                status: 404
            });
        }
        return response(this.req, this.res);
    }
    [key: string]: string | http.IncomingMessage | http.ServerResponse | ResponsePromise | RouteFunction;
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type RouteFunction = (req: http.IncomingMessage, res: http.ServerResponse) => ResponsePromise;
type ResponsePromise = Promise<{
    response: any;
    headerName?: string | undefined;
    header?: string | undefined;
    status: number;
}>;

function Method(method: Method) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod: RouteFunction = descriptor.value;
        descriptor.value = function (req: http.IncomingMessage, res: http.ServerResponse) {
            if (typeof originalMethod !== 'function') {
                return {
                    response: '404 Not Found',
                    header: 'text/plain',
                    status: 404
                }
            } else if (req.method !== method) {
                return {
                    response: '405 Method Not Allowed',
                    header: 'text/plain',
                    status: 405
                }
            } else {
                return originalMethod.call(this, req, res);
            }
        }
    }
}
