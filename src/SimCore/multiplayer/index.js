/**
 * SimCore Multiplayer Module
 * R013: Multiplayer handshake and host authority foundation.
 */

export {
    MESSAGE_TYPES,
    createHelloMessage,
    createHostAnnounceMessage,
    createJoinReqMessage,
    createJoinAckMessage,
    createInputCmdMessage,
    createCmdBatchMessage,
    createSnapshotMessage,
    createResyncReqMessage,
    createResyncAckMessage,
    createPingMessage,
    createPongMessage,
    validateMessage
} from './MessageTypes.js';

export { encode, decode } from './MessageSerializer.js';

export { NETWORK_ROLE, RoleManager } from './NetworkRole.js';

export { SESSION_STATUS, SessionState } from './SessionState.js';

export { SessionManager, SESSION_EVENTS } from './SessionManager.js';

export { InputRouter } from './InputRouter.js';

export { SnapshotManager } from './SnapshotManager.js';
