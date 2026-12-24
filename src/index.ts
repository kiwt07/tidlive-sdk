/**
 * @tidlive/sdk — the only API a marketplace item may use.
 *
 * Items run in a sandboxed iframe with no network and no same-origin access;
 * everything they know comes from the host through this SDK.
 */
export { SDK_VERSION } from './version.js';
export { giftValue, isEvent, resolveAsset, type EventOf } from './helpers.js';
export {
  createWidget,
  parentTransport,
  type ItemStorage,
  type ItemTransport,
  type Localized,
  type Widget,
  type WidgetPhone,
  type WidgetSpeech,
  type WidgetHandlers,
  type WidgetOptions,
} from './widget.js';
export {
  CAPABILITIES,
  CATEGORIES,
  EVENT_TYPES,
  hostMessage,
  itemMessage,
  LOCALES,
  parseHostMessage,
  parseItemMessage,
  PERMISSIONS,
  PLATFORM_MODES,
  PROTOCOL_LIMITS,
  PROTOCOL_VERSION,
  SPEECH_ENGINES,
  type Capability,
  type HostMessage,
  type ItemInfo,
  type ItemMessage,
  type Locale,
  type LogLevel,
  type Outgoing,
  type ParseResult,
  type Permission,
  type PlatformMode,
  type SpeechEngine,
  type SpeechRequest,
  type SpeechState,
} from './protocol.js';
export { createSpeaker } from './speech/create-speaker.js';
export type { ItemSpeaker, SpeakOptions } from './speech/speaker.js';
export { PHONE_LIMITS, type PhoneAction, type PhoneState, type PhoneTarget } from './phone.js';
export type { JsonValue } from './validate.js';
export {
  createVolume,
  gainFor,
  type HostVolume,
  type Volume,
  type VolumeSource,
} from './volume.js';

export type {
  CommentEvent,
  GiftEvent,
  LikeEvent,
  LiveEvent,
  LiveEventType,
  Viewer,
} from './events.js';
export type { SettingField } from './settings.js';
