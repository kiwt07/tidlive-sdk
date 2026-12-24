/** The `settings` fields of lp-item.json. Plain types: `lp-creator validate` checks the file. */

/** A text in the languages of tidLIVE; `en` is used where `th` is missing. */
interface FieldText {
  th?: string | undefined;
  en: string;
}

interface FieldBase {
  /** Name of the value in `widget.settings()`: a letter, then letters, digits or `_` (40 at most). */
  key: string;
  label: FieldText;
  help?: FieldText | undefined;
}

/** One setting that the streamer can change without code, as lp-item.json declares it. */
export type SettingField =
  | (FieldBase & { type: 'text'; default: string })
  | (FieldBase & {
      type: 'textarea';
      default: string;
      maxLength?: number | undefined;
      /** Height of the box, 2-20 lines. */
      rows?: number | undefined;
    })
  | (FieldBase & {
      type: 'number';
      default: number;
      min?: number | undefined;
      max?: number | undefined;
      step?: number | undefined;
    })
  | (FieldBase & { type: 'boolean'; default: boolean })
  /** `#rrggbb` */
  | (FieldBase & { type: 'color'; default: string })
  | (FieldBase & {
      type: 'select';
      options: { value: string; label: FieldText }[];
      default: string;
    })
  /** Path of a file in the item. */
  | (FieldBase & { type: 'image'; default?: string | undefined })
  | (FieldBase & { type: 'sound'; default?: string | undefined })
  /** Which gifts start a reaction: from a value up, or only some of them (empty: any gift). */
  | (FieldBase & { type: 'gift-trigger'; default: { minValue: number; giftIds: string[] } });
