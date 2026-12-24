/**
 * The live events an item receives. Plain types: the host checks every event before it sends one.
 */

/** A viewer as the platform reports them. This is personal data: show the display name only. */
export interface Viewer {
  /** Stable id on that platform. Use it as a key in your rules, and never show it. */
  platformUserId: string;
  /** Public handle, e.g. a TikTok `@name`. Do not show it. */
  handle: string;
  /** The name to show. It is untrusted text: use `textContent`, never `innerHTML`. */
  displayName: string;
  avatarUrl?: string | undefined;
}

/** What every event has. */
interface EventBase {
  /** Unique id of the event. The same event always has the same id. */
  id: string;
  /** The channel that is live. */
  channelId: string;
  /** Where it happened; `mock` in tests and simulators. */
  platform: 'tiktok' | 'youtube' | 'twitch' | 'facebook' | 'mock';
  /** ISO-8601 time the platform says it happened. */
  occurredAt: string;
  viewer: Viewer;
}

/**
 * A gift, or another paid message (Super Chat, bits, a channel membership). A streak of the same
 * gift is one event, sent when the streak is over.
 */
export interface GiftEvent extends EventBase {
  type: 'gift';
  giftId: string;
  giftName: string;
  /** How many of the gift were sent in this streak. */
  quantity: number;
  /** Value of ONE gift in the platform's own unit. It is for sizing effects; it is never money. */
  unitValue: number;
  /**
   * Unit of `unitValue`: the platform's own currency. `jewel` = YouTube Jewels, `micros` =
   * millionths of the currency in `amount` (YouTube Super Chat), `membership` = one YouTube channel
   * membership.
   */
  valueUnit: 'diamond' | 'bit' | 'micros' | 'star' | 'mock' | 'jewel' | 'membership';
  /**
   * Value of the WHOLE event in points that mean the same on every platform (1 point is about one
   * TikTok diamond). Use it, when present, to weigh gifts of different platforms.
   */
  giftValue?: number | undefined;
  /** What the viewer paid, as the platform reported it (Super Chat, Super Sticker). */
  amount?:
    | {
        /** Millionths of one unit of `currency` (1,750,000 = 1.75). */
        micros: number;
        /** ISO 4217 code, e.g. `THB`. */
        currency: string;
        /** The platform's own text for it, e.g. `$1.75`. */
        display?: string | undefined;
      }
    | undefined;
  /** Present when the "gift" is a channel membership. */
  membership?:
    | {
        /**
         * `new`, `upgrade`: the viewer joined or went up a level. `milestone`: a member announced
         * their months. `gift`: the viewer bought `quantity` memberships for others. `received`:
         * the viewer got one of those (value 0: the giver's event has the value).
         */
        kind: 'new' | 'upgrade' | 'milestone' | 'gift' | 'received';
        levelName: string;
        months?: number | undefined;
        /** For `received`: the giver's `platformUserId`. */
        gifterPlatformUserId?: string | undefined;
      }
    | undefined;
  /** Text the viewer attached (at most 500 characters). Untrusted, like every viewer text. */
  message?: string | undefined;
}

/** Likes, joined into bursts. */
export interface LikeEvent extends EventBase {
  type: 'like';
  /** Likes in this burst. */
  count: number;
}

/** A chat message. */
export interface CommentEvent extends EventBase {
  type: 'comment';
  /** At most 500 characters. Untrusted: use `textContent`, never `innerHTML`. */
  text: string;
}

interface FollowEvent extends EventBase {
  type: 'follow';
}
interface ShareEvent extends EventBase {
  type: 'share';
}
interface JoinEvent extends EventBase {
  type: 'join';
}

/** Any event an item can receive. Narrow it with `event.type` or `isEvent`. */
export type LiveEvent = GiftEvent | LikeEvent | CommentEvent | FollowEvent | ShareEvent | JoinEvent;

/** `gift`, `like`, `comment`, `follow`, `share` or `join`: what `events` in lp-item.json lists. */
export type LiveEventType = LiveEvent['type'];
